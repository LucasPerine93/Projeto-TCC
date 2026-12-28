import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import '@sst/api/ambiente';
import { EMAIL_PROJETO } from '../src/site/contato.ts';
import { PORTAS } from './banco-e2e.ts';

// Fase E: formulário do site, em /contato e no fim da página inicial, e painel "Interessados" do portal.
const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/faseE');
const SITE = path.resolve(CAPTURAS, '../site-novo');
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

const secao = (page: Page) => page.getByRole('main');
const campos = (page: Page) => ({
  nome: secao(page).getByLabel('Seu nome', { exact: true }),
  email: secao(page).getByLabel('Seu e-mail', { exact: true }),
  mensagem: secao(page).getByLabel('Mensagem', { exact: true }),
  autorizacao: secao(page).getByRole('checkbox', { name: /Autorizo o uso destes dados/ }),
  enviar: secao(page).getByRole('button', { name: 'Enviar' }),
});

async function preencher(page: Page, e = EXEMPLOS[0]!) {
  const c = campos(page);
  await c.nome.fill(e.nome);
  await c.email.fill(e.email);
  await c.mensagem.fill(e.mensagem);
  await c.autorizacao.check();
}

test.describe.serial('interesse', () => {
  for (const largura of [1440, 390]) {
    test(`formulário em ${largura} px: começos, erros por campo, falhas sem perder o texto e envio com sucesso`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
      await page.goto('/contato');
      const c = campos(page);
      await expect(c.autorizacao).not.toBeChecked();
      await expect(secao(page).getByLabel(/[Ee]mpresa/)).toHaveCount(0);
      // O e-mail aparece no convite e no aviso. O aviso diz tudo o que vale sobre os dados.
      await expect(secao(page).getByText(EMAIL_PROJETO).first()).toBeVisible();
      await secao(page).getByText('Como usamos seus dados').click();
      const aviso = secao(page).locator('details p');
      for (const parte of ['só para responder', 'Apenas Lucas e Victor veem', 'no banco do servidor que hospeda este site', 'Não vendemos, não compartilhamos e não usamos para propaganda', 'por até 12 meses e depois apagamos', `Para apagar antes, escreva para ${EMAIL_PROJETO}`, 'IP é usado por até 1 hora', 'não fica guardado com a mensagem']) await expect(aviso).toContainText(parte);

      // Vazio: um erro por campo, ligado ao campo, e o foco vai para o primeiro.
      await c.enviar.click();
      for (const erro of ['Escreva uma mensagem.', 'Informe seu nome.', 'Informe um e-mail válido, como nome@exemplo.com.', 'Marque a autorização para enviar.']) await expect(secao(page).getByText(erro)).toBeVisible();
      await expect(c.mensagem).toBeFocused();
      await expect(c.mensagem).toHaveAttribute('aria-invalid', 'true');
      await expect(c.mensagem).toHaveAccessibleDescription('Escreva uma mensagem.');
      await expect(c.autorizacao).toHaveAccessibleDescription('Marque a autorização para enviar.');
      await axe(page, 'formulario-com-erros');

      // Os três começos se trocam entre si, mas nunca apagam o que a pessoa escreveu.
      const comeco = (nome: string) => secao(page).getByRole('button', { name: nome });
      await comeco('Ver funcionando').click();
      await expect(c.mensagem).toHaveValue('Quero ver o Confere funcionando. Posso em: ');
      await expect(secao(page).getByText('Escreva uma mensagem.')).toHaveCount(0);
      await comeco('Tirar uma dúvida').click();
      await expect(c.mensagem).toHaveValue('Tenho uma dúvida sobre ');
      await expect(c.mensagem).toBeFocused();
      await page.keyboard.type('a câmera');
      await comeco('Dar uma opinião').click();
      await expect(c.mensagem).toHaveValue('Tenho uma dúvida sobre a câmera');

      await c.mensagem.fill('a'.repeat(2010));
      await expect(secao(page).getByText('A mensagem passou de 2.000 caracteres (10 a mais).')).toBeVisible();

      const pessoa = largura === 1440 ? EXEMPLOS[0]! : EXEMPLOS[1]!;
      await preencher(page, pessoa);
      await expect(secao(page).getByText('Informe seu nome.')).toHaveCount(0);

      // API fora do ar: mensagem clara e nada some.
      const rota = '**/api/v1/interesse';
      await page.route(rota, (r) => r.abort());
      await c.enviar.click();
      await expect(secao(page).getByRole('alert')).toHaveText('Não foi possível enviar agora. Seu texto continua aqui; tente de novo em instantes.');
      await expect(c.nome).toHaveValue(pessoa.nome);
      await expect(c.mensagem).toHaveValue(pessoa.mensagem);
      await expect(c.autorizacao).toBeChecked();
      await axe(page, 'formulario-falha');

      // Limite de envios.
      await page.unroute(rota);
      await page.route(rota, (r) => r.fulfill({ status: 429, json: { error: 'RATE_LIMITED' } }));
      await c.enviar.click();
      await expect(secao(page).getByRole('alert')).toHaveText('Muitos envios a partir desta rede. Tente de novo mais tarde. Seu texto continua aqui.');
      await expect(c.email).toHaveValue(pessoa.email);

      // Recusa do servidor: marca o campo apontado.
      await page.unroute(rota);
      await page.route(rota, (r) => r.fulfill({ status: 400, json: { error: 'SCHEMA_INVALID', detail: [{ path: 'email', message: 'x' }] } }));
      await c.enviar.click();
      await expect(secao(page).getByRole('alert')).toHaveText('Alguns campos não passaram na conferência. Revise os campos marcados.');
      await expect(c.email).toHaveAttribute('aria-invalid', 'true');
      await expect(c.email).toBeFocused();

      // Envio de verdade, sem "empresa" e com o campo-armadilha vazio.
      await page.unroute(rota);
      await c.email.fill(pessoa.email);
      const pedido = page.waitForRequest(rota);
      await c.enviar.click();
      expect((await pedido).postDataJSON()).toEqual({ nome: pessoa.nome, email: pessoa.email, mensagem: pessoa.mensagem, autorizacao: true });
      const ok = secao(page).getByRole('status').filter({ hasText: 'Recebido' });
      await expect(ok).toContainText('Obrigado pelo interesse. A dupla vai ler sua mensagem e responder pelo e-mail informado.');
      await expect(ok).toBeFocused();
      await axe(page, 'formulario-enviado');
      await secao(page).getByRole('button', { name: 'Enviar outra mensagem' }).click();
      await expect(c.nome).toHaveValue('');
      await expect(c.autorizacao).not.toBeChecked();
    });
  }

  test('o formulário do fim da página inicial é o mesmo e também envia', async ({ page }) => {
    await page.goto('/?estatico=1');
    await campos(page).enviar.click();
    await expect(campos(page).mensagem).toBeFocused();
    await page.route('**/api/v1/interesse', (r) => r.fulfill({ status: 201, json: { ok: true } }));
    await preencher(page, EXEMPLOS[2]);
    await campos(page).enviar.click();
    await expect(secao(page).getByRole('status').filter({ hasText: 'Recebido' })).toBeFocused();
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
    // Os contatos são reais: aqui não há selo de dados simulados (nas outras telas ele continua).
    await expect(page.getByText('dados simulados', { exact: true })).toHaveCount(0);
    const linha = page.getByRole('row').filter({ hasText: 'Carla Mendes' });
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
    await expect(page.getByRole('row').filter({ hasText: 'Carla Mendes' })).toHaveCount(0);
    // O outro contato, enviado do celular, sai do mesmo jeito. Sem nenhum, a tela diz isso.
    await page.getByRole('link', { name: 'Rafael Lima' }).click();
    await page.getByRole('button', { name: 'Apagar' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar de vez' }).click();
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
      await page.goto('/contato');
      await pronto();
      await page.screenshot({ fullPage: true, path: path.join(SITE, `formulario-${largura}.png`) });
      await campos(page).enviar.click();
      await pronto();
      await page.screenshot({ fullPage: true, path: path.join(SITE, `formulario-erros-${largura}.png`) });
      await preencher(page, EXEMPLOS[1]);
      await page.route('**/api/v1/interesse', (r) => r.abort());
      await campos(page).enviar.click();
      await expect(secao(page).getByRole('alert')).toBeVisible();
      await pronto();
      await page.screenshot({ fullPage: true, path: path.join(SITE, `formulario-falha-${largura}.png`) });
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
