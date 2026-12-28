import { randomUUID } from 'node:crypto';
import { avaliarEpi, type CondicaoEpi, type EstadosEpi, type EventoBorda, type EventType, type PosicaoMetros, type ZonaVigente } from '@sst/contracts';

export type Condicao = CondicaoEpi;
export type EstadoRastro = 'NORMAL' | 'SUSPEITO' | 'CONFIRMADO' | 'INDETERMINADO';
export type Sinal = 'VERDE' | 'AMBAR' | 'VERMELHO';

/**
 * Condição de um rastro em uma zona. Em zona de risco a presença já é a condição observada, com qualquer estado de EPI (D-73).
 * Fora dela, UNKNOWN nunca vira violação (regra 6).
 */
export const avaliar = (ppe: EstadosEpi, zona: ZonaVigente): Condicao => (zona.restricted ? 'VIOLACAO' : avaliarEpi(ppe, zona.requiredEpi));

export type Observacao = {
  trackRef: string;
  instante: number;
  posicao: PosicaoMetros;
  ppe: EstadosEpi;
  confianca: EventoBorda['confidence'];
};

/** O que basta para registrar uma mudança. Sem posição quando a pessoa sumiu da cena: nada é inventado (D-106). */
type Leitura = Omit<Observacao, 'posicao'> & { posicao: PosicaoMetros | null };

type Estado = {
  estado: EstadoRastro;
  condicao: Condicao | 'FORA';
  desde: number;
  zona: ZonaVigente;
  eventoAberto?: { eventId: string; tipo: EventType };
};

export type Contexto = { homographyVersion: number; modelVersion: string };

/**
 * Ciclo de vida por rastro e zona (TCC Figura 6). Só CONFIRMADO gera evento persistente;
 * INDETERMINADO gera INDETERMINATE; sair da zona ou o EPI voltar a PRESENT gera EVENT_RESOLVED.
 */
export class MaquinaZonas {
  private readonly estados = new Map<string, Estado>();

  /** `novoId` só muda no histórico simulado, que precisa ser repetível. */
  constructor(private readonly persistenciaMs = 1500, private readonly novoId: () => string = randomUUID) {}

  /** Chamado a cada quadro com as observações e as zonas vigentes. Devolve os eventos a persistir. */
  passo(observacoes: readonly Observacao[], zonas: readonly ZonaVigente[], dentro: (p: PosicaoMetros, z: ZonaVigente) => boolean, ctx: Contexto, agora = observacoes[0]?.instante ?? Date.now()): EventoBorda[] {
    const eventos: EventoBorda[] = [];
    const vistos = new Set<string>();

    const emitir = (o: Leitura, zona: ZonaVigente, tipo: EventType, relacionado?: string): string => {
      const eventId = this.novoId();
      eventos.push({
        eventId, eventType: tipo, capturedAt: new Date(o.instante).toISOString(),
        zoneId: zona.zoneId, zoneVersion: zona.version, homographyVersion: ctx.homographyVersion, modelVersion: ctx.modelVersion,
        position: o.posicao && { x: Math.round(o.posicao.x * 100) / 100, z: Math.round(o.posicao.z * 100) / 100 },
        ppe: o.ppe, confidence: o.confianca, trackRef: o.trackRef,
        ...(relacionado && { relatedEventId: relacionado }),
      });
      return eventId;
    };

    const atualizar = (chave: string, o: Leitura, zona: ZonaVigente, condicao: Condicao | 'FORA') => {
      let e = this.estados.get(chave);
      if (!e) {
        if (condicao === 'FORA' || condicao === 'OK') return;
        e = { estado: 'NORMAL', condicao, desde: o.instante, zona };
        this.estados.set(chave, e);
      }
      if (e.condicao !== condicao) {
        e.condicao = condicao;
        e.desde = o.instante;
      }
      const sustentada = o.instante - e.desde >= this.persistenciaMs;
      switch (e.estado) {
        case 'NORMAL':
          if (condicao === 'VIOLACAO' || condicao === 'INCERTO') e.estado = 'SUSPEITO';
          break;
        case 'SUSPEITO':
          if (condicao === 'OK' || condicao === 'FORA') e.estado = 'NORMAL';
          else if (sustentada && condicao === 'VIOLACAO') {
            const tipo: EventType = zona.restricted ? 'ZONE_INTRUSION' : 'PPE_MISSING';
            e.eventoAberto = { eventId: emitir(o, zona, tipo), tipo };
            e.estado = 'CONFIRMADO';
          } else if (sustentada && condicao === 'INCERTO') {
            emitir(o, zona, 'INDETERMINATE');
            e.estado = 'INDETERMINADO';
          }
          break;
        case 'INDETERMINADO':
          if (condicao === 'VIOLACAO') e.estado = 'SUSPEITO';
          else if (condicao === 'OK' || condicao === 'FORA') e.estado = 'NORMAL';
          break;
        case 'CONFIRMADO':
          // Incerteza não resolve nem agrava: o evento confirmado continua aberto.
          if (condicao === 'OK' || condicao === 'FORA') {
            emitir(o, zona, 'EVENT_RESOLVED', e.eventoAberto!.eventId);
            e.eventoAberto = undefined;
            e.estado = 'NORMAL';
          }
          break;
      }
      if (e.estado === 'NORMAL' && (condicao === 'FORA' || condicao === 'OK')) this.estados.delete(chave);
    };

    for (const o of observacoes) {
      for (const zona of zonas) {
        if (!dentro(o.posicao, zona)) continue;
        const chave = `${o.trackRef}|${zona.zoneId}`;
        vistos.add(chave);
        atualizar(chave, o, { ...zona }, avaliar(o.ppe, zona));
      }
    }
    // Rastros que saíram da zona (ou da cena): a condição deixa de existir.
    const ultima = new Map(observacoes.map((o) => [o.trackRef, o]));
    for (const [chave, e] of [...this.estados]) {
      if (vistos.has(chave)) continue;
      const o: Leitura = ultima.get(chave.split('|')[0]!) ?? { trackRef: chave.split('|')[0]!, instante: agora, posicao: null, ppe: { helmet: 'UNKNOWN', vest: 'UNKNOWN' }, confianca: { person: 0, helmet: null, vest: null } };
      atualizar(chave, o, e.zona, 'FORA');
    }
    return eventos;
  }

  /** Estado da sinalização demonstrativa (TCC Figura 7), sem o INDISPONIVEL, que cabe ao sinalizador. */
  sinal(): { sinal: Sinal; zonas: Record<string, Sinal> } {
    const zonas: Record<string, Sinal> = {};
    let sinal: Sinal = 'VERDE';
    for (const e of this.estados.values()) {
      if (e.estado !== 'CONFIRMADO') continue;
      const s: Sinal = e.zona.restricted ? 'VERMELHO' : 'AMBAR';
      if (zonas[e.zona.zoneId] !== 'VERMELHO') zonas[e.zona.zoneId] = s;
      if (sinal !== 'VERMELHO') sinal = s;
    }
    return { sinal, zonas };
  }

  estadoDe(trackRef: string, zoneId: string): EstadoRastro {
    return this.estados.get(`${trackRef}|${zoneId}`)?.estado ?? 'NORMAL';
  }
}
