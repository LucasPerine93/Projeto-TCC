import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import '@sst/api/ambiente';
import { PORTAS } from './banco-e2e.ts';

// Fase E: formulário de interesse do site e painel "Interessados" do portal.
const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/faseE');
const ORIGEM = `http://localhost:${PORTAS.web}`;
const credencial = (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') => ({ email: process.env[`SEED_${papel}_EMAIL`]!, senha: process.env[`SEED_${papel}_PASSWORD`]! });

// Contatos fictícios, só para os testes e as capturas.
const EXEMPLOS = [
  { nome: 'Carla Mendes', email: 'carla.mendes@exemplo.com', empresa: 'Escola técnica (exemplo)', mensagem: 'Dou aula de segurança do trabalho e queria mostrar o projeto para a turma. Vocês fariam uma demonstração no laboratório?' },
  { nome: 'Rafael Lima', email: 'rafael@exemplo.com', empresa: 'Metalúrgica (exemplo)', mensagem: 'Sou técnico de segurança do trabalho. Fiquei curioso sobre a calibração do piso e sobre como o sistema lida com oclusão perto das máquinas.' },
  { nome: 'Beatriz Souza', email: 'bia.souza@exemplo.com', mensagem: 'Pesquiso visão computacional no mestrado. Gostaria de ler mais sobre a homografia e os ensaios planejados.' },
];

async function entrar(page: Page, papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') {
  const { email, senha } = credencial(papel);
  await page.goto('/app/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Painel' })).toBeVisible();
}

let semeado = false;
async function semear(request: APIRequestContext) {
  if (semeado) return;
  semeado = true;
  for (const e of EXEMPLOS) {
    const r = await request.post('/api/v1/interesse', { headers: { Origin: ORIGEM }, data: { ...e, autorizacao: true } });
    expect(r.status()).toBe(201);
  }
}

async function axe(page: Page, nome: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(graves.map((v) => `${nome}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}

const secao = (page: Page) => page.locator('#interesse');
const campos = (page: Page) => ({
  nome: secao(page).getByLabel('Nome', { exact: true }),
  email: secao(page).getByLabel('E-mail', { exact: true }),
  empresa: secao(page).getByLabel(/Empresa ou instituição/),
  mensagem: secao(page).getByLabel('Mensagem', { exact: true }),
  autorizacao: secao(page).getByRole('checkbox', { name: /Autorizo o uso destes dados/ }),
  enviar: secao(page).getByRole('button', { name: 'Enviar' }),
});

async function preencher(page: Page, e = EXEMPLOS[0]!) {
  const c = campos(page);
  await c.nome.fill(e.nome);
  await c.email.fill(e.email);
  await c.empresa.fill(e.empresa ?? '');
  await c.mensagem.fill(e.mensagem);
  await c.autorizacao.check();
}

test.describe.serial('interesse', () => {
  test('formulário: erros por campo, falhas sem perder o texto e envio com sucesso', async ({ page }) => {
    await page.goto('/?estatico=1');
    await secao(page).scrollIntoViewIfNeeded();
    const c = campos(page);
    await expect(c.autorizacao).not.toBeChecked();
    await expect(secao(page).getByText('[PREENCHER: e-mail do projeto]')).toBeVisible();

    // Vazio: um erro por campo obrigatório, ligado ao campo, e o foco vai para o primeiro.
    await c.enviar.click();
    await expect(secao(page).getByText('Informe seu nome.')).toBeVisible();
    await expect(secao(page).getByText('Informe um e-mail válido, como nome@exemplo.com.')).toBeVisible();
    await expect(secao(page).getByText('Escreva uma mensagem.')).toBeVisible();
    await expect(secao(page).getByText('Marque a autorização para enviar.')).toBeVisible();
    await expect(c.nome).toBeFocused();
    await expect(c.nome).toHaveAttribute('aria-invalid', 'true');
    await expect(c.nome).toHaveAccessibleDescription('Informe seu nome.');
    await axe(page, 'formulario-com-erros');

    // Mensagem longa demais: contador e erro próprios.
    await c.mensagem.fill('a'.repeat(2010));
    await expect(secao(page).getByText('10 a mais')).toBeVisible();
    await expect(secao(page).getByText('A mensagem passou de 2.000 caracteres.')).toBeVisible();

    await preencher(page);
    await expect(secao(page).getByText('Informe seu nome.')).toHaveCount(0);

    // API fora do ar: mensagem clara e nada some.
    await page.route('**/api/v1/interesse', (r) => r.abort());
    await c.enviar.click();
    await expect(secao(page).getByRole('alert')).toHaveText('Não foi possível enviar agora. Seu texto continua aqui; tente de novo em instantes.');
    await expect(c.nome).toHaveValue(EXEMPLOS[0]!.nome);
    await expect(c.mensagem).toHaveValue(EXEMPLOS[0]!.mensagem);
    await expect(c.autorizacao).toBeChecked();

    // Limite de envios.
    await page.unroute('**/api/v1/interesse');
    await page.route('**/api/v1/interesse', (r) => r.fulfill({ status: 429, json: { error: 'RATE_LIMITED' } }));
    await c.enviar.click();
    await expect(secao(page).getByRole('alert')).toHaveText('Muitos envios a partir desta rede. Tente de novo mais tarde. Seu texto continua aqui.');
    await expect(c.email).toHaveValue(EXEMPLOS[0]!.email);

    // Recusa do servidor: marca o campo apontado.
    await page.unroute('**/api/v1/interesse');
    await page.route('**/api/v1/interesse', (r) => r.fulfill({ status: 400, json: { error: 'SCHEMA_INVALID', detail: [{ path: 'email', message: 'x' }] } }));
    await c.enviar.click();
    await expect(secao(page).getByRole('alert')).toHaveText('Alguns campos não passaram na conferência. Revise os campos marcados.');
    await expect(c.email).toHaveAttribute('aria-invalid', 'true');
    await expect(c.email).toBeFocused();

    // Envio de verdade.
    await page.unroute('**/api/v1/interesse');
    await c.email.fill(EXEMPLOS[0]!.email);
    await c.enviar.click();
    const ok = secao(page).getByRole('status').filter({ hasText: 'Recebido.' });
    await expect(ok).toHaveText(/Recebido\. Obrigado pelo interesse: a dupla vai ler sua mensagem e responder pelo e-mail informado\./);
    await expect(ok).toBeFocused();
    await axe(page, 'formulario-enviado');
    await secao(page).getByRole('button', { name: 'Enviar outra mensagem' }).click();
    await expect(c.nome).toHaveValue('');
    await expect(c.autorizacao).not.toBeChecked();
  });

  test('técnico e operador não veem o painel; a tela diz sem permissão', async ({ page }) => {
    for (const papel of ['TECNICO', 'OPERADOR'] as const) {
      await entrar(page, papel);
      await page.goto('/app/ajustes');
      await expect(page.getByRole('link', { name: 'Placa e câmera' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Interessados' })).toHaveCount(0);
      await page.goto('/app/ajustes/interessados');
      await expect(page.getByText('Sem permissão')).toBeVisible();
      await page.context().clearCookies();
    }
  });

  test('admin abre o contato enviado, marca como respondido, volta para novo e apaga', async ({ page }) => {
    await entrar(page, 'ADMIN');
    await page.getByRole('navigation').first().getByRole('link', { name: 'Ajustes' }).click();
    await page.getByRole('link', { name: 'Interessados' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Interessados' })).toBeVisible();
    await expect(page.getByText('Contatos enviados pelo site. Só o papel admin vê esta tela.')).toBeVisible();
    // Os contatos são reais: aqui não há selo de dados simulados (nas outras telas ele continua).
    await expect(page.getByText('dados simulados', { exact: true })).toHaveCount(0);
    const linha = page.getByRole('row').filter({ hasText: 'Carla Mendes' });
    await expect(linha).toContainText('Escola técnica (exemplo)');
    await expect(linha).toContainText('Novo');
    await axe(page, 'painel-lista');

    await linha.getByRole('link', { name: 'Carla Mendes' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Carla Mendes' })).toBeVisible();
    await expect(page.getByText(EXEMPLOS[0]!.mensagem)).toBeVisible();
    await expect(page.getByRole('link', { name: 'carla.mendes@exemplo.com' })).toHaveAttribute('href', 'mailto:carla.mendes@exemplo.com');
    await expect(page.getByText('dados simulados', { exact: true })).toHaveCount(0);
    await axe(page, 'painel-detalhe');

    await page.getByRole('button', { name: 'Marcar como respondido' }).click();
    await expect(page.getByRole('button', { name: 'Voltar para novo' })).toBeVisible();
    await expect(page.getByText('Respondido em')).toBeVisible();
    await page.getByRole('button', { name: 'Voltar para novo' }).click();
    await expect(page.getByRole('button', { name: 'Marcar como respondido' })).toBeVisible();
    await expect(page.getByText('Respondido em')).toHaveCount(0);

    await page.getByRole('button', { name: 'Apagar' }).click();
    const dialogo = page.getByRole('alertdialog');
    await expect(dialogo).toContainText('Apagar o contato de Carla Mendes de vez?');
    await expect(dialogo).toContainText('Esta ação não pode ser desfeita.');
    await axe(page, 'painel-apagar');
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Carla Mendes' })).toBeVisible();
    await page.getByRole('button', { name: 'Apagar' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar de vez' }).click();
    await expect(page).toHaveURL(/\/app\/ajustes\/interessados$/);
    await expect(page.getByText('Nenhum contato recebido ainda.')).toBeVisible();

    // A auditoria registra as quatro ações, sem nome nem mensagem. Fora de Interessados, o selo volta.
    await page.goto('/app/ajustes/auditoria');
    await expect(page.getByText('dados simulados', { exact: true }).first()).toBeVisible();
    const tabela = page.getByRole('table', { name: 'Registros de auditoria' });
    for (const acao of ['Apagou um contato de interessado', 'Alterou a situação de um contato', 'Abriu um contato de interessado', 'Abriu a lista de interessados']) {
      await expect(tabela.getByText(acao).first()).toBeVisible();
    }
    await expect(tabela.getByText('Carla Mendes')).toHaveCount(0);
  });

  for (const largura of [1440, 390]) {
    test(`capturas de tela em ${largura} px`, async ({ page, request }) => {
      await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
      const pronto = async () => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
      };
      await page.goto('/?estatico=1');
      await secao(page).scrollIntoViewIfNeeded();
      await pronto();
      await secao(page).screenshot({ path: path.join(CAPTURAS, `formulario-${largura}.png`) });
      await campos(page).enviar.click();
      await pronto();
      await secao(page).screenshot({ path: path.join(CAPTURAS, `formulario-erros-${largura}.png`) });
      await preencher(page, EXEMPLOS[1]);
      await page.route('**/api/v1/interesse', (r) => r.abort());
      await campos(page).enviar.click();
      await expect(secao(page).getByRole('alert')).toBeVisible();
      await pronto();
      await secao(page).screenshot({ path: path.join(CAPTURAS, `formulario-falha-${largura}.png`) });
      await page.unroute('**/api/v1/interesse');

      await semear(request);
      await entrar(page, 'ADMIN');
      await page.goto('/app/ajustes/interessados');
      await expect(page.getByRole('row').filter({ hasText: 'Beatriz Souza' }).first()).toBeVisible();
      await pronto();
      await page.screenshot({ path: path.join(CAPTURAS, `painel-lista-${largura}.png`), fullPage: true });
      await page.getByRole('row').filter({ hasText: 'Rafael Lima' }).first().getByRole('link').click();
      await expect(page.getByRole('heading', { level: 1, name: 'Rafael Lima' })).toBeVisible();
      await pronto();
      await page.screenshot({ path: path.join(CAPTURAS, `painel-detalhe-${largura}.png`), fullPage: true });
      await page.getByRole('button', { name: 'Apagar' }).click();
      await expect(page.getByRole('alertdialog')).toBeVisible();
      await pronto();
      await page.screenshot({ path: path.join(CAPTURAS, `painel-apagar-${largura}.png`) });
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
    });
  }
});
