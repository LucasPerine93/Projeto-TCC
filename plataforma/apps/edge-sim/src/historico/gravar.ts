import type { Banco } from '@sst/api/banco';
import { configDaPlaca, linhaEvento, linhaObservacao } from '@sst/api/linhas';
import { horaLocal, inicioDoDia, somarDias } from '@sst/contracts';
import { SEMENTE_HISTORICO, simularDia, type DiaSimulado, type VariacaoDoDia } from './gerar.ts';

export type ResumoHistorico = { de: Date; ate: Date; dias: Omit<DiaSimulado, 'eventos' | 'observacoes' | 'rastros'>[]; eventos: number; janelas: number };

export type OpcoesHistorico = {
  dias?: number; agora?: Date; semente?: number;
  /** Só o cenário de demonstração usa: o que muda em cada dia, e o próprio dia de hoje entra até `agora`. */
  variacao?: (dia: string) => VariacaoDoDia;
};

async function emLotes<T>(itens: T[], gravar: (lote: T[]) => Promise<unknown>, tamanho = 4000) {
  for (let i = 0; i < itens.length; i += tamanho) await gravar(itens.slice(i, i + tamanho));
}

/**
 * Grava `dias` dias completos de histórico simulado, até ontem. Só aceita dispositivo marcado como simulado: é essa marca
 * que faz o portal mostrar "dados simulados". Rodar de novo não duplica, porque o mesmo dia gera os mesmos registros.
 */
export async function gravarHistorico(banco: Banco, deviceId: string, { dias = 60, agora = new Date(), semente = SEMENTE_HISTORICO, variacao }: OpcoesHistorico = {}): Promise<ResumoHistorico> {
  const d = await banco.device.findUniqueOrThrow({ where: { id: deviceId } });
  if (!d.simulated) throw new Error(`O dispositivo ${deviceId} não é simulado. O histórico simulado só entra em dispositivo simulado.`);
  const config = await configDaPlaca(banco, d);
  const hoje = horaLocal(agora).dia;
  const lista = Array.from({ length: dias }, (_, i) => somarDias(hoje, i - dias));
  if (variacao) lista.push(hoje); // o cenário inclui o dia de hoje, até a hora marcada
  const [de, ate] = [new Date(inicioDoDia(lista[0]!)), variacao ? agora : new Date(inicioDoDia(hoje))];

  const gerados = lista.map((dia) => simularDia(dia, config, semente, variacao?.(dia)));
  const eventos = gerados.flatMap((g) => g.eventos).map((e) => {
    const linha = linhaEvento(e, d.id);
    // Atraso de rede de 0,3 a 1,3 s, tirado do próprio id para continuar repetível.
    return { ...linha, receivedAt: new Date(linha.capturedAt.getTime() + 300 + (parseInt(e.eventId.slice(0, 4), 16) % 1000)) };
  });
  const janelas = gerados.flatMap((g) => g.observacoes).map((o) => linhaObservacao(o, d.id));

  // Misturar com outros dados do mesmo período somaria duas simulações. Só segue se o que existe já for este histórico.
  const noPeriodo = { deviceId: d.id, capturedAt: { gte: de, lt: ate } };
  const [existentes, janelasExistentes] = await Promise.all([
    banco.detectionEvent.findMany({ where: noPeriodo, select: { eventId: true } }),
    banco.observationAggregate.count({ where: { deviceId: d.id, periodStart: { gte: de, lt: ate } } }),
  ]);
  const meus = new Set(eventos.map((e) => e.eventId));
  if (existentes.some((e) => !meus.has(e.eventId)) || (janelasExistentes > 0 && existentes.length === 0)) {
    throw new Error('Já há outros dados simulados nesse período. Nada foi gravado nem apagado: use um banco separado (--banco=<nome>).');
  }
  await emLotes(eventos, (data) => banco.detectionEvent.createMany({ data, skipDuplicates: true }));
  // São centenas de milhares de linhas: em JSON, o PostgreSQL insere o lote inteiro com um parâmetro só.
  await emLotes(janelas, (lote) => banco.$executeRaw`
    INSERT INTO "ObservationAggregate" SELECT * FROM jsonb_populate_recordset(NULL::"ObservationAggregate", ${JSON.stringify(lote)}::jsonb)
    ON CONFLICT DO NOTHING`, 20_000);
  const rastros = gerados.flatMap((g) => g.rastros).map((s) => ({
    deviceId: d.id, trackRef: s.trackRef, capturedAt: s.capturedAt, xMeters: s.position.x, zMeters: s.position.z, helmet: s.ppe.helmet, vest: s.ppe.vest, zoneId: s.zoneId, risk: s.risk ?? null,
  }));
  await emLotes(rastros, (lote) => banco.$executeRaw`
    INSERT INTO "TrackSample" SELECT * FROM jsonb_populate_recordset(NULL::"TrackSample", ${JSON.stringify(lote)}::jsonb)
    ON CONFLICT DO NOTHING`, 20_000);
  return { de, ate, dias: gerados.map(({ eventos: _e, observacoes: _o, rastros: _r, ...g }) => g), eventos: eventos.length, janelas: janelas.length };
}
