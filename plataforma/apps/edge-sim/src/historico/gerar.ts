import { createHash } from 'node:crypto';
import { diaDeOperacao, inicioDoDia, somarDias, type AmostraRastro, type ConfigBorda, type EventoBorda, type Observacao } from '@sst/contracts';
import { criarAleatorio, type Aleatorio } from '../aleatorio.ts';
import { BordaSimulada } from '../borda.ts';
import { ritmoDeTurno } from '../mundo/ritmo.ts';
import { Outbox } from '../outbox/outbox.ts';
import { RedeSimulada } from '../sync/rede.ts';

const MIN = 60_000;
export const SEMENTE_HISTORICO = 20261226;
export const VERSAO_MODELO_HISTORICO = 'simulador-historico-1';
/** Em cada dia de operação, a chance de a placa ficar um período fora do ar, e por quanto tempo. */
const CHANCE_FALHA = 0.12;
const FALHA_H = [2, 6] as const;

export type DiaSimulado = {
  dia: string;
  operacao: boolean;
  /** Período em que a placa ficou parada: não gera nenhuma linha, e o portal mostra "sem dado". */
  falha: { de: Date; ate: Date } | null;
  eventos: EventoBorda[];
  observacoes: Observacao[];
  /** Só quando pedidos: posição de cada pessoa, segundo a segundo. */
  rastros: AmostraRastro[];
};

/** O que o cenário de demonstração muda no dia comum. Vazio no histórico normal. */
export type VariacaoDoDia = { idaAMaquina?: (instante: number) => number; ate?: Date; comRastros?: boolean };

const uuidDe = (rnd: Aleatorio) => () => {
  const b = Buffer.from(Array.from({ length: 16 }, () => Math.floor(rnd() * 256)));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
};

/**
 * Um dia da placa simulada em tempo acelerado. Usa a mesma BordaSimulada do `npm run dev` (mundo, máquina de estados,
 * amostragem e Outbox), com um relógio que anda um segundo por quadro. Nenhum total é escolhido: tudo sai das regras.
 * A semente do dia vem da semente geral mais a data, então o mesmo dia sai sempre igual.
 */
export function simularDia(dia: string, config: ConfigBorda, semente = SEMENTE_HISTORICO, variacao: VariacaoDoDia = {}): DiaSimulado {
  const rnd = criarAleatorio(createHash('sha256').update(`${semente}|${dia}`).digest().readUInt32LE());
  const inicio = inicioDoDia(dia);
  const fim = Math.min(inicioDoDia(somarDias(dia, 1)), variacao.ate?.getTime() ?? Infinity);
  const operacao = diaDeOperacao(dia);
  const ritmo = ritmoDeTurno(rnd, variacao.idaAMaquina);
  const novoId = uuidDe(rnd);

  let falha: DiaSimulado['falha'] = null;
  if (rnd() < CHANCE_FALHA && operacao) {
    const de = inicio + Math.floor(rnd.entre(7 * 60, 14 * 60)) * MIN;
    falha = { de: new Date(de), ate: new Date(de + Math.floor(rnd.entre(...FALHA_H) * 60) * MIN) };
  }

  const eventos: EventoBorda[] = [];
  const observacoes: Observacao[] = [];
  const rastros: AmostraRastro[] = [];
  // Depois da falha a placa reinicia: quem estava com ocorrência aberta fica sem registro de fim, como na vida real.
  const trechos = falha ? [[inicio, falha.de.getTime()], [falha.ate.getTime(), fim]] as const : [[inicio, fim]] as const;
  for (const [de, ate] of trechos) {
    const outbox = new Outbox(':memory:');
    outbox.gravar('config', JSON.stringify(config));
    const borda = new BordaSimulada({
      api: '', deviceId: config.deviceId, token: '', modelVersion: VERSAO_MODELO_HISTORICO, outbox, rede: new RedeSimulada(),
      semente: Math.floor(rnd() * 2 ** 32), ritmo, novoId,
    });
    // O quadro em `ate` só fecha o último minuto. Sem ninguém no piso, um quadro por minuto basta.
    for (let t = de; t <= ate; ) {
      eventos.push(...borda.quadro(t, 1000));
      if (variacao.comRastros && t < fim) rastros.push(...borda.rastros());
      t += borda.ultimas.length === 0 && t % MIN === 0 ? MIN : 1000;
    }
    observacoes.push(...outbox.observacoesPendentes(1_000_000, Infinity).map((o) => o.observacao));
    outbox.fechar();
  }
  return { dia, operacao, falha, eventos: eventos.filter((e) => Date.parse(e.capturedAt) < fim), observacoes, rastros };
}
