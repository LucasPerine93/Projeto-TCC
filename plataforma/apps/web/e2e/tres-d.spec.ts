import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import '@sst/api/ambiente';
import { PORTAS } from './banco-e2e.ts';

// Fase 5. Roda depois de portal.spec.ts (ordem alfabética, um worker): a zona editada aqui não altera as capturas da Fase 4.
const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/fase-5');
const SIM = `http://127.0.0.1:${PORTAS.sim}`;
const TORRE = `http://127.0.0.1:${PORTAS.torre}`;
const credencial = (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') => ({ email: process.env[`SEED_${papel}_EMAIL`]!, senha: process.env[`SEED_${papel}_PASSWORD`]! });

async function entrar(page: Page, papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') {
  const { email, senha } = credencial(papel);
  await page.goto('/app/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Painel' })).toBeVisible();
}

async function cenaPronta(page: Page) {
  await expect(page.locator('main canvas')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

async function capturar(page: Page, nome: string, largura: number, pagina = false) {
  await page.screenshot({ path: path.join(CAPTURAS, `${nome}-${largura}.png`), fullPage: pagina });
}

/** Valor para datetime-local no fuso do navegador (America/Sao_Paulo no Playwright). */
const campoLocal = (page: Page, msAtras: number) =>
  page.evaluate((ms) => {
    const d = new Date(Date.now() - ms);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }, msAtras);

const Z03_ORIGINAL = {
  name: 'Entorno da máquina', severity: 'HIGH', restricted: true, requiredEpi: ['HELMET', 'VEST'],
  polygonXZ: [{ x: 3.5, z: 3.5 }, { x: 5.75, z: 3 }, { x: 5.75, z: 7 }, { x: 4.25, z: 7.5 }, { x: 3.25, z: 5.5 }],
};

test.describe.serial('portal 3D', () => {
  test('aceite: zona editada no portal chega ao simulador pelo /edge/config e muda o comportamento dele', async ({ page, request }) => {
    test.setTimeout(120_000);
    await entrar(page, 'TECNICO');
    // A Z03 original pode ou não estar sinalizando agora (os trabalhadores são aleatórios); o que importa é a versão.
    const estado = async () => (await request.get(`${SIM}/estado`)).json();
    await expect.poll(async () => (await estado()).configVersion, { timeout: 15_000 }).toBeTruthy(); // o simulador pode estar acabando de subir
    const antes = await estado();

    await page.goto('/app/ajustes/zonas');
    await page.getByRole('button', { name: /Z03 Entorno da máquina/ }).click();
    await expect(page.getByRole('heading', { name: 'Editar Z03' })).toBeVisible();
    // Pela tabela de vértices (o mesmo caminho de quem usa teclado): o piso inteiro, como zona de risco sem EPI exigido.
    await page.getByRole('button', { name: 'Remover vértice 5' }).click();
    const piso = [[0, 0], [6, 0], [6, 8], [0, 8]];
    for (const [i, [x, z]] of piso.entries()) {
      await page.getByLabel(`x do vértice ${i + 1}`).fill(String(x));
      await page.getByLabel(`z do vértice ${i + 1}`).fill(String(z));
    }
    await page.getByRole('checkbox', { name: 'Capacete' }).uncheck();
    await page.getByRole('checkbox', { name: 'Colete' }).uncheck();
    await page.getByRole('button', { name: 'Salvar nova versão' }).click();
    await expect(page.getByText(/Z03 salva na versão 2/)).toBeVisible();
    await expect(page.getByText('Versão 2', { exact: true })).toBeVisible();

    // A placa simulada recebe a versão nova e passa a sinalizar a Z03: todos os rastros estão dentro dela.
    await expect.poll(async () => (await (await request.get(`${SIM}/estado`)).json()).configVersion, { timeout: 20_000 }).not.toBe(antes.configVersion);
    await expect.poll(async () => (await (await request.get(`${SIM}/estado`)).json()).zonas.Z03, { timeout: 30_000 }).toBe('VERMELHO');
    // Comportamento novo: entradas em zona de risco decididas com a versão 2, para os rastros que estão no piso.
    const entradasV2 = async () => {
      const r = await page.request.get('/api/v1/portal/eventos?tipo=ZONE_INTRUSION&zona=Z03&limite=200');
      const { itens } = (await r.json()) as { itens: { zone: { version: number | null } | null; trackRef?: string }[] };
      return itens.filter((e) => e.zone?.version === 2).length;
    };
    await expect.poll(entradasV2, { timeout: 30_000 }).toBeGreaterThanOrEqual(3);

    // A torre simulada recebe o mesmo estado direto da placa.
    const torre = await page.context().newPage();
    for (const largura of [1440, 390]) {
      await torre.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
      await torre.goto(TORRE);
      await expect(torre.getByRole('status')).toContainText('Vermelho');
      await expect(torre.locator('#zonas')).toContainText('Z03');
      await torre.evaluate(() => document.fonts.ready);
      await capturar(torre, 'torre', largura, true);
    }
    await torre.close();

    // E a linha do tempo mostra as entradas com a versão 2 da zona.
    await page.goto('/app/ocorrencias?tipo=ZONE_INTRUSION&periodo=1h');
    await expect(page.locator('main').getByText('Entorno da máquina').filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });

    // Volta a Z03 ao desenho original, como nova versão (o histórico guarda as três).
    const r = await page.request.put('/api/v1/portal/zonas/Z03', { headers: { Origin: new URL(page.url()).origin }, data: { ...Z03_ORIGINAL, versaoBase: 2 } });
    expect(r.status()).toBe(200);
    expect((await r.json()).version).toBe(3);
  });

  test('operador vê o gêmeo, mas não edita zonas nem abre o replay', async ({ page }) => {
    await entrar(page, 'OPERADOR');
    const nav = page.getByRole('navigation', { name: 'Portal' }).first();
    await expect(nav.getByRole('link', { name: 'Piso 3D' })).toBeVisible();
    await page.goto('/app/ajustes');
    await expect(page.getByRole('link', { name: 'Placa e câmera' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Zonas' })).toHaveCount(0);
    await page.goto('/app/piso');
    await cenaPronta(page);
    await expect(page.getByRole('navigation', { name: 'Modos do gêmeo' }).getByRole('link', { name: 'Replay' })).toHaveCount(0);
    await page.goto('/app/ajustes/zonas');
    await expect(page.getByText(/edição de zonas e regras fica disponível/)).toBeVisible();
    const agora = Date.now();
    const r = await page.request.get(`/api/v1/portal/replay?de=${new Date(agora - 60_000).toISOString()}&ate=${new Date(agora).toISOString()}`);
    expect(r.status()).toBe(403);
  });

  test('gêmeo ao vivo recebe posições da placa simulada', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await page.goto('/app/piso');
    await cenaPronta(page);
    await expect(page.getByRole('complementary', { name: 'Estado do piso' }).getByText(/\d+ rastros? no piso/)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Última posição: (agora|há \d+ segundos?)/)).toBeVisible();
  });

  test('acessibilidade das telas 3D: sem violação grave ou crítica (axe, WCAG 2.2 AA)', async ({ page }) => {
    await entrar(page, 'TECNICO');
    for (const url of ['/app/piso', '/app/piso/calor', '/app/piso/replay', '/app/ajustes/zonas']) {
      await page.goto(url);
      await cenaPronta(page);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(graves.map((v) => `${url}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
    }
    await page.goto(TORRE);
    await expect(page.getByRole('status')).not.toContainText('Indisponível');
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `torre: ${v.id} ${v.help}`)).toEqual([]);
  });

  for (const largura of [1440, 390]) {
    test(`capturas de tela em ${largura} px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
      const pagina = largura === 390;
      await entrar(page, 'TECNICO');

      await page.goto('/app/piso');
      await cenaPronta(page);
      await expect(page.getByText(/\d+ rastros? no piso/)).toBeVisible({ timeout: 10_000 });
      await capturar(page, 'gemeo', largura, pagina);

      await page.goto('/app/piso/calor');
      await cenaPronta(page);
      await capturar(page, 'calor-ocorrencias', largura, pagina);
      if (largura === 1440) {
        await page.getByText('Permanência', { exact: true }).click();
        await cenaPronta(page);
        await capturar(page, 'calor-permanencia', largura, pagina);
      }

      await page.goto('/app/piso/replay');
      await cenaPronta(page);
      await page.getByLabel('Início').fill(await campoLocal(page, 3 * 60_000));
      await page.getByRole('button', { name: 'Carregar trajetórias' }).click();
      await expect(page.getByRole('heading', { name: 'Reprodução' })).toBeVisible();
      await page.locator('#r-vel').click();
      await page.getByRole('option', { name: '8×' }).click();
      await page.getByRole('button', { name: 'Reproduzir' }).click();
      await page.waitForTimeout(2500);
      await page.getByRole('button', { name: 'Pausar' }).click();
      await page.waitForTimeout(400);
      await capturar(page, 'replay', largura, pagina);

      await page.goto('/app/ajustes/zonas');
      await cenaPronta(page);
      await capturar(page, 'zonas', largura, pagina);
      await page.getByRole('button', { name: /Z02 Bancada de montagem/ }).click();
      await expect(page.getByRole('heading', { name: 'Editar Z02' })).toBeVisible();
      await page.waitForTimeout(600);
      await capturar(page, 'zona-edicao', largura, pagina);
    });
  }
});
