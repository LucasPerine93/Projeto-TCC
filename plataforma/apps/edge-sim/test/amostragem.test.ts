import { Observacao, type CodigoEpi, type EstadosEpi, type ZonaVigente } from '@sst/contracts';
import { describe, expect, it } from 'vitest';
import { Amostragem, type PessoaNoQuadro } from '../src/regras/amostragem.ts';

const zona = (zoneId: string, extra: Partial<ZonaVigente> = {}): ZonaVigente => ({ zoneId, version: 1, name: zoneId, severity: 'MEDIUM', restricted: false, polygonXZ: [], requiredEpi: ['HELMET', 'VEST'], ...extra });
const comum = zona('Z02');
const risco = zona('Z03', { restricted: true, severity: 'HIGH' });
const ppe = (helmet: EstadosEpi['helmet'], vest: EstadosEpi['vest']): EstadosEpi => ({ helmet, vest });
const COM = ppe('PRESENT', 'PRESENT');
const pessoa = (p: EstadosEpi, zonas: ZonaVigente[], trackRef = 't-1'): PessoaNoQuadro => ({ trackRef, ppe: p, zonas });

/** Um quadro por segundo a partir de zero; fecha a janela no minuto seguinte. */
function minuto(quadros: PessoaNoQuadro[][], vigentes: ZonaVigente[]) {
  const a = new Amostragem();
  quadros.forEach((q, s) => a.quadro(s * 1000, q, vigentes));
  const saida = a.quadro(60_000, [], vigentes);
  saida.forEach((o) => Observacao.parse(o)); // toda saída respeita o contrato, inclusive a soma das parcelas
  return Object.fromEntries(saida.map((o) => [`${o.zoneId}@${o.zoneVersion}`, o]));
}

it('uma amostra por segundo e por zona, indeterminadas separadas, mesmo com vários quadros no segundo', () => {
  const z = zona('Z02', { requiredEpi: ['HELMET'] });
  const a = new Amostragem();
  (['PRESENT', 'PRESENT', 'NOT_DETECTED', 'UNKNOWN'] as const).forEach((h, s) => {
    a.quadro(s * 1000, [pessoa(ppe(h, 'PRESENT'), [z])], [z]);
    a.quadro(s * 1000 + 500, [pessoa(ppe(h, 'PRESENT'), [z])], [z]);
  });
  const [o] = a.quadro(60_000, [], [z]);
  expect(o).toMatchObject({ zoneId: 'Z02', periodStart: new Date(0).toISOString(), totalSamples: 4, compliantSamples: 2, unknownSamples: 1 });
  expect(o!.presence).toEqual({ samples: 4, unverifiedSamples: 1, riskSamples: 1, withoutHelmet: 1, withoutVest: 0, withoutBoth: 0, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0 });
});

describe('tempo em risco e as cinco parcelas', () => {
  const estados = [ppe('NOT_DETECTED', 'PRESENT'), ppe('PRESENT', 'NOT_DETECTED'), ppe('NOT_DETECTED', 'NOT_DETECTED'), COM, ppe('UNKNOWN', 'PRESENT'), ppe('NOT_DETECTED', 'UNKNOWN')];

  it('em zona de risco toda presença é risco, inclusive com EPI completo ou sem verificação', () => {
    const { 'Z03@1': o } = minuto(estados.map((e) => [pessoa(e, [risco])]), [risco]);
    expect(o!.presence).toEqual({ samples: 6, unverifiedSamples: 1, riskSamples: 6, withoutHelmet: 2, withoutVest: 1, withoutBoth: 1, fullPpeInRiskZone: 1, unverifiedInRiskZone: 1 });
    expect(o).toMatchObject({ totalSamples: 6, compliantSamples: 1, unknownSamples: 1 });
  });

  it('em zona comum só o EPI faltando é risco; o sem verificação fica à parte', () => {
    const { 'Z02@1': o } = minuto(estados.map((e) => [pessoa(e, [comum])]), [comum]);
    expect(o!.presence).toEqual({ samples: 6, unverifiedSamples: 1, riskSamples: 4, withoutHelmet: 2, withoutVest: 1, withoutBoth: 1, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0 });
  });

  it('zona de risco sem EPI exigido também gera amostra', () => {
    const z = zona('Z03', { restricted: true, requiredEpi: [] });
    const { 'Z03@1': o } = minuto([[pessoa(ppe('NOT_DETECTED', 'UNKNOWN'), [z])]], [z]);
    expect(o).toMatchObject({ totalSamples: 1, presence: { samples: 1, riskSamples: 1, fullPpeInRiskZone: 1 } });
  });

  it('EPI que a zona não exige não conta', () => {
    const z = zona('Z01', { requiredEpi: ['VEST'] });
    expect(minuto([[pessoa(ppe('NOT_DETECTED', 'PRESENT'), [z])]], [z])['Z01@1']!.presence!.riskSamples).toBe(0);
  });
});

describe('zonas sobrepostas: a pessoa conta uma vez, na zona de pior estado (D-32)', () => {
  const soma = (r: Record<string, Observacao>, c: 'samples' | 'riskSamples') => Object.values(r).reduce((s, o) => s + o.presence![c], 0);

  it('dentro da comum e da de risco, vale a de risco, em qualquer ordem', () => {
    for (const ordem of [[comum, risco], [risco, comum]]) {
      const r = minuto([[pessoa(ppe('NOT_DETECTED', 'PRESENT'), ordem)]], ordem);
      expect([r['Z03@1']!.presence!.riskSamples, r['Z02@1']!.presence!.samples, soma(r, 'riskSamples'), soma(r, 'samples')]).toEqual([1, 0, 1, 1]);
      // O denominador da taxa de conformidade continua por zona.
      expect([r['Z02@1']!.totalSamples, r['Z03@1']!.totalSamples]).toEqual([1, 1]);
    }
  });

  it('EPI faltando vence EPI sem verificação e conforme', () => {
    const [capacete, colete] = [zona('Z01', { requiredEpi: ['HELMET'], severity: 'HIGH' }), zona('Z02', { requiredEpi: ['VEST'], severity: 'LOW' })];
    const r = minuto([[pessoa(ppe('UNKNOWN', 'NOT_DETECTED'), [capacete, colete])]], [capacete, colete]);
    expect([r['Z02@1']!.presence!.withoutVest, r['Z01@1']!.presence!.samples, soma(r, 'riskSamples')]).toEqual([1, 0, 1]);
  });

  it('não chama de "EPI completo" quem está sem o EPI da zona sobreposta', () => {
    const semRegra = zona('Z03', { restricted: true, requiredEpi: [] });
    const outra = zona('Z02', { requiredEpi: ['HELMET'] as CodigoEpi[] });
    const r = minuto([[pessoa(ppe('NOT_DETECTED', 'PRESENT'), [outra, semRegra])]], [outra, semRegra]);
    expect(r['Z03@1']!.presence).toMatchObject({ riskSamples: 1, withoutHelmet: 1, fullPpeInRiskZone: 0 });
  });

  it('quem troca de zona dentro do mesmo segundo também conta uma vez, na pior', () => {
    const a = new Amostragem();
    a.quadro(200, [pessoa(COM, [comum])], [comum, risco]);
    a.quadro(800, [pessoa(COM, [risco])], [comum, risco]);
    const r = a.quadro(60_000, [], [comum, risco]);
    expect(r.map((o) => [o.zoneId, o.presence!.samples])).toEqual([['Z02', 0], ['Z03', 1]]);
  });

  it('duas pessoas no mesmo segundo somam dois', () => {
    expect(minuto([[pessoa(COM, [risco], 'a'), pessoa(COM, [risco], 'b')]], [risco])['Z03@1']!.presence!.riskSamples).toBe(2);
  });
});

it('a regra é a da versão da zona que valia em cada quadro', () => {
  const v1 = zona('Z02', { requiredEpi: ['HELMET'] });
  const v2 = zona('Z02', { version: 2, requiredEpi: ['VEST'] });
  const a = new Amostragem();
  const semCapacete = ppe('NOT_DETECTED', 'PRESENT');
  for (let s = 0; s < 10; s++) a.quadro(s * 1000, [pessoa(semCapacete, [v1])], [v1]);
  for (let s = 10; s < 30; s++) a.quadro(s * 1000, [pessoa(semCapacete, [v2])], [v2]);
  const r = a.quadro(60_000, [], [v2]);
  expect(r.map((o) => [o.zoneVersion, o.presence!.samples, o.presence!.riskSamples])).toEqual([[1, 10, 10], [2, 20, 0]]);
});

describe('zero não é sem dado', () => {
  it('minuto com a placa ligada e ninguém no piso gera linha com zero, só nas zonas monitoradas', () => {
    const livre = zona('Z09', { requiredEpi: [] });
    const r = minuto([[], []], [comum, risco, livre]);
    expect(Object.keys(r)).toEqual(['Z02@1', 'Z03@1']);
    expect(r['Z03@1']).toMatchObject({ totalSamples: 0, presence: { samples: 0, riskSamples: 0 } });
  });

  it('minutos em que a placa ficou parada não geram linha nenhuma', () => {
    const a = new Amostragem();
    a.quadro(0, [], [comum]);
    const depois = a.quadro(10 * 60_000, [], [comum]); // parou no minuto 0, voltou no minuto 10
    const seguinte = a.quadro(11 * 60_000, [], [comum]);
    expect([...depois, ...seguinte].map((o) => Date.parse(o.periodStart) / 60_000)).toEqual([0, 10]);
  });
});
