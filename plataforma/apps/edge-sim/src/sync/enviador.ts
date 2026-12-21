import { randomUUID } from 'node:crypto';
import { LIMITE_EVENTOS_POR_LOTE, RespostaLote } from '@sst/contracts';
import type { Outbox } from '../outbox/outbox.ts';
import { espera } from './espera.ts';
import type { Transporte } from './rede.ts';

export type OpcoesEnviador = {
  outbox: Outbox;
  api: string;
  deviceId: string;
  token: string;
  transporte: Transporte;
  tamanhoLote?: number;
  t0?: number;
  tMax?: number;
  aleatorio?: () => number;
  agora?: () => number;
};

export type ResultadoCiclo =
  | { tipo: 'VAZIO' }
  | { tipo: 'CONFIRMADO'; aceitos: number; duplicados: number; rejeitados: number; semResposta: number }
  | { tipo: 'FALHA'; motivo: string; adiados: number };

export type Totais = { lotes: number; aceitos: number; duplicados: number; rejeitados: number; falhas: number; ultimoAck: number | null };

/**
 * Worker de envio, separado da câmera (TCC Figura 5). Nunca apaga pendência: o que não for
 * explicitamente confirmado continua PENDING e volta com espera exponencial.
 */
export class Enviador {
  readonly totais: Totais = { lotes: 0, aceitos: 0, duplicados: 0, rejeitados: 0, falhas: 0, ultimoAck: null };
  private tamanhoLote: number;
  private readonly agora: () => number;

  constructor(private readonly o: OpcoesEnviador) {
    this.tamanhoLote = Math.min(o.tamanhoLote ?? 50, LIMITE_EVENTOS_POR_LOTE);
    this.agora = o.agora ?? Date.now;
  }

  private proxima = (k: number) => this.agora() + espera(k, { t0: this.o.t0, tMax: this.o.tMax, aleatorio: this.o.aleatorio });

  private headers() {
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${this.o.token}` };
  }

  async ciclo(): Promise<ResultadoCiclo> {
    const { outbox } = this.o;
    const lote = outbox.pendentes(this.tamanhoLote, this.agora());
    if (lote.length === 0) return { tipo: 'VAZIO' };
    const ids = lote.map((l) => l.eventId);
    const falha = (motivo: string): ResultadoCiclo => {
      outbox.adiar(ids, motivo, this.proxima);
      this.totais.falhas++;
      return { tipo: 'FALHA', motivo, adiados: ids.length };
    };

    let resposta: Response;
    try {
      resposta = await this.o.transporte(`${this.o.api}/api/v1/edge/events/batch`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ deviceId: this.o.deviceId, batchId: randomUUID(), events: lote.map((l) => l.payload) }),
      });
    } catch (e) {
      // Sem resposta: não dá para saber se o servidor gravou. Continua pendente; o reenvio é seguro.
      return falha((e as Error).message || 'NETWORK_ERROR');
    }

    if (resposta.status === 413) {
      this.tamanhoLote = Math.max(1, Math.floor(this.tamanhoLote / 2));
      outbox.adiar(ids, 'PAYLOAD_TOO_LARGE', () => this.agora());
      return { tipo: 'FALHA', motivo: 'PAYLOAD_TOO_LARGE', adiados: ids.length };
    }
    if (!resposta.ok) return falha(`HTTP_${resposta.status}`);

    const corpo = RespostaLote.safeParse(await resposta.json().catch(() => null));
    if (!corpo.success) return falha('INVALID_ACK');

    const enviados = new Set(ids);
    const confirmados = [...corpo.data.acceptedEventIds, ...corpo.data.duplicateEventIds].filter((id) => enviados.has(id));
    const definitivos = corpo.data.rejectedEvents.filter((r) => !r.retryable && r.eventId && enviados.has(r.eventId));
    // Rejeição sem eventId legível: localiza pelo índice no lote enviado.
    for (const r of corpo.data.rejectedEvents) {
      if (!r.eventId && r.index !== undefined && !r.retryable && lote[r.index]) definitivos.push({ ...r, eventId: lote[r.index]!.eventId });
    }
    outbox.marcarSincronizados(confirmados);
    outbox.marcarFalhos(definitivos.map((r) => ({ eventId: r.eventId!, motivo: r.reason })));
    const resolvidos = new Set([...confirmados, ...definitivos.map((r) => r.eventId!)]);
    const restantes = ids.filter((id) => !resolvidos.has(id));
    if (restantes.length) outbox.adiar(restantes, 'NOT_ACKNOWLEDGED', this.proxima);

    this.totais.lotes++;
    this.totais.aceitos += corpo.data.acceptedEventIds.length;
    this.totais.duplicados += corpo.data.duplicateEventIds.length;
    this.totais.rejeitados += definitivos.length;
    this.totais.ultimoAck = this.agora();
    return { tipo: 'CONFIRMADO', aceitos: corpo.data.acceptedEventIds.length, duplicados: corpo.data.duplicateEventIds.length, rejeitados: definitivos.length, semResposta: restantes.length };
  }

  /** Agregados de observação: mesmo princípio, lote inteiro. */
  async cicloObservacoes(): Promise<void> {
    const { outbox } = this.o;
    const lote = outbox.observacoesPendentes(200, this.agora());
    if (lote.length === 0) return;
    const chaves = lote.map((l) => l.chave);
    try {
      const r = await this.o.transporte(`${this.o.api}/api/v1/edge/observations`, {
        method: 'POST', headers: this.headers(),
        body: JSON.stringify({ deviceId: this.o.deviceId, observations: lote.map((l) => l.observacao) }),
      });
      if (r.ok) outbox.marcarObservacoes(chaves, 'SYNCED');
      else if (r.status === 422) outbox.marcarObservacoes(chaves, 'FAILED');
      else outbox.marcarObservacoes(chaves, { adiarAte: this.proxima(1) });
    } catch {
      outbox.marcarObservacoes(chaves, { adiarAte: this.proxima(1) });
    }
  }
}
