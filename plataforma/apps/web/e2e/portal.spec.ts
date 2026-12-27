import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import '@sst/api/ambiente';
import type { Painel } from '@sst/contracts';

const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/fase-f');
const credencial = (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') => ({ email: process.env[`SEED_${papel}_EMAIL`]!, senha: process.env[`SEED_${papel}_PASSWORD`]! });

async function entrar(page: Page, papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') {
  const { email, senha } = credencial(papel);
  await page.goto('/app/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Painel' })).toBeVisible();
}

async function escolher(page: Page, campo: string, opcao: string | RegExp) {
  await page.locator(`#${campo}`).click();
  await page.getByRole('option', { name: opcao }).click();
}

test.describe.serial('portal', () => {
  test('técnico trata um evento de ponta a ponta', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await page.goto('/app/ocorrencias?incidente=sem&tipo=PPE_MISSING');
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

    await expect(page).toHaveURL(/\/app\/tratativas\/[0-9a-f-]{36}$/);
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
    await expect(nav.getByRole('link', { name: 'Ocorrências' })).toBeVisible();
    for (const proibido of ['Tratativas', 'Relatórios']) await expect(nav.getByRole('link', { name: proibido })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Exportar' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Tratativas' })).toHaveCount(0);
    await nav.getByRole('link', { name: 'Ajustes' }).click();
    await expect(page.getByRole('link', { name: 'Placa e câmera' })).toBeVisible();
    for (const proibido of ['Zonas', 'Auditoria', 'Interessados']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);

    await page.goto('/app/ocorrencias');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('link', { name: /Abrir evento/ }).first().click();
    await expect(page.getByText('Evidências são restritas a técnicos de segurança do trabalho e à administração.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver evidência' })).toHaveCount(0);

    // A interface esconde, mas quem recusa é o servidor.
    const id = page.url().split('/').at(-1)!;
    expect((await page.request.get(`/api/v1/portal/eventos/${id}/evidencia`)).status()).toBe(403);
    await page.goto('/app/tratativas');
    await expect(page.getByText('Seu papel não tem acesso a esta informação.')).toBeVisible();
  });

  test('administração lê a auditoria, inclusive o acesso negado', async ({ page }) => {
    await entrar(page, 'ADMIN');
    await page.goto('/app/ajustes/auditoria');
    const tabela = page.getByRole('table', { name: 'Registros de auditoria' });
    await expect(tabela.getByText('Consultou evidência').first()).toBeVisible();
    await expect(tabela.getByText('Tentou consultar evidência sem permissão').first()).toBeVisible();
    await expect(tabela.getByText('Abriu incidente').first()).toBeVisible();
  });

  test('a placa simulada aparece recebendo, com o selo de dados simulados', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await expect(page.locator('header').getByText(/recebendo, \d\d:\d\d$/)).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('header').getByText('dados simulados')).toBeVisible();
    await page.goto('/app/ajustes/placa');
    await expect(page.getByText('Registros esperando a rede')).toBeVisible();
  });

  test('Painel: os números são os da API, os filtros ficam no endereço e os gráficos abrem em tabela', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const [resposta] = await Promise.all([page.waitForResponse((r) => r.url().includes('/portal/painel?') && r.url().includes('periodo=7d')), page.getByRole('combobox', { name: 'Período', exact: true }).selectOption('7d')]);
    const p = (await resposta.json()) as Painel;
    await expect(page).toHaveURL(/periodo=7d/);
    await expect(page.getByLabel('Comparar com')).toBeDisabled();
    const numeros = page.getByLabel('Números do período');
    const numero = (nome: string) => numeros.locator('div').filter({ has: page.locator('dt', { hasText: nome }) }).locator('dd').first();
    await expect(numero('Ocorrências')).toHaveText(p.ocorrencias.valor!.toLocaleString('pt-BR'));
    await expect(numero('Casos para revisar')).toHaveText(String(p.casos.paraRevisar));
    await expect(page.getByRole('region', { name: 'Casos para revisar' }).getByRole('row')).toHaveCount(p.casos.itens.length + 1);
    // Fora de "hoje" as posições já não existem: o mapa usa a posição das ocorrências e o título diz isso.
    await expect(page.getByRole('region', { name: 'Ocorrências no piso' })).toBeVisible();

    const hora = page.getByRole('region', { name: 'Minutos em risco por hora' });
    await expect(hora.getByRole('img', { name: /Tempo em risco por hora/ })).toBeVisible();
    await hora.getByRole('button', { name: /Ver em tabela/ }).click();
    await expect(hora.getByRole('columnheader', { name: 'Turno' })).toBeVisible();

    await page.getByRole('combobox', { name: 'Zona', exact: true }).selectOption('Z03');
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Zona', exact: true })).toHaveValue('Z03');
    await expect(page.getByRole('region', { name: 'Por zona' }).getByRole('row')).toHaveCount(2);
    await page.goto('/app?periodo=ano');
    await expect(page.getByRole('combobox', { name: 'Período', exact: true })).toHaveValue('hoje');
  });

  test('tema e blocos do Painel ficam gravados na conta', async ({ page, browser }) => {
    await entrar(page, 'TECNICO');
    const tema = (p: Page) => p.evaluate(() => document.documentElement.dataset.tema);
    expect(await tema(page)).toBe('claro');
    const gravou = page.waitForResponse((r) => r.url().endsWith('/portal/preferencias') && r.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Tema escuro' }).click();
    await gravou;
    expect(await tema(page)).toBe('escuro');

    await page.getByRole('link', { name: 'Editar painel' }).click();
    // Os dois cliques saem sem espera: a segunda gravação tem de valer.
    await page.getByRole('checkbox', { name: 'Por zona' }).uncheck();
    await page.getByRole('button', { name: 'Subir Tratativas' }).click();
    await expect.poll(async () => (await (await page.request.get('/api/v1/portal/preferencias')).json()).blocos).toEqual(['casos', 'mapa', 'tratativas', 'hora']);

    // Outro navegador, mesma conta: a escolha acompanha a pessoa. O selo e os números continuam lá.
    const outro = await (await browser.newContext()).newPage();
    await entrar(outro, 'TECNICO');
    await expect.poll(() => tema(outro)).toBe('escuro');
    await expect(outro.getByRole('region', { name: 'Tratativas' })).toBeVisible();
    await expect(outro.getByRole('region', { name: 'Por zona' })).toHaveCount(0);
    await expect(outro.getByLabel('Números do período')).toBeVisible();
    await expect(outro.locator('header').getByText('dados simulados')).toBeVisible();
    // O site não tem tema claro nem escuro do portal.
    await outro.goto('/?estatico=1');
    expect(await tema(outro)).toBeUndefined();
    await outro.context().close();
    expect((await page.request.put('/api/v1/portal/preferencias', { data: { tema: 'claro', blocos: ['casos', 'mapa', 'hora', 'zonas', 'tratativas'] }, headers: { origin: new URL(page.url()).origin } })).ok()).toBe(true);
  });

  test('endereços do portal antigo levam às telas novas, com os filtros', async ({ page }) => {
    await entrar(page, 'ADMIN');
    for (const [antigo, novo] of [
      ['/app/eventos?tipo=PPE_MISSING', '/app/ocorrencias?tipo=PPE_MISSING'], ['/app/incidentes', '/app/tratativas'], ['/app/indicadores', '/app/analise'],
      ['/app/zonas', '/app/ajustes/zonas'], ['/app/auditoria', '/app/ajustes/auditoria'], ['/app/interessados', '/app/ajustes/interessados'], ['/app/gemeo/calor', '/app/piso/calor'],
    ] as const) {
      await page.goto(antigo);
      await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(novo);
    }
  });

  const TELAS: [string, string, 'ADMIN' | 'TECNICO' | 'OPERADOR'][] = [
    ['painel', '/app', 'TECNICO'],
    ['ocorrencias', '/app/ocorrencias', 'TECNICO'],
    ['tratativas', '/app/tratativas', 'TECNICO'],
    ['analise', '/app/analise', 'TECNICO'],
    ['relatorios', '/app/relatorios', 'TECNICO'],
    ['ajustes', '/app/ajustes', 'ADMIN'],
    ['placa', '/app/ajustes/placa', 'ADMIN'],
    ['auditoria', '/app/ajustes/auditoria', 'ADMIN'],
  ];

  for (const tema of ['claro', 'escuro'] as const) {
    test(`acessibilidade no tema ${tema}: sem violação grave ou crítica (axe, WCAG 2.2 AA)`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('tema', t), tema);
      const verificar = async (nome: string) => {
        expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe(tema);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(graves.map((v) => `${nome}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes[0]?.target}`)).toEqual([]);
      };
      await page.goto('/app/entrar');
      await verificar('entrar');
      // A preferência é da conta; aqui a resposta é trocada para não disputar com os outros testes.
      await page.route('**/portal/preferencias', async (rota) => {
        const r = await rota.fetch();
        await rota.fulfill({ json: { ...(await r.json()), tema } });
      });
      await entrar(page, 'ADMIN');
      for (const [nome, url] of TELAS) {
        await page.goto(url);
        await expect(page.locator('main h1')).toBeVisible();
        await page.waitForTimeout(400);
        await verificar(nome);
      }
      await page.goto('/app/ocorrencias');
      await page.getByRole('link', { name: /Abrir evento/ }).first().click();
      await expect(page.getByRole('region', { name: 'Onde' })).toBeVisible();
      await verificar('ocorrencia');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/app');
      await page.getByRole('button', { name: 'Filtros' }).click();
      await verificar('painel no celular');
      await page.getByRole('button', { name: 'Mais' }).click();
      await expect(page.getByRole('dialog', { name: 'Mais' })).toBeVisible();
      await page.waitForTimeout(600);
      await verificar('menu Mais');
    });
  }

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
      await page.goto('/app/tratativas');
      await page.getByRole('link', { name: 'Entradas repetidas no entorno da máquina' }).click();
      await expect(page.getByRole('region', { name: 'Histórico' })).toBeVisible();
      await capturar('tratativa');
      await page.goto('/app/ocorrencias?tipo=ZONE_INTRUSION');
      await page.getByRole('link', { name: /Abrir evento/ }).first().click();
      await expect(page.getByRole('region', { name: 'Onde' }).locator('svg')).toBeVisible();
      await capturar('ocorrencia');
    });
  }
});
