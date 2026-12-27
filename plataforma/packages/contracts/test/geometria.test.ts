import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { areaPoligono, calcularHomografia, calcularHomografiaInversa, metroParaPixel, pixelParaMetro, pontoEmPoligono, validarPoligono } from '../src/index.ts';

const p = (x: number, z: number) => ({ x, z });
const emL = [p(0, 0), p(4, 0), p(4, 2), p(2, 2), p(2, 4), p(0, 4)];

describe('ponto em polígono (zona em L, côncava)', () => {
  it.each([
    ['interno', p(1, 1), true],
    ['interno no braço', p(1, 3.9), true],
    ['na reentrância', p(3, 3), false],
    ['externo', p(5, 1), false],
    ['sobre a aresta', p(4, 1), true],
    ['sobre a aresta horizontal', p(3, 2), true],
    ['no vértice', p(4, 0), true],
    ['no vértice côncavo', p(2, 2), true],
    ['1 mm para fora da aresta', p(4.001, 1), false],
    ['alinhado com vértices, fora', p(-1, 2), false],
  ])('%s', (_n, ponto, esperado) => {
    expect(pontoEmPoligono(ponto, emL)).toBe(esperado);
    expect(pontoEmPoligono(ponto, [...emL].reverse())).toBe(esperado);
  });
});

describe('validação do polígono', () => {
  it('aceita polígonos simples', () => {
    expect(validarPoligono(emL)).toBeNull();
    expect(validarPoligono([p(0, 0), p(1, 0), p(2, 0), p(2, 2)])).toBeNull(); // vértice no meio da aresta
    expect(areaPoligono(emL)).toBe(12);
  });
  it.each([
    ['dois vértices', [p(0, 0), p(1, 1)]],
    ['gravata-borboleta', [p(0, 0), p(2, 2), p(2, 0), p(0, 2)]],
    ['vértice repetido', [p(0, 0), p(0, 0), p(1, 1)]],
    ['colinear', [p(0, 0), p(1, 1), p(2, 2)]],
    ['aresta que volta sobre si', [p(0, 0), p(4, 0), p(2, 0), p(2, 2)]],
  ])('rejeita %s', (_n, v) => expect(validarPoligono(v)).not.toBeNull());
});

describe('homografia', () => {
  const pixels = [{ x: 212, y: 168 }, { x: 447, y: 175 }, { x: 610, y: 452 }, { x: 38, y: 440 }];
  const piso = [p(0, 0), p(6, 0), p(6, 8), p(0, 8)];
  const h = calcularHomografia(pixels, piso)!;

  it('leva os quatro pontos de calibração aos cantos do piso', () => {
    pixels.forEach((px, i) => {
      const m = pixelParaMetro(h, px)!;
      expect(m.x).toBeCloseTo(piso[i]!.x, 9);
      expect(m.z).toBeCloseTo(piso[i]!.z, 9);
    });
  });
  it('a volta (metro para pixel) desfaz a ida', () => {
    const volta = calcularHomografiaInversa(pixels, piso)!;
    for (const m of [p(0.3, 0.4), p(3, 4), p(5.2, 7.1)]) {
      const de = pixelParaMetro(h, metroParaPixel(volta, m)!)!;
      expect(de.x).toBeCloseTo(m.x, 8);
      expect(de.z).toBeCloseTo(m.z, 8);
    }
  });
  it('recusa três pontos colineares', () => {
    const colinear = [{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 200 }, { x: 0, y: 300 }];
    expect(calcularHomografia(colinear, piso)).toBeNull();
  });
  it('coincide com Homografia de python/visao/homografia.py (main)', (ctx) => {
    const visao = path.resolve(import.meta.dirname, '../../../../python/visao');
    const alvo = { x: 330, y: 300 };
    // Extrai por AST só os imports de topo e a classe Homografia, sem importar o módulo da placa
    // (nada de config.py nem do pendrive). A instância nasce sem __init__ e recebe a matriz calculada.
    const codigo = `
import ast, json, sys
try:
    import numpy as np
except ImportError:
    sys.exit(77)
fonte = open(sys.argv[1], encoding="utf-8").read()
corpo = ast.parse(fonte).body
classe = [n for n in corpo if isinstance(n, ast.ClassDef) and n.name == "Homografia"]
assert len(classe) == 1, "classe Homografia não encontrada em homografia.py"
imports = [n for n in corpo if isinstance(n, (ast.Import, ast.ImportFrom))]
ns = {}
exec(compile(ast.Module(imports + classe, []), "placa", "exec"), ns)
e = json.loads(sys.argv[2])
h = object.__new__(ns["Homografia"])
H = h._calibrar(e["px"], e["piso"])
h._matriz_atual = H
print(json.dumps({"H": np.asarray(H).flatten().tolist(), "m": [float(v) for v in h.pixel_para_metro(e["alvo"])]}))
`;
    const entrada = JSON.stringify({ px: pixels.map((q) => [q.x, q.y]), piso: piso.map((q) => [q.x, q.z]), alvo: [alvo.x, alvo.y] });
    const r = spawnSync('python', ['-I', '-c', codigo, path.join(visao, 'homografia.py'), entrada], { encoding: 'utf8' });
    if (r.error || r.status === 77) return ctx.skip('Python com numpy não disponível');
    expect(r.stderr).toBe('');
    const borda = JSON.parse(r.stdout.trim().split('\n').at(-1)!) as { H: number[]; m: [number, number] };
    borda.H.forEach((v, i) => expect(h[i]!).toBeCloseTo(v, 8));
    const m = pixelParaMetro(h, alvo)!;
    expect(m.x).toBeCloseTo(borda.m[0], 8);
    expect(m.z).toBeCloseTo(borda.m[1], 8);
  });
});
