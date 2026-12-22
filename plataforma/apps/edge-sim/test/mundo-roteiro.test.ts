import type { ZonaVigente } from '@sst/contracts';
import { pontoEmPoligono } from '@sst/contracts';
import { describe, expect, it } from 'vitest';
import { Mundo } from '../src/mundo/mundo.ts';
import { MaquinaZonas } from '../src/regras/maquina.ts';

const PISO = { widthM: 6, lengthM: 8 };
const restrita: ZonaVigente = {
  zoneId: 'Z03', version: 1, name: 'Entorno da máquina', severity: 'HIGH', restricted: true,
  polygonXZ: [{ x: 3.5, z: 3.5 }, { x: 5.75, z: 3.5 }, { x: 5.75, z: 7.5 }, { x: 3.5, z: 7.5 }], requiredEpi: ['HELMET', 'VEST'],
};
const ctx = { homographyVersion: 1, modelVersion: 'm' };
const dentro = (p: { x: number; z: number }, z: ZonaVigente) => pontoEmPoligono(p, z.polygonXZ);

describe('modo roteiro do simulador (npm run demo)', () => {
  it('sem trabalhadores aleatórios, o piso fica vazio até o roteiro pôr alguém', () => {
    const m = new Mundo(PISO, 0);
    expect(m.passo(0, 200)).toEqual([]);
    m.definirRoteiro({ destino: { x: 1, z: 1 }, ppe: { helmet: 'PRESENT', vest: 'PRESENT' } });
    const obs = m.passo(200, 200);
    expect(obs).toHaveLength(1);
    expect(obs[0]!.trackRef).toMatch(/^demo-[a-z0-9]{4}-\d+$/);
    expect(obs[0]!.posicao).toEqual({ x: 1, z: 1 });
  });

  it('anda em linha reta na velocidade pedida, para no destino e não muda de EPI sozinha', () => {
    const m = new Mundo(PISO, 0);
    m.definirRoteiro({ destino: { x: 1, z: 1 }, ppe: { helmet: 'UNKNOWN', vest: 'PRESENT' } });
    m.definirRoteiro({ destino: { x: 4, z: 5 }, ppe: { helmet: 'UNKNOWN', vest: 'PRESENT' }, velocidade: 1 });
    m.passo(0, 1000);
    expect(m.pessoaRoteiro!.posicao.x).toBeCloseTo(1.6, 5);
    expect(m.pessoaRoteiro!.posicao.z).toBeCloseTo(1.8, 5);
    for (let t = 1; t < 400; t++) m.passo(t * 200, 200);
    expect(m.pessoaRoteiro).toMatchObject({ posicao: { x: 4, z: 5 }, chegou: true, ppe: { helmet: 'UNKNOWN', vest: 'PRESENT' } });
  });

  it('o destino fica dentro do piso', () => {
    const m = new Mundo(PISO, 0);
    expect(m.definirRoteiro({ destino: { x: -3, z: 99 }, ppe: { helmet: 'PRESENT', vest: 'PRESENT' } })!.posicao).toEqual({ x: 0, z: 8 });
  });

  it('entrar na zona restrita sem capacete confirma depois de 1,5 s, e sair encerra o mesmo evento', () => {
    const m = new Mundo(PISO, 0);
    const regras = new MaquinaZonas(1500);
    const sem = { helmet: 'NOT_DETECTED', vest: 'PRESENT' } as const;
    m.definirRoteiro({ destino: { x: 1, z: 5 }, ppe: sem });
    m.definirRoteiro({ destino: { x: 4.5, z: 5 }, ppe: sem, velocidade: 2 });
    const eventos = [];
    for (let t = 0; t < 40; t++) eventos.push(...regras.passo(m.passo(t * 200, 200), [restrita], dentro, ctx));
    expect(eventos.map((e) => e.eventType)).toEqual(['ZONE_INTRUSION']);
    expect(regras.sinal().sinal).toBe('VERMELHO');
    m.definirRoteiro({ destino: { x: 1, z: 5 }, ppe: sem, velocidade: 2 });
    for (let t = 40; t < 80; t++) eventos.push(...regras.passo(m.passo(t * 200, 200), [restrita], dentro, ctx));
    expect(eventos.map((e) => e.eventType)).toEqual(['ZONE_INTRUSION', 'EVENT_RESOLVED']);
    expect(eventos[1]!.relatedEventId).toBe(eventos[0]!.eventId);
    expect(regras.sinal().sinal).toBe('VERDE');
  });
});
