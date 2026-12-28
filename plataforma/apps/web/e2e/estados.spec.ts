import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import '@sst/api/ambiente';
import type { Analise, CasoDetalhe, ListaCasos } from '@sst/contracts';

// Fase F5: as mesmas palavras em todas as telas, e os estados que quase nunca aparecem: vazio, carregando, erro e sem permissão.
type Papel = 'ADMIN' | 'TECNICO' | 'OPERADOR';
type Tema = 'claro' | 'escuro';

async function entrar(page: Page, papel: Papel) {
  await page.goto('/app/entrar');
  await page.getByLabel('E-mail').fill(process.env[`SEED_${papel}_EMAIL`]!);
  await page.getByLabel('Senha').fill(process.env[`SEED_${papel}_PASSWORD`]!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Painel' })).toBeVisible();
}
/** A preferência é da conta; aqui só a resposta é trocada. */
async function usarTema(context: BrowserContext, tema: Tema) {
  await context.addInitScript((t) => localStorage.setItem('tema', t), tema);
  await context.route('**/portal/preferencias', async (rota) => rota.fulfill({ json: { ...(await (await rota.fetch()).json()), tema } }));
}
async function semViolacao(page: Page, nome: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${nome}: ${v.id} ${v.help} ${v.nodes[0]?.target}`)).toEqual([]);
}
/** As telas são independentes: abrem em três abas ao mesmo tempo. */
async function emAbas<T>(context: BrowserContext, telas: readonly T[], f: (page: Page, tela: T) => Promise<void>) {
  const fila = [...telas];
  await Promise.all([0, 1, 2].map(async () => {
    for (let t = fila.shift(); t !== undefined; t = fila.shift()) {
      const page = await context.newPage();
      await f(page, t);
      await page.close();
    }
  }));
}

/** Tela, o que ela lê da API, resposta vazia e o que ela diz quando não há nada. */
const TELAS: [url: string, api: string, vazia: unknown, diz: string][] = [
  ['/app/ocorrencias/registros', '**/portal/eventos?*', { itens: [], proximoCursor: null }, 'Nenhum registro nas últimas 24 horas.'],
  ['/app/ocorrencias', '**/portal/casos?*', { itens: [], total: 0 }, 'Nenhum caso'],
  ['/app/tratativas', '**/portal/incidentes*', [], 'Nenhuma tratativa'],
  ['/app/ajustes/auditoria', '**/portal/auditoria?*', { itens: [], proximoCursor: null }, 'Nenhum registro desta ação.'],
  ['/app/ajustes/placa', '**/portal/dispositivos', [], 'Nenhuma placa cadastrada.'],
  ['/app/ajustes/interessados', '**/portal/interessados', [], 'Nenhum contato recebido ainda.'],
  ['/app/ajustes/zonas', '**/portal/zonas', [], 'Nenhuma zona cadastrada.'],
];
const SO_ERRO: [url: string, api: string][] = [['/app', '**/portal/painel?*'], ['/app/analise', '**/portal/analise?*'], ['/app/ajustes/calculos', '**/portal/indicadores?*'], ['/app/piso', '**/portal/gemeo'], ['/app/piso/calor', '**/portal/calor?*'], ['/app/ajustes/zonas', '**/portal/gemeo'], ['/app/piso/calor', '**/portal/gemeo']];

test.describe('estados e palavras', () => {
  test('nenhuma tela usa as palavras antigas, e o código da zona só aparece em Zonas', async ({ page, context }) => {
    await entrar(page, 'ADMIN');
    const casos = (await (await page.request.get('/api/v1/portal/casos?periodo=7d')).json()) as ListaCasos;
    const [caso, tratativa] = [casos.itens[0]!.id, ((await (await page.request.get('/api/v1/portal/incidentes')).json()) as { id: string }[])[0]!.id];
    const antigas = /\b(incidentes?|eventos?|amostras?|indetermina\w*|outbox|gêmeo|conformidade observada|detecção incorreta|não detectado|SST)\b|não foi possível verificar/i;
    const urls = [...TELAS.map(([u]) => u), ...SO_ERRO.map(([u]) => u), '/app/relatorios', '/app/ajustes', '/app/piso/replay', `/app/ocorrencias/${caso}`, `/app/ocorrencias/${caso}/registro`, `/app/tratativas/${tratativa}`];
    const achados: string[] = [];
    await emAbas(context, urls, async (aba, url) => {
      await aba.goto(url);
      await expect(aba.locator('main h1')).toBeAttached();
      await expect(aba.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
      // Inclui o que só o leitor de tela lê: rótulos e descrições de imagem.
      const texto = await aba.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title]')].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('title') ?? ''}`)].join('\n'));
      for (const linha of texto.split('\n')) if (antigas.test(linha) || (/\bZ0\d\b/.test(linha) && url !== '/app/ajustes/zonas' && url !== '/app/ajustes/auditoria')) achados.push(`${url}: ${linha.trim()}`);
    });
    expect(achados).toEqual([]);
  });

  for (const tema of ['claro', 'escuro'] as const) {
    for (const [parte, telas] of [['listas', TELAS], ['números e piso', SO_ERRO]] as const) test(`erro no tema ${tema}, ${parte}: cada tela diz o que houve e volta com "Tentar de novo"`, async ({ page, context }) => {
      await usarTema(context, tema);
      await entrar(page, 'ADMIN');
      await emAbas(context, telas.map(([u, a]) => [u, a] as const), async (aba, [url, api]) => {
        let fora = true;
        await aba.route(api, (r) => (fora ? r.fulfill({ status: 500, json: { error: 'INTERNAL' } }) : r.continue()));
        await aba.goto(url);
        const aviso = aba.locator('main').getByRole('alert').first();
        await expect(aviso, url).toBeVisible({ timeout: 15_000 });
        await expect(aba.locator('main'), url).not.toContainText(/Nenhum|\b0 /);
        await semViolacao(aba, `${url} com erro`);
        // O servidor volta depois do clique: antes, a releitura automática da tela tiraria o botão do lugar.
        await aviso.getByRole('button', { name: 'Tentar de novo' }).click();
        fora = false;
        await expect(aba.locator('main').getByRole('alert'), url).toHaveCount(0, { timeout: 15_000 });
      });
    });

    test(`vazio e carregando no tema ${tema}: uma linha em palavras, sem número inventado`, async ({ page, context }) => {
      await usarTema(context, tema);
      await entrar(page, 'ADMIN');
      await emAbas(context, TELAS, async (aba, [url, api, vazia, diz]) => {
        let soltar = () => {};
        const espera = new Promise<void>((r) => { soltar = r; });
        await aba.route(api, async (r) => {
          await espera;
          await r.fulfill({ json: vazia });
        });
        await aba.goto(url);
        await expect(aba.locator('main').getByText('Carregando', { exact: true }).first(), url).toBeAttached();
        await expect(aba.getByText(diz), url).toHaveCount(0);
        soltar();
        await expect(aba.locator('main').getByText(diz).first(), url).toBeVisible();
        await semViolacao(aba, `${url} vazia`);
      });
    });

    test(`sem permissão no tema ${tema}: a tela explica, e a API recusa`, async ({ page, context }) => {
      await usarTema(context, tema);
      await entrar(page, 'OPERADOR');
      await emAbas(context, [['/app/tratativas', 'incidentes'], ['/app/relatorios', 'relatorios/periodo.pdf'], ['/app/piso/replay', 'replay'], ['/app/ajustes/zonas', 'zonas/Z01/versoes'], ['/app/ajustes/auditoria', 'auditoria'], ['/app/ajustes/interessados', 'interessados']] as const, async (aba, [url, api]) => {
        await aba.goto(url);
        await expect(aba.getByText('Sem permissão', { exact: true }), url).toBeVisible();
        await semViolacao(aba, `${url} sem permissão`);
        expect((await aba.request.get(`/api/v1/portal/${api}`)).status(), api).toBe(403);
      });
    });
  }

  test('caso com muitos registros: pontos no mapa, número só no aberto, e a fita diz quantos faltam', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const casos = (await (await page.request.get('/api/v1/portal/casos?periodo=7d')).json()) as ListaCasos;
    const id = casos.itens.find((c) => c.eventType === 'ZONE_INTRUSION')!.id;
    // O mesmo caso, com 25 registros em lugares diferentes.
    await page.route(`**/portal/casos/${id}`, async (rota) => {
      const c = (await (await rota.fetch()).json()) as CasoDetalhe;
      const base = c.registrosLista[0]!;
      const registrosLista = Array.from({ length: 25 }, (_, i) => ({
        ...base, eventId: i ? `${base.eventId.slice(0, -2)}${String(i).padStart(2, '0')}` : base.eventId,
        capturedAt: new Date(Date.parse(base.capturedAt) + i * 60_000).toISOString(), position: { x: 3.8 + (i % 5) * 0.4, z: 3.8 + Math.floor(i / 5) * 0.7 },
      }));
      await rota.fulfill({ json: { ...c, registros: 25, registrosLista } });
    });
    for (const largura of [1440, 390]) {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto(`/app/ocorrencias/${id}?periodo=7d`);
      const mapa = page.getByRole('img', { name: /^Posição de 25 registros no piso/ });
      await expect(mapa.locator('circle')).toHaveCount(25);
      await expect(mapa.locator('text')).toHaveText(['1']);
      const fita = page.getByRole('tablist', { name: 'Registros do caso' });
      const [anterior, proximo] = [page.getByRole('button', { name: 'Registro anterior' }), page.getByRole('button', { name: 'Próximo registro' })];
      await expect(page.locator('[data-fora="depois"]')).toHaveText(/^\+\d+$/);
      await expect(page.locator('[data-fora="antes"]')).toHaveCount(0);
      await expect(anterior).toHaveAttribute('aria-disabled', 'true');

      await proximo.click();
      await expect(fita.getByRole('tab', { name: /^Registro 2,/ })).toHaveAttribute('aria-selected', 'true');
      await mapa.locator('g[data-registro="13"] circle').click();
      await expect(mapa.locator('text')).toHaveText(['13']);
      await expect(page.getByText('registro 13 de 25')).toBeVisible();
      await expect(fita.getByRole('tab', { name: /^Registro 13,/ })).toBeInViewport();
      await expect(page.locator('[data-fora="antes"]')).toBeVisible();
      await fita.getByRole('tab', { name: /^Registro 13,/ }).press('End');
      await expect(proximo).toHaveAttribute('aria-disabled', 'true');
      await expect(page.locator('[data-fora="depois"]')).toHaveCount(0);
      await anterior.click();
      await expect(mapa.locator('text')).toHaveText(['24']);
    }
  });

  test('auditoria: registros de versões antigas aparecem com as palavras de hoje, e código desconhecido não some', async ({ page }) => {
    await entrar(page, 'ADMIN');
    const usuario = { name: 'Ana (demo)', role: 'TECNICO_SST' };
    const antigo = (id: string, action: string, entity: string, entityId: string | null, metadata: unknown) => ({ id, action, entity, entityId, metadata, usuario, createdAt: '2026-12-21T12:00:00.000Z' });
    await page.route('**/portal/auditoria?*', (r) => r.fulfill({ json: { proximoCursor: null, itens: [
      antigo('5', 'INCIDENT_CREATE', 'Incident', '3f6c1a2e-7d41-4b0e-9a55-0c2f8e1d6b93', { eventos: 2, severity: 'HIGH' }),
      antigo('4', 'EVENT_REVIEW', 'DetectionEvent', '3f6c1a2e-7d41-4b0e-9a55-0c2f8e1d6b94', { reason: 'OCCLUSION' }),
      antigo('3', 'REPORT_EXPORT', 'Report', 'eventos.csv', { linhas: 12, filtro: {} }),
      antigo('2', 'CODIGO_DE_OUTRA_VERSAO', 'Coisa', 'x1', null),
    ] } }));
    await page.goto('/app/ajustes/auditoria');
    const linhas = page.getByRole('table', { name: 'Registros de auditoria' }).locator('tbody tr');
    await expect(linhas.nth(0)).toContainText('Abriu tratativatratativa 3f6c1a2e2 registros');
    await expect(linhas.nth(1)).toContainText('Marcou detecção erradaregistro 3f6c1a2eOclusão');
    await expect(linhas.nth(2)).toContainText('Exportou relatóriorelatório eventos.csv12 linhas');
    await expect(linhas.nth(3)).toContainText('CODIGO_DE_OUTRA_VERSAOCoisa x1');
  });

  test('Análise: as 12 horas cabem em 390 px, e até duas zonas vão pelo nome', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const zonas = (n: number) => async (rota: Parameters<Parameters<Page['route']>[1]>[0]) => {
      const a = (await (await rota.fetch()).json()) as Analise;
      const porZona = ['Entorno da máquina', 'Bancada de montagem', 'Circulação', 'Doca'].map((nome, i) => ({ id: `Z0${i + 3}`, nome, valor: 600 })).slice(0, n);
      await rota.fulfill({ json: { ...a, porZona, destaque: { id: 'Z03', nome: 'Entorno da máquina' } } });
    };
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route('**/portal/analise?*', zonas(3));
    await page.goto('/app/analise');
    const tabela = page.getByRole('region', { name: /^Dia da semana e hora/ }).locator('table').filter({ visible: true });
    await expect(tabela).toHaveCount(1);
    const horas = await tabela.locator('tbody th').allInnerTexts();
    expect(horas).toEqual(expect.arrayContaining(Array.from({ length: 12 }, (_, i) => `${i + 6}h`)));
    await expect(tabela.locator('thead th')).toContainText(['', 'seg', 'ter', 'qua', 'qui', 'sex']);
    const caixa = (await tabela.boundingBox())!;
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const dia = page.getByRole('region', { name: 'Minutos em risco por dia útil' });
    await expect(dia.getByText('Bancada de montagem e Circulação', { exact: true })).toBeVisible();

    await page.unroute('**/portal/analise?*');
    await page.route('**/portal/analise?*', zonas(4));
    await page.reload();
    await expect(dia.getByText('outras zonas', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(tabela.locator('thead th')).toContainText(['', '6h', '17h'].slice(0, 2));
  });
});
