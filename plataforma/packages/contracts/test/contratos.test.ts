import { describe, expect, it } from 'vitest';
import { EventoBorda, LoteEventos, Observacao, PoligonoXZ, PedidoSalvarZona, acoesSugeridas, epiNoCaso, estadoPresenca, foraDoPiso, horaLocal, segundosNormais, turnoDaHora, ultimosDiasUteis } from '../src/index.ts';

const evento = {
  eventId: '0b8f6b52-6c0e-4a53-9d8e-0d6f3c3c7a11',
  eventType: 'PPE_MISSING',
  capturedAt: '2026-12-11T12:00:00Z',
  zoneId: 'Z03',
  zoneVersion: 4,
  homographyVersion: 2,
  modelVersion: 'ei-model-1127250-2',
  position: { x: 2.45, z: 3.18 },
  ppe: { helmet: 'PRESENT', vest: 'NOT_DETECTED' },
  confidence: { person: 0.94, helmet: 0.91, vest: null },
};

describe('evento da borda', () => {
  it('aceita o exemplo do contrato B.5', () => expect(EventoBorda.parse(evento)).toEqual(evento));
  it.each([
    ['UUID inválido', { eventId: 'abc' }],
    ['tipo desconhecido', { eventType: 'FACE_MATCH' }],
    ['horário sem fuso', { capturedAt: '2026-12-11T12:00:00' }],
    ['horário fora de UTC', { capturedAt: '2026-12-11T12:00:00-03:00' }],
    ['EPI booleano', { ppe: { helmet: true, vest: false } }],
    ['confiança acima de 1', { confidence: { person: 1.2, helmet: null, vest: null } }],
    ['posição não finita', { position: { x: Number.NaN, z: 1 } }],
    ['sem versão da zona', { zoneVersion: undefined }],
  ])('rejeita %s', (_nome, troca) => expect(EventoBorda.safeParse({ ...evento, ...troca }).success).toBe(false));

  it('o envelope não derruba o lote por causa de um evento inválido', () => {
    const lote = { deviceId: 'uno-q-001', batchId: evento.eventId, events: [evento, { lixo: true }] };
    expect(LoteEventos.safeParse(lote).success).toBe(true);
  });
});

it('observação não pode ter mais conformes e indeterminadas que o total', () => {
  const o = { zoneId: 'Z01', zoneVersion: 1, periodStart: evento.capturedAt, periodSeconds: 60, totalSamples: 10 };
  expect(Observacao.safeParse({ ...o, compliantSamples: 7, unknownSamples: 3 }).success).toBe(true);
  expect(Observacao.safeParse({ ...o, compliantSamples: 8, unknownSamples: 3 }).success).toBe(false);
});

it('polígono inválido é recusado pelo schema com mensagem legível', () => {
  const r = PoligonoXZ.safeParse([{ x: 0, z: 0 }, { x: 1, z: 1 }]);
  expect(r.error?.issues[0]?.message).toContain('3 vértices');
});

describe('gêmeo', () => {
  const zona = (restricted: boolean, requiredEpi: ('HELMET' | 'VEST')[]) => ({ restricted, requiredEpi });
  it('estado da cápsula segue a regra ternária', () => {
    expect(estadoPresenca({ helmet: 'PRESENT', vest: 'PRESENT' }, [])).toBe('SEM_EXIGENCIA');
    expect(estadoPresenca({ helmet: 'NOT_DETECTED', vest: 'NOT_DETECTED' }, [])).toBe('SEM_EXIGENCIA');
    expect(estadoPresenca({ helmet: 'PRESENT', vest: 'PRESENT' }, [zona(false, ['HELMET', 'VEST'])])).toBe('CONFORME');
    expect(estadoPresenca({ helmet: 'UNKNOWN', vest: 'PRESENT' }, [zona(false, ['HELMET', 'VEST'])])).toBe('DESCONHECIDO');
    expect(estadoPresenca({ helmet: 'UNKNOWN', vest: 'NOT_DETECTED' }, [zona(false, ['HELMET', 'VEST'])])).toBe('PARCIAL');
    expect(estadoPresenca({ helmet: 'NOT_DETECTED', vest: 'PRESENT' }, [zona(true, ['HELMET'])])).toBe('RISCO');
    expect(estadoPresenca({ helmet: 'PRESENT', vest: 'PRESENT' }, [zona(true, [])])).toBe('RISCO');
    // Em zona de risco a presença já é risco, com EPI completo ou sem verificação.
    expect(estadoPresenca({ helmet: 'PRESENT', vest: 'UNKNOWN' }, [zona(true, ['HELMET', 'VEST'])])).toBe('RISCO');
    // Só o EPI exigido conta: capacete ausente numa zona que só exige colete continua conforme.
    expect(estadoPresenca({ helmet: 'NOT_DETECTED', vest: 'PRESENT' }, [zona(false, ['VEST'])])).toBe('CONFORME');
    // Pior caso entre zonas sobrepostas.
    expect(estadoPresenca({ helmet: 'NOT_DETECTED', vest: 'PRESENT' }, [zona(false, ['VEST']), zona(false, ['HELMET'])])).toBe('PARCIAL');
  });

  it('pedido de zona arredonda ao centímetro, ordena EPIs e recusa polígono inválido', () => {
    const ok = PedidoSalvarZona.parse({
      name: ' Prensa ', severity: 'HIGH', restricted: true, requiredEpi: ['VEST', 'HELMET', 'VEST'],
      polygonXZ: [{ x: 1.004, z: 1 }, { x: 2, z: 1 }, { x: 2, z: 2.0049 }],
    });
    expect(ok).toMatchObject({ name: 'Prensa', requiredEpi: ['HELMET', 'VEST'], polygonXZ: [{ x: 1, z: 1 }, { x: 2, z: 1 }, { x: 2, z: 2 }] });
    expect(PedidoSalvarZona.safeParse({ ...ok, polygonXZ: [{ x: 0, z: 0 }, { x: 1, z: 0 }] }).success).toBe(false);
    const gravata = [{ x: 0, z: 0 }, { x: 2, z: 2 }, { x: 2, z: 0 }, { x: 0, z: 2 }];
    expect(PedidoSalvarZona.safeParse({ ...ok, polygonXZ: gravata }).success).toBe(false);
    expect(foraDoPiso([{ x: 0, z: 0 }, { x: 6.01, z: 8 }, { x: 3, z: 3 }], { widthM: 6, lengthM: 8 })).toBe(false);
    expect(foraDoPiso([{ x: 0, z: 0 }, { x: 6.2, z: 8 }, { x: 3, z: 3 }], { widthM: 6, lengthM: 8 })).toBe(true);
  });
});

it('dias úteis pulam fim de semana e feriado, e o tempo normal de um dia é o dos turnos', () => {
  expect(ultimosDiasUteis('2026-12-28', 3)).toEqual(['2026-12-23', '2026-12-24', '2026-12-28']);
  expect(ultimosDiasUteis('2026-12-27', 1)).toEqual(['2026-12-24']);
  expect([undefined, 'manha', 'tarde', 'fora'].map((t) => segundosNormais(t as 'manha') / 3600)).toEqual([12, 6, 6, 12]);
});

it('ações sugeridas: no máximo duas, pela tabela, sem pedir EPI que não faltou', () => {
  const caso = (eventType: 'PPE_MISSING' | 'ZONE_INTRUSION', capacete: number, colete: number, hora = '17') => acoesSugeridas({
    eventType, inicio: `2026-12-23T${hora}:00:00Z`,
    epi: { helmet: epiNoCaso(capacete ? ['NOT_DETECTED'] : ['PRESENT']), vest: epiNoCaso(colete ? ['NOT_DETECTED'] : ['PRESENT']) },
  }).map((a) => a.descricao);
  expect(caso('ZONE_INTRUSION', 1, 0)).toEqual(['Refazer a marcação do piso', 'Conversar com a equipe da tarde']);
  expect(caso('PPE_MISSING', 1, 0, '12')).toEqual(['Conferir se há capacete disponível no local', 'Conversar com a equipe da manhã']);
  expect(caso('PPE_MISSING', 0, 1)[0]).toBe('Conferir se há colete disponível no local');
  expect(caso('PPE_MISSING', 1, 1, '23')).toEqual(['Conferir se há capacete e colete disponíveis no local', 'Conversar com quem estava no local']);
});

it('turnos: 12h já é tarde, 18h já é fora, e a hora é a do site', () => {
  expect([5, 6, 11, 12, 17, 18].map(turnoDaHora)).toEqual(['fora', 'manha', 'manha', 'tarde', 'tarde', 'fora']);
  expect(horaLocal(Date.parse('2026-12-22T02:30:00Z'))).toEqual({ dia: '2026-12-21', hora: 23, minuto: 30 });
});
