import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { EventoBorda } from '@sst/contracts';
import { Outbox } from '../outbox/outbox.ts';
import { Enviador } from '../sync/enviador.ts';
import { RedeSimulada } from '../sync/rede.ts';
import type { ServidorDeEnsaio } from './servidor.ts';

export type Resultado = {
  id: string;
  falha: string;
  gerados: number;
  noServidor: number;
  linhas: number;
  perda: number;
  duplicidade: number;
  tRecS: number | null;
  aceitos: number;
  duplicados: number;
  rejeitados: number;
  observacao: string;
  ok: boolean;
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function eventoSintetico(i: number): EventoBorda {
  return {
    eventId: randomUUID(), eventType: i % 3 === 0 ? 'ZONE_INTRUSION' : 'PPE_MISSING',
    capturedAt: new Date(Date.now() - (1000 - i) * 1000).toISOString(),
    zoneId: i % 3 === 0 ? 'Z03' : 'Z02', zoneVersion: 1, homographyVersion: 1, modelVersion: 'ei-model-1127250-2',
    position: { x: 1 + (i % 4), z: 3 + (i % 3) }, ppe: { helmet: 'NOT_DETECTED', vest: 'PRESENT' },
    confidence: { person: 0.9, helmet: null, vest: 0.85 }, trackRef: `ensaio-${i % 7}`,
  };
}

type Ambiente = { outbox: Outbox; rede: RedeSimulada; enviador: Enviador; pasta: string; arquivo: string };

function montar(s: ServidorDeEnsaio, pasta?: string): Ambiente {
  const dir = pasta ?? mkdtempSync(path.join(os.tmpdir(), 'sst-ensaio-'));
  const arquivo = path.join(dir, 'outbox.db');
  const outbox = new Outbox(arquivo);
  const rede = new RedeSimulada();
  // Espera curta para o ensaio caber em segundos; a fórmula é a mesma do modo normal.
  const enviador = new Enviador({ outbox, api: s.url, deviceId: s.deviceId, token: s.token, transporte: rede.transporte, tamanhoLote: 50, t0: 100, tMax: 1000 });
  return { outbox, rede, enviador, pasta: dir, arquivo };
}

/** Roda ciclos até não restar pendência ou estourar o prazo. */
async function drenar(a: Ambiente, prazoMs = 30_000) {
  const fim = Date.now() + prazoMs;
  while (Date.now() < fim) {
    const r = await a.enviador.ciclo();
    if (r.tipo === 'VAZIO') {
      const proxima = a.outbox.proximaTentativa();
      if (proxima === null) return;
      await esperar(Math.max(5, Math.min(100, proxima - Date.now())));
    }
  }
  throw new Error('prazo esgotado com eventos pendentes');
}

function gerar(a: Ambiente, s: ServidorDeEnsaio, m: number, inicio = 0) {
  const ids: string[] = [];
  for (let i = 0; i < m; i++) {
    const e = eventoSintetico(inicio + i);
    a.outbox.registrar(s.deviceId, e, `evidencias/${e.eventId}.jpg`);
    ids.push(e.eventId);
  }
  return ids;
}

async function medir(s: ServidorDeEnsaio, a: Ambiente, id: string, falha: string, ids: string[], extra: Partial<Resultado> = {}): Promise<Resultado> {
  const { linhas, distintos } = await s.contar(ids);
  const perda = (ids.length - distintos) / ids.length;
  const duplicidade = distintos === 0 ? 0 : (linhas - distintos) / distintos;
  const t = a.enviador.totais;
  return {
    id, falha, gerados: ids.length, noServidor: distintos, linhas, perda, duplicidade, tRecS: null,
    aceitos: t.aceitos, duplicados: t.duplicados, rejeitados: t.rejeitados, observacao: '',
    ok: perda === 0 && duplicidade === 0 && a.outbox.contagem().PENDING === 0, ...extra,
  };
}

const limpar = (a: Ambiente) => {
  a.outbox.fechar();
  rmSync(a.pasta, { recursive: true, force: true });
};

export const CENARIOS: Record<string, { falha: string; rodar: (s: ServidorDeEnsaio, m: number) => Promise<Resultado> }> = {
  F1: {
    falha: 'Operação sem pendrive',
    async rodar(s, m) {
      const a = montar(s);
      try {
        // Nenhum caminho de mídia removível existe aqui: evento e Outbox ficam no armazenamento interno.
        a.rede.online = false;
        const ids = gerar(a, s, m);
        const salvosLocalmente = a.outbox.contagem().PENDING;
        a.rede.online = true;
        await drenar(a);
        const r = await medir(s, a, 'F1', this.falha, ids, { observacao: `${salvosLocalmente}/${m} gravados localmente antes de qualquer rede` });
        return { ...r, ok: r.ok && salvosLocalmente === m };
      } finally {
        limpar(a);
      }
    },
  },
  F2: {
    falha: 'Reinício com pendências',
    async rodar(s, m) {
      const a = montar(s);
      const pasta = a.pasta;
      let b: Ambiente | null = null;
      try {
        const ids = gerar(a, s, m);
        await a.enviador.ciclo(); // um lote sai antes da "queda de energia"
        const antes = a.outbox.instantaneo();
        a.outbox.fechar();
        b = montar(s, pasta);
        const depois = b.outbox.instantaneo();
        const preservado = antes.size === depois.size && [...antes].every(([k, v]) => depois.get(k) === v);
        await drenar(b);
        const r = await medir(s, b, 'F2', this.falha, ids, { observacao: preservado ? `IDs e conteúdo idênticos após reabrir (${antes.size} eventos)` : 'CONTEÚDO DIVERGENTE após reabrir' });
        return { ...r, aceitos: r.aceitos + a.enviador.totais.aceitos, ok: r.ok && preservado };
      } finally {
        if (b) limpar(b);
        else rmSync(pasta, { recursive: true, force: true });
      }
    },
  },
  F3: {
    falha: 'Desconexão por intervalos crescentes',
    async rodar(s, m) {
      const a = montar(s);
      try {
        const ids: string[] = [];
        const janelas = [500, 1000, 2000];
        let reconexao = 0;
        for (const [n, janela] of janelas.entries()) {
          a.rede.online = false;
          const fim = Date.now() + janela;
          ids.push(...gerar(a, s, Math.ceil(m / janelas.length), ids.length));
          // Tentativas durante a queda: todas falham e nada se perde.
          while (Date.now() < fim) {
            await a.enviador.ciclo();
            await esperar(20);
          }
          a.rede.online = true;
          reconexao = Date.now();
          if (n < janelas.length - 1) await esperar(50);
        }
        await drenar(a);
        const tRecS = ((a.enviador.totais.ultimoAck ?? reconexao) - reconexao) / 1000;
        return await medir(s, a, 'F3', this.falha, ids, { tRecS, observacao: `quedas de ${janelas.map((j) => String(j / 1000).replace('.', ',')).join('; ')} s; ${a.enviador.totais.falhas} tentativas falharam sem perda` });
      } finally {
        limpar(a);
      }
    },
  },
  F4: {
    falha: 'Queda após o envio, antes da confirmação',
    async rodar(s, m) {
      const a = montar(s);
      try {
        const ids = gerar(a, s, m);
        a.rede.respostasPerdidas = 2; // o servidor grava dois lotes, mas a placa não recebe o ACK
        await a.enviador.ciclo();
        await a.enviador.ciclo();
        const pendentesAposPerda = a.outbox.contagem().PENDING;
        await drenar(a);
        const r = await medir(s, a, 'F4', this.falha, ids, { observacao: `${pendentesAposPerda} continuaram pendentes sem ACK; o reenvio voltou como duplicata` });
        return { ...r, ok: r.ok && pendentesAposPerda === m && r.duplicados > 0 };
      } finally {
        limpar(a);
      }
    },
  },
  F5: {
    falha: 'Reenvio deliberado do mesmo eventId',
    async rodar(s, m) {
      const a = montar(s);
      try {
        const ids = gerar(a, s, m);
        await drenar(a);
        for (let i = 0; i < 3; i++) {
          a.outbox.reabrir(ids);
          await drenar(a);
        }
        const r = await medir(s, a, 'F5', this.falha, ids, { observacao: 'cada evento enviado 4 vezes' });
        return { ...r, ok: r.ok && r.duplicados === 3 * m };
      } finally {
        limpar(a);
      }
    },
  },
  F6: {
    falha: 'Lote parcialmente rejeitado',
    async rodar(s, m) {
      const a = montar(s);
      try {
        const ids = gerar(a, s, m);
        const invalidos = [1, 2, 3].map((i) => {
          const e = { ...eventoSintetico(10_000 + i), ppe: { helmet: true, vest: false } };
          a.outbox.registrar(s.deviceId, e);
          return e.eventId;
        });
        await drenar(a);
        const c = a.outbox.contagem();
        const { linhas: invalidosNoServidor } = await s.contar(invalidos);
        const r = await medir(s, a, 'F6', this.falha, ids, {
          observacao: `${m} válidos + ${invalidos.length} inválidos no mesmo lote: ${c.FAILED} marcados FAILED na borda, ${invalidosNoServidor} no servidor`,
        });
        return { ...r, ok: r.ok && c.FAILED === invalidos.length && invalidosNoServidor === 0 };
      } finally {
        limpar(a);
      }
    },
  },
};

const pct = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
export function tabela(resultados: Resultado[]): string {
  const linhas = resultados.map((r) =>
    `| ${r.id} — ${r.falha} | ${r.gerados} | ${r.noServidor} | ${pct(r.perda)} | ${pct(r.duplicidade)} | ${r.tRecS === null ? '—' : r.tRecS.toFixed(2).replace('.', ',')} | ${r.aceitos}/${r.duplicados}/${r.rejeitados} | ${r.ok ? 'OK' : 'FALHOU'} | ${r.observacao} |`);
  return ['| Falha aplicada | Gerados | No servidor | Perda | Duplicidade | T_rec (s) | Aceitos/dup./rej. | Critério | Observação |', '|---|---|---|---|---|---|---|---|---|', ...linhas].join('\n');
}
