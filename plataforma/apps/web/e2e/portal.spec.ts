import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import '@sst/api/ambiente';

const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/fase-4');
const credencial = (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') => ({ email: process.env[`SEED_${papel}_EMAIL`]!, senha: process.env[`SEED_${papel}_PASSWORD`]! });

async function entrar(page: Page, papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') {
  const { email, senha } = credencial(papel);
  await page.goto('/app/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeVisible();
}

async function escolher(page: Page, campo: string, opcao: string | RegExp) {
  await page.locator(`#${campo}`).click();
  await page.getByRole('option', { name: opcao }).click();
}

test.describe.serial('portal', () => {
  test('técnico trata um evento de ponta a ponta', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await page.goto('/app/eventos?incidente=sem&tipo=PPE_MISSING');
    const marcaveis = page.getByRole('checkbox', { name: /Selecionar evento/ });
    await marcaveis.nth(0).check();
    await marcaveis.nth(1).check();
    await expect(page.getByText('2 eventos selecionados')).toBeVisible();
    await page.getByRole('region', { name: 'Eventos selecionados' }).getByRole('button', { name: 'Abrir incidente' }).click();

    const painel = page.getByRole('dialog', { name: 'Abrir incidente' });
    await expect(painel.getByLabel('Título')).toHaveValue(/EPI exigido não detectado/);
    await painel.getByLabel('Título').fill('Capacete não detectado na bancada, teste de ponta a ponta');
    await escolher(page, 'inc-resp', /Técnico de segurança do trabalho \(demo\)/);
    await painel.getByRole('button', { name: 'Abrir incidente' }).click();

    await expect(page).toHaveURL(/\/app\/incidentes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: /teste de ponta a ponta/ })).toBeVisible();
    await expect(page.locator('header').getByText('Em tratativa')).toBeVisible();

    await page.getByLabel('Descrição').fill('Orientar a equipe sobre o capacete na bancada de montagem.');
    await escolher(page, 'acao-dono', 'Técnico de segurança do trabalho (demo)');
    await page.getByRole('button', { name: 'Registrar ação' }).click();
    await expect(page.getByText('Orientar a equipe sobre o capacete na bancada de montagem.')).toBeVisible();

    // Com ação pendente, "Encerrado" fica indisponível e a interface diz por quê.
    await expect(page.getByText('Para encerrar, conclua ou cancele a ação pendente.')).toBeVisible();
    await page.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByText(/Concluída em/)).toBeVisible();
    await escolher(page, 'inc-status', 'Encerrado');
    await expect(page.locator('header').getByText('Encerrado', { exact: true })).toBeVisible();
    await expect(page.getByText(/Incidente encerrado\. Mude a situação/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Histórico' }).getByText('Abriu incidente')).toBeVisible();

    // Evidência: sob demanda, com aviso de auditoria.
    await page.getByRole('region', { name: /Eventos vinculados/ }).getByRole('link', { name: /Abrir evento/ }).first().click();
    await expect(page.getByText('Ver o incidente vinculado')).toBeVisible();
    await page.getByRole('button', { name: 'Ver evidência' }).click();
    await expect(page.getByText(/^[0-9a-f]{64}$/)).toBeVisible();
  });

  test('operador acompanha, mas não vê evidências nem trata incidentes', async ({ page }) => {
    await entrar(page, 'OPERADOR');
    const nav = page.getByRole('navigation', { name: 'Portal' }).first();
    await expect(nav.getByRole('link', { name: 'Linha do tempo' })).toBeVisible();
    for (const proibido of ['Incidentes', 'Relatórios', 'Auditoria']) await expect(nav.getByRole('link', { name: proibido })).toHaveCount(0);

    await page.goto('/app/eventos');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('link', { name: /Abrir evento/ }).first().click();
    await expect(page.getByText('Evidências são restritas a técnicos de segurança do trabalho e à administração.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver evidência' })).toHaveCount(0);

    // A interface esconde, mas quem recusa é o servidor.
    const id = page.url().split('/').at(-1)!;
    expect((await page.request.get(`/api/v1/portal/eventos/${id}/evidencia`)).status()).toBe(403);
    await page.goto('/app/incidentes');
    await expect(page.getByText('Seu papel não tem acesso a esta informação.')).toBeVisible();
  });

  test('administração lê a auditoria, inclusive o acesso negado', async ({ page }) => {
    await entrar(page, 'ADMIN');
    await page.goto('/app/auditoria');
    const tabela = page.getByRole('table', { name: 'Registros de auditoria' });
    await expect(tabela.getByText('Consultou evidência').first()).toBeVisible();
    await expect(tabela.getByText('Tentou consultar evidência sem permissão').first()).toBeVisible();
    await expect(tabela.getByText('Abriu incidente').first()).toBeVisible();
  });

  test('a placa simulada aparece em linha e o canal ao vivo conecta', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await expect(page.getByRole('status').filter({ hasText: 'Ao vivo' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Em linha')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('dados simulados').first()).toBeVisible();
  });

  const TELAS: [string, string, 'ADMIN' | 'TECNICO' | 'OPERADOR'][] = [
    ['visao-geral', '/app', 'TECNICO'],
    ['linha-do-tempo', '/app/eventos', 'TECNICO'],
    ['incidentes', '/app/incidentes', 'TECNICO'],
    ['indicadores', '/app/indicadores', 'TECNICO'],
    ['relatorios', '/app/relatorios', 'TECNICO'],
    ['auditoria', '/app/auditoria', 'ADMIN'],
  ];

  test('acessibilidade: sem violação grave ou crítica (axe, WCAG 2.2 AA)', async ({ page }) => {
    await page.goto('/app/entrar');
    const verificar = async (nome: string) => {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(graves.map((v) => `${nome}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
    };
    await verificar('entrar');
    await entrar(page, 'ADMIN');
    for (const [nome, url] of TELAS) {
      await page.goto(url);
      await expect(page.locator('main h1')).toBeVisible();
      await page.waitForTimeout(400);
      await verificar(nome);
    }
    await page.goto('/app/eventos');
    await page.getByRole('link', { name: /Abrir evento/ }).first().click();
    await expect(page.getByRole('region', { name: 'Onde' })).toBeVisible();
    await verificar('evento');
  });

  for (const largura of [1440, 390]) {
    test(`capturas de tela em ${largura} px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
      const capturar = async (nome: string) => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);
        await page.screenshot({ path: path.join(CAPTURAS, `${nome}-${largura}.png`), fullPage: true });
      };
      await page.goto('/app/entrar');
      await expect(page.getByRole('heading', { name: 'Entrar no portal' })).toBeVisible();
      await capturar('entrar');

      let papel: string | null = null;
      for (const [nome, url, p] of TELAS) {
        if (p !== papel) {
          await page.context().clearCookies();
          await entrar(page, p);
          papel = p;
        }
        await page.goto(url);
        await expect(page.locator('main h1')).toBeVisible();
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 10_000 });
        await capturar(nome);
      }
      await page.context().clearCookies();
      await entrar(page, 'TECNICO');
      await page.goto('/app/incidentes');
      await page.getByRole('link', { name: 'Entradas repetidas no entorno da máquina' }).click();
      await expect(page.getByRole('region', { name: 'Histórico' })).toBeVisible();
      await capturar('incidente');
      await page.goto('/app/eventos?tipo=ZONE_INTRUSION');
      await page.getByRole('link', { name: /Abrir evento/ }).first().click();
      await expect(page.getByRole('region', { name: 'Onde' }).locator('svg')).toBeVisible();
      await capturar('evento');
    });
  }
});
