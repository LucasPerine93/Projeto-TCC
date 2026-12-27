import { DatabaseSync, type StatementSync } from 'node:sqlite';
import type { EventoBorda, Observacao } from '@sst/contracts';

export type StatusOutbox = 'PENDING' | 'SYNCED' | 'FAILED';
export type Contagem = Record<StatusOutbox, number>;

/**
 * Banco local da borda (TCC 3.6.2): evento e linha de saída gravados na MESMA transação.
 * Fica no armazenamento interno, nunca no pendrive. Modo WAL, um único host.
 */
export class Outbox {
  private readonly db: DatabaseSync;
  private inserirObservacao: StatementSync | null = null;

  constructor(readonly caminho: string) {
    this.db = new DatabaseSync(caminho);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS detection_event (
        event_id TEXT PRIMARY KEY, device_id TEXT NOT NULL, event_type TEXT NOT NULL, captured_at TEXT NOT NULL,
        zone_id TEXT, zone_version INTEGER, homography_version INTEGER, model_version TEXT,
        x_m REAL, z_m REAL,
        helmet TEXT CHECK (helmet IN ('PRESENT','NOT_DETECTED','UNKNOWN')),
        vest TEXT CHECK (vest IN ('PRESENT','NOT_DETECTED','UNKNOWN')),
        conf_person REAL, conf_helmet REAL, conf_vest REAL, evidence_path TEXT,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS outbox (
        event_id TEXT PRIMARY KEY REFERENCES detection_event(event_id),
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SYNCED','FAILED')),
        attempts INTEGER NOT NULL DEFAULT 0,
        next_attempt_at INTEGER NOT NULL DEFAULT 0,
        last_error TEXT
      );
      CREATE INDEX IF NOT EXISTS outbox_pendentes ON outbox(status, next_attempt_at);
      CREATE TABLE IF NOT EXISTS observation_outbox (
        chave TEXT PRIMARY KEY, payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING', attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS kv (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
    `);
  }

  private transacao<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      return r;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /**
   * Registra o evento e a intenção de envio atomicamente. `payload` normalmente é o próprio evento;
   * os ensaios usam um payload inválido de propósito (F6), por isso o tipo é aberto.
   */
  registrar(deviceId: string, evento: EventoBorda | Record<string, unknown>, evidencePath: string | null = null) {
    const e = evento as Partial<EventoBorda> & { eventId: string };
    this.transacao(() => {
      this.db.prepare(`INSERT INTO detection_event VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        e.eventId, deviceId, String(e.eventType), String(e.capturedAt), e.zoneId ?? null, e.zoneVersion ?? null,
        e.homographyVersion ?? null, e.modelVersion ?? null, e.position?.x ?? null, e.position?.z ?? null,
        typeof e.ppe?.helmet === 'string' ? e.ppe.helmet : null, typeof e.ppe?.vest === 'string' ? e.ppe.vest : null,
        e.confidence?.person ?? null, e.confidence?.helmet ?? null, e.confidence?.vest ?? null, evidencePath, JSON.stringify(evento),
      );
      this.db.prepare('INSERT INTO outbox (event_id) VALUES (?)').run(e.eventId);
    });
  }

  pendentes(limite: number, agora = Date.now()): { eventId: string; payload: unknown; attempts: number }[] {
    return (this.db.prepare(`
      SELECT o.event_id, e.payload, o.attempts FROM outbox o JOIN detection_event e USING (event_id)
      WHERE o.status = 'PENDING' AND o.next_attempt_at <= ? ORDER BY e.captured_at, o.rowid LIMIT ?`).all(agora, limite) as
      { event_id: string; payload: string; attempts: number }[])
      .map((l) => ({ eventId: l.event_id, payload: JSON.parse(l.payload), attempts: l.attempts }));
  }

  /** Só o que o servidor confirmou (aceito ou duplicado) vira SYNCED. */
  marcarSincronizados(ids: readonly string[]) {
    this.transacao(() => {
      const s = this.db.prepare(`UPDATE outbox SET status = 'SYNCED', last_error = NULL WHERE event_id = ? AND status = 'PENDING'`);
      for (const id of ids) s.run(id);
    });
  }

  marcarFalhos(rejeicoes: readonly { eventId: string; motivo: string }[]) {
    this.transacao(() => {
      const s = this.db.prepare(`UPDATE outbox SET status = 'FAILED', last_error = ? WHERE event_id = ? AND status = 'PENDING'`);
      for (const r of rejeicoes) s.run(r.motivo, r.eventId);
    });
  }

  /** Mantém PENDING e agenda a próxima tentativa. `proxima` recebe o número de tentativas já feitas. */
  adiar(ids: readonly string[], erro: string, proxima: (tentativas: number) => number) {
    this.transacao(() => {
      const ler = this.db.prepare('SELECT attempts FROM outbox WHERE event_id = ?');
      const s = this.db.prepare(`UPDATE outbox SET attempts = attempts + 1, next_attempt_at = ?, last_error = ? WHERE event_id = ? AND status = 'PENDING'`);
      for (const id of ids) {
        const { attempts } = ler.get(id) as { attempts: number };
        s.run(proxima(attempts), erro, id);
      }
    });
  }

  /** Próximo instante em que há algo para enviar, ou null se não houver pendência. */
  proximaTentativa(): number | null {
    const l = this.db.prepare(`SELECT min(next_attempt_at) t FROM outbox WHERE status = 'PENDING'`).get() as { t: number | null };
    return l.t;
  }

  contagem(): Contagem {
    const c: Contagem = { PENDING: 0, SYNCED: 0, FAILED: 0 };
    for (const l of this.db.prepare('SELECT status, count(*) n FROM outbox GROUP BY status').all() as { status: StatusOutbox; n: number }[]) c[l.status] = l.n;
    return c;
  }

  /** Para os ensaios: identificadores e conteúdo, para comparar antes e depois de um reinício. */
  instantaneo(): Map<string, string> {
    const linhas = this.db.prepare(`SELECT e.event_id, e.payload, o.status FROM detection_event e JOIN outbox o USING (event_id)`).all() as { event_id: string; payload: string; status: string }[];
    return new Map(linhas.map((l) => [l.event_id, `${l.status}|${l.payload}`]));
  }

  /** Para o ensaio F5: devolve eventos já confirmados à fila, forçando o reenvio. */
  reabrir(ids: readonly string[]) {
    this.transacao(() => {
      const s = this.db.prepare(`UPDATE outbox SET status = 'PENDING', next_attempt_at = 0 WHERE event_id = ?`);
      for (const id of ids) s.run(id);
    });
  }

  registrarObservacao(o: Observacao) {
    this.inserirObservacao ??= this.db.prepare(`INSERT INTO observation_outbox (chave, payload) VALUES (?, ?)
      ON CONFLICT(chave) DO UPDATE SET payload = excluded.payload, status = 'PENDING'`);
    this.inserirObservacao.run(`${o.zoneId}|${o.zoneVersion}|${o.periodStart}`, JSON.stringify(o));
  }

  observacoesPendentes(limite: number, agora = Date.now()): { chave: string; observacao: Observacao }[] {
    return (this.db.prepare(`SELECT chave, payload FROM observation_outbox WHERE status = 'PENDING' AND next_attempt_at <= ? LIMIT ?`).all(agora, limite) as { chave: string; payload: string }[])
      .map((l) => ({ chave: l.chave, observacao: JSON.parse(l.payload) }));
  }

  marcarObservacoes(chaves: readonly string[], status: 'SYNCED' | 'FAILED' | { adiarAte: number }) {
    this.transacao(() => {
      const s = typeof status === 'string'
        ? this.db.prepare(`UPDATE observation_outbox SET status = '${status}' WHERE chave = ?`)
        : this.db.prepare(`UPDATE observation_outbox SET attempts = attempts + 1, next_attempt_at = ${Math.floor(status.adiarAte)} WHERE chave = ?`);
      for (const c of chaves) s.run(c);
    });
  }

  ler(chave: string): string | null {
    return (this.db.prepare('SELECT valor FROM kv WHERE chave = ?').get(chave) as { valor: string } | undefined)?.valor ?? null;
  }
  gravar(chave: string, valor: string) {
    this.db.prepare('INSERT INTO kv VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(chave, valor);
  }

  fechar() {
    this.db.close();
  }
}
