import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import '@sst/api/ambiente';
import type { Analise, CasoDetalhe, CasoResumo, ListaCasos, Painel } from '@sst/contracts';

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

test.describe.serial('portal', () => {
  test('técnico trata um registro de ponta a ponta', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await page.goto('/app/ocorrencias/registros?incidente=sem&tipo=PPE_MISSING');
    const marcaveis = page.getByRole('checkbox', { name: /Selecionar registro/ });
    await marcaveis.nth(0).check();
    await marcaveis.nth(1).check();
    await expect(page.getByText('2 registros selecionados')).toBeVisible();
    await page.getByRole('region', { name: 'Registros selecionados' }).getByRole('button', { name: 'Abrir tratativa' }).click();

    const painel = page.getByRole('dialog', { name: 'Abrir tratativa' });
    await expect(painel.getByLabel('Título')).toHaveValue(/EPI faltando/);
    await painel.getByLabel('Título').fill('Sem capacete na bancada, teste de ponta a ponta');
    await painel.getByLabel('Responsável').selectOption({ label: 'Técnico de segurança do trabalho (demo)' });
    await painel.getByRole('button', { name: 'Abrir tratativa' }).click();

    await expect(page).toHaveURL(/\/app\/tratativas\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: /teste de ponta a ponta/ })).toBeVisible();
    const situacaoDela = page.getByRole('region', { name: 'Situação' });
    await expect(situacaoDela.getByLabel('Situação')).toHaveValue('IN_PROGRESS');

    await page.getByLabel('Nova ação').fill('Orientar a equipe sobre o capacete na bancada de montagem.');
    await page.getByLabel('Quem faz').selectOption({ label: 'Técnico de segurança do trabalho (demo)' });
    await page.getByRole('button', { name: 'Registrar ação' }).click();
    await expect(page.getByText('Orientar a equipe sobre o capacete na bancada de montagem.')).toBeVisible();

    // Com ação pendente, "Encerrada" fica indisponível e a interface diz por quê.
    await expect(page.getByText('Para encerrar, conclua ou cancele a ação pendente.')).toBeVisible();
    await page.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByText(/Concluída em/)).toBeVisible();
    await situacaoDela.getByLabel('Situação').selectOption({ label: 'Encerrada' });
    await expect(page.getByText(/^Tratativa encerrada\. Para registrar outra ação/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Histórico' }).getByText('Abriu tratativa')).toBeVisible();

    // Evidência: sob demanda, com aviso de auditoria.
    await page.getByRole('region', { name: '2 registros' }).getByRole('link', { name: /Abrir registro/ }).first().click();
    await expect(page.getByRole('region', { name: 'Resolução' }).getByText('Com tratativa')).toBeVisible();
    await page.getByRole('link', { name: 'Dados deste registro' }).click();
    await expect(page.getByRole('link', { name: 'Ver tratativa' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver evidência' }).click();
    await expect(page.getByText(/^[0-9a-f]{64}$/)).toBeVisible();
  });

  test('operador acompanha, mas não vê evidências nem abre tratativas', async ({ page }) => {
    await entrar(page, 'OPERADOR');
    const nav = page.getByRole('navigation', { name: 'Portal' }).first();
    await expect(nav.getByRole('link', { name: 'Ocorrências' })).toBeVisible();
    for (const proibido of ['Tratativas', 'Relatórios']) await expect(nav.getByRole('link', { name: proibido })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Exportar' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Tratativas' })).toHaveCount(0);
    await nav.getByRole('link', { name: 'Ajustes' }).click();
    await expect(page.getByRole('link', { name: 'Placa e câmera' })).toBeVisible();
    for (const proibido of ['Zonas', 'Auditoria', 'Interessados']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);

    await page.goto('/app/ocorrencias/registros?tipo=PPE_MISSING');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('link', { name: /Abrir registro/ }).first().click();
    await page.getByRole('link', { name: 'Dados deste registro' }).click();
    await expect(page.getByText('Só o técnico de segurança do trabalho e a administração veem evidências.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver evidência' })).toHaveCount(0);

    // A interface esconde, mas quem recusa é o servidor.
    const id = page.url().split('/').at(-2)!;
    expect((await page.request.get(`/api/v1/portal/eventos/${id}/evidencia`)).status()).toBe(403);
    await page.goto('/app/tratativas');
    await expect(page.getByText('Só o técnico de segurança do trabalho e a administração veem as tratativas.')).toBeVisible();
  });

  test('administração lê a auditoria, inclusive o acesso negado', async ({ page }) => {
    await entrar(page, 'ADMIN');
    await page.goto('/app/ajustes/auditoria');
    const tabela = page.getByRole('table', { name: 'Registros de auditoria' });
    await expect(tabela.getByText('Consultou evidência').first()).toBeVisible();
    await expect(tabela.getByText('Tentou consultar evidência sem permissão').first()).toBeVisible();
    await expect(tabela.getByText('Abriu tratativa').first()).toBeVisible();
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

  /** Casos antigos o bastante para a placa simulada, que continua mandando registros, não mexer neles. */
  async function casosParados(page: Page) {
    const l = (await (await page.request.get('/api/v1/portal/casos?periodo=7d&situacao=REVISAR&limite=500')).json()) as ListaCasos;
    return l.itens.filter((c) => Date.parse(c.inicio) < Date.now() - 2 * 3_600_000);
  }
  const abrirCaso = async (page: Page, c: CasoResumo) => {
    await page.goto(`/app/ocorrencias/${c.id}?periodo=7d`);
    await expect(page.getByRole('region', { name: 'Resolver' })).toBeVisible();
  };
  const lista = (page: Page) => page.getByRole('region', { name: 'Para revisar' });
  const situacao = async (page: Page, id: string) => ((await (await page.request.get(`/api/v1/portal/casos/${id}`)).json()) as CasoDetalhe).situacao;

  test('caso: trocar de registro, abrir a tratativa, desfazer e conferir na auditoria', async ({ page }) => {
    await entrar(page, 'ADMIN');
    const parados = await casosParados(page);
    const alvo = parados.find((c) => c.registros > 1) ?? parados[0]!;
    await abrirCaso(page, alvo);
    await expect(page.getByText(`registro 1 de ${alvo.registros}`)).toBeVisible();
    await page.getByRole('tab', { name: /Registro 1,/ }).press('ArrowRight');
    await expect(page.getByRole('tab', { name: /Registro 2,/ })).toBeFocused();
    await expect(page.getByText(`registro 2 de ${alvo.registros}`)).toBeVisible();
    await expect(page.getByText('não identificadas; pode ser uma ou várias')).toBeVisible();

    const atual = lista(page).locator('a[aria-current]');
    const [antes, seguinte] = [await atual.innerText(), await lista(page).locator('li:has(a[aria-current]) + li a').innerText()];
    const painel = page.getByRole('region', { name: 'Resolver' });
    // Sem responsável, nada é enviado.
    await painel.getByRole('button', { name: 'Abrir tratativa' }).click();
    expect(await situacao(page, alvo.id)).toBe('REVISAR');
    await painel.getByLabel('Outra ação').check();
    await painel.getByLabel('Qual ação').fill('Trocar a placa de aviso, teste de ponta a ponta');
    await painel.getByLabel('Responsável').selectOption({ label: 'Técnico de segurança do trabalho (demo)' });
    await expect(painel.getByLabel('Prazo')).toHaveValue(/^\d{4}-\d\d-\d\d$/);
    await painel.getByRole('button', { name: 'Abrir tratativa' }).click();

    // Abre o próximo da lista, com o foco no título e o "Desfazer" à mão.
    const barra = page.getByRole('status');
    await expect(barra.getByText(/^Tratativa aberta: /)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(atual).toHaveText(seguinte.replace('\n', ''));
    expect(await situacao(page, alvo.id)).toBe('TRATATIVA');

    await barra.getByRole('button', { name: 'Desfazer' }).click();
    await expect(barra.getByText('Desfeito. O caso voltou para a lista.')).toBeVisible();
    await expect(atual).toHaveText(antes.replace('\n', ''));
    expect(await situacao(page, alvo.id)).toBe('REVISAR');
    await page.goto('/app/ajustes/auditoria');
    const tabela = page.getByRole('table', { name: 'Registros de auditoria' });
    await expect(tabela.getByText('Resolveu caso').first()).toBeVisible();
    await expect(tabela.getByText('Desfez a resolução de um caso').first()).toBeVisible();
  });

  test('caso: duas pessoas ao mesmo tempo, a segunda é avisada e nada sai em dobro', async ({ page, browser }) => {
    await entrar(page, 'TECNICO');
    const [alvo] = await casosParados(page);
    const outra = await (await browser.newContext()).newPage();
    // Sem o canal em tempo real, a segunda tela continua mostrando o caso como aberto: é o pior caso.
    await outra.route('**/portal/tempo-real', (r) => r.abort());
    await entrar(outra, 'ADMIN');
    await abrirCaso(page, alvo!);
    await abrirCaso(outra, alvo!);
    await page.getByRole('button', { name: 'Só registrar' }).click();
    await expect(page.getByRole('status').getByText(/^Caso só registrado: /)).toBeVisible();

    await outra.getByRole('button', { name: 'Detecção errada' }).click();
    await expect(outra.getByText('Marcar não muda o tempo em risco.', { exact: false })).toBeVisible();
    await outra.getByLabel('Motivo').selectOption('REFLECTION');
    await outra.getByRole('button', { name: 'Marcar detecção errada' }).click();
    await expect(outra.getByRole('status').getByText(/^Técnico de segurança do trabalho \(demo\) já resolveu este caso em .+ \(só registrado\)\. Nada foi gravado\.$/)).toBeVisible();
    await expect(outra.getByRole('region', { name: 'Resolução' }).getByText('Só registrado')).toBeVisible();
    const c = (await (await outra.request.get(`/api/v1/portal/casos/${alvo!.id}`)).json()) as CasoDetalhe;
    expect(c.situacao).toBe('REGISTRADO');
    expect(c.registrosLista.every((r) => r.review === null)).toBe(true);
    await outra.context().close();
  });

  test('caso: não desfaz a tratativa em que alguém já mexeu', async ({ page, browser }) => {
    await entrar(page, 'TECNICO');
    const [alvo] = await casosParados(page);
    await abrirCaso(page, alvo!);
    const painel = page.getByRole('region', { name: 'Resolver' });
    await painel.getByLabel('Responsável').selectOption({ label: 'Técnico de segurança do trabalho (demo)' });
    await painel.getByRole('button', { name: 'Abrir tratativa' }).click();
    const barra = page.getByRole('status');
    await expect(barra.getByText(/^Tratativa aberta: /)).toBeVisible();

    const outra = await (await browser.newContext()).newPage();
    await entrar(outra, 'ADMIN');
    await outra.goto((await barra.getByRole('link', { name: 'Ver tratativa' }).getAttribute('href'))!);
    await outra.getByRole('button', { name: 'Concluir' }).click();
    await expect(outra.getByText(/Concluída em/)).toBeVisible();
    await outra.context().close();

    await barra.getByRole('button', { name: 'Desfazer' }).click();
    await expect(barra.getByText('Alguém já trabalhou nesta tratativa. Cancele pela tela da tratativa.')).toBeVisible();
    expect(await situacao(page, alvo!.id)).toBe('TRATATIVA');
    await barra.getByRole('link', { name: 'Ver tratativa' }).click();
    await expect(page.getByText(/Concluída em/)).toBeVisible();
  });

  test('caso sem fim registrado não ganha duração', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const alvo = (await casosParados(page)).find((c) => c.semFim > 0)!;
    await abrirCaso(page, alvo);
    await expect(page.getByText(/, \d\d:\d\d, fim não registrado$/)).toBeVisible();
    const somado = page.getByRole('row', { name: /^Tempo somado/ });
    await expect(somado).toContainText(alvo.semFim === alvo.registros ? 'não dá para somar: fim não registrado' : /sem contar \d+ registros? sem fim/);
  });

  test('operador abre o caso, mas não resolve nem desfaz', async ({ page }) => {
    await entrar(page, 'OPERADOR');
    const [alvo] = await casosParados(page);
    await page.goto(`/app/ocorrencias/${alvo!.id}?periodo=7d`);
    await expect(page.getByText('Só o técnico de segurança do trabalho e a administração resolvem casos.')).toBeVisible();
    for (const nome of ['Abrir tratativa', 'Só registrar', 'Detecção errada', 'Desfazer']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    const headers = { origin: new URL(page.url()).origin };
    expect((await page.request.post(`/api/v1/portal/casos/${alvo!.id}/resolver`, { headers, data: { desfecho: 'REGISTRO', eventIds: [alvo!.id] } })).status()).toBe(403);
    expect((await page.request.post(`/api/v1/portal/resolucoes/${alvo!.id}/desfazer`, { headers })).status()).toBe(403);
  });

  test('Análise: os números são os da API, seguem os filtros e a ação recente não é comparada', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const lida = (q: string) => page.waitForResponse((r) => r.url().includes('/portal/analise?') && r.url().includes(q)).then((r) => r.json() as Promise<Analise>);
    const [a] = await Promise.all([lida('periodo=30d'), page.getByRole('navigation', { name: 'Portal' }).first().getByRole('link', { name: 'Análise' }).click()]);
    const numeros = page.getByLabel('Números do período');
    const numero = (nome: string) => numeros.locator('div').filter({ has: page.locator('dt', { hasText: nome }) }).locator('dd').first();
    await expect(numero('Zona com mais tempo')).toHaveText(a.porZona[0]!.nome);
    await expect(page.getByText('Dados montados para demonstração.')).toHaveCount(0);

    // A ação do histórico fechou há menos de um dia: a tela marca a data e diz que não dá para comparar.
    const acoes = page.getByRole('region', { name: 'O que mudou depois de cada ação' });
    await expect(acoes.getByText(/^Não dá para comparar: .* depois da ação$/).first()).toBeVisible();
    await expect(acoes.getByText('A diferença pode ter outras causas.', { exact: false })).toBeVisible();

    const [o] = await Promise.all([lida('medir=ocorrencias'), page.getByLabel('Medir por').selectOption('ocorrencias')]);
    await expect(page).toHaveURL(/medir=ocorrencias/);
    await expect(numero('Ocorrências')).toHaveText(o.total!.toLocaleString('pt-BR'));
    await expect(numero('Dias acima da meta')).toHaveText('não se aplica');
    const dia = page.getByRole('region', { name: 'Ocorrências por dia útil', exact: true });
    await dia.getByRole('button', { name: /Ver em tabela/ }).click();
    const somado = (await dia.locator('tbody tr td:nth-child(2)').allInnerTexts()).reduce((s, t) => s + (/^\d/.test(t) ? Number(t.replace(/\D/g, '')) : 0), 0);
    expect(somado).toBe(o.total);

    // Em um banco montado, o aviso aparece e não tem como fechar.
    await page.route('**/portal/analise?*', async (rota) => rota.fulfill({ json: { ...(await (await rota.fetch()).json()), montado: true } }));
    await page.reload();
    const aviso = page.getByText('Dados montados para demonstração.');
    await expect(aviso).toBeVisible();
    await expect(aviso.locator('..').getByRole('button')).toHaveCount(0);
  });

  test('Ajustes: meta, prévia do agrupamento, voltar ao padrão, histórico e auditoria', async ({ page }) => {
    await entrar(page, 'ADMIN');
    await page.goto('/app/ajustes');
    const meta = page.getByRole('textbox', { name: 'Tempo em risco por dia' });
    const salvar = page.getByRole('button', { name: 'Salvar' });
    await expect(salvar).toBeDisabled();
    await meta.fill('999');
    await expect(page.getByText('Use um número inteiro de 1 a 480.')).toBeVisible();
    await expect(salvar).toBeDisabled();
    await meta.fill('45');
    const previa = page.waitForResponse((r) => r.url().includes('/ajustes/agrupamento/previa?minutos=6'));
    await page.getByRole('button', { name: 'Aumentar' }).click();
    await previa;
    await expect(page.getByText('Mais tempo junta mais. A lista encurta.', { exact: false })).toBeVisible();
    await salvar.click();
    await expect(page.getByText('Ajustes salvos.')).toBeVisible();
    await page.reload();
    await expect(meta).toHaveValue('45');
    await expect(page.getByText('6 min', { exact: true })).toBeVisible();

    const linha = page.getByRole('row', { name: /Tempo em risco por dia/ });
    await expect(linha).toContainText(/Administração.*, \d\d\/\d\d/);
    await page.getByRole('button', { name: 'Voltar ao padrão' }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Voltar ao padrão para todos?' });
    await expect(pergunta).toContainText('Tempo em risco por dia: de 45 min para sem meta');
    await pergunta.getByRole('button', { name: 'Cancelar' }).click();
    await expect(meta).toHaveValue('45');
    await page.getByRole('button', { name: 'Voltar ao padrão' }).click();
    await pergunta.getByRole('button', { name: 'Confirmar' }).click();
    await expect(meta).toHaveValue('');
    await expect(page.getByText('5 min', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voltar ao padrão' })).toBeDisabled();

    await page.goto('/app/ajustes/auditoria');
    await expect(page.getByRole('table', { name: 'Registros de auditoria' }).getByText('Mudou um ajuste').first()).toBeVisible();
  });

  test('Ajustes: técnico não muda o agrupamento, operador não muda nada', async ({ page }) => {
    await entrar(page, 'TECNICO');
    await page.goto('/app/ajustes');
    await expect(page.getByRole('textbox', { name: 'Tempo em risco por dia' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aumentar' })).toHaveCount(0);
    const headers = { origin: new URL(page.url()).origin };
    expect((await page.request.put('/api/v1/portal/ajustes/agruparMin', { headers, data: { valor: 9 } })).status()).toBe(403);
    await page.context().clearCookies();
    await entrar(page, 'OPERADOR');
    await page.goto('/app/ajustes');
    await expect(page.getByRole('row', { name: /Prazo das tratativas/ })).toContainText('5 dias');
    await expect(page.getByRole('textbox')).toHaveCount(0);
    for (const nome of ['Salvar', 'Voltar ao padrão']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    expect((await page.request.put('/api/v1/portal/ajustes/metaRiscoMin', { headers, data: { valor: 9 } })).status()).toBe(403);
    await page.goto('/app/analise');
    await expect(page.getByLabel('Números do período')).toBeVisible();
    await expect(page.getByRole('region', { name: 'O que mudou depois de cada ação' })).toHaveCount(0);
    await page.goto('/app/ajustes/calculos');
    await expect(page.getByText('Taxa de conformidade (TC)')).toBeVisible();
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
      ['/app/eventos', '/app/ocorrencias/registros'], ['/app/eventos?tipo=PPE_MISSING&zona=Z03', '/app/ocorrencias/registros?tipo=PPE_MISSING&zona=Z03'],
      ['/app/ocorrencias?tipo=PPE_MISSING&periodo=7d', '/app/ocorrencias/registros?tipo=PPE_MISSING&periodo=7d'], ['/app/ocorrencias?periodo=24h', '/app/ocorrencias/registros?periodo=24h'],
      ['/app/ocorrencias/casos', '/app/ocorrencias'], ['/app/ocorrencias/casos?periodo=7d&situacao=REVISAR&zona=Z03', '/app/ocorrencias?periodo=7d&situacao=REVISAR&zona=Z03'],
      ['/app/incidentes', '/app/tratativas'], ['/app/indicadores', '/app/analise'],
      ['/app/zonas', '/app/ajustes/zonas'], ['/app/auditoria', '/app/ajustes/auditoria'], ['/app/interessados', '/app/ajustes/interessados'], ['/app/gemeo/calor', '/app/piso/calor'],
    ] as const) {
      await page.goto(antigo);
      await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(novo);
    }
    // Endereço antigo de um registro: abre o caso dele.
    const [c] = await casosParados(page);
    await page.goto(`/app/eventos/${c!.id}`);
    await expect(page).toHaveURL(new RegExp(`/app/ocorrencias/${c!.id}$`));
    await expect(page.getByRole('region', { name: /, / }).first()).toBeVisible();
  });

  test('Ocorrências abre nos casos de hoje, com os para revisar primeiro, e a lista de registros fica em "Ver por registro"', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const nav = page.getByRole('navigation', { name: 'Portal' }).first();
    const [r] = await Promise.all([page.waitForResponse((x) => x.url().includes('/portal/casos?') && !x.url().includes('situacao=')), nav.getByRole('link', { name: 'Ocorrências' }).click()]);
    expect(new URL(r.url()).searchParams.get('periodo')).toBe('hoje');
    await expect(page.getByRole('heading', { level: 1, name: 'Ocorrências' })).toBeVisible();

    const [r7] = await Promise.all([page.waitForResponse((x) => x.url().includes('/portal/casos?') && x.url().includes('periodo=7d')), page.getByRole('combobox', { name: 'Período', exact: true }).selectOption('7d')]);
    const l = (await r7.json()) as ListaCasos;
    const revisar = l.itens.filter((c) => c.situacao === 'REVISAR').length;
    expect(revisar).toBeGreaterThan(0);
    expect(l.itens.length).toBeGreaterThan(revisar);
    expect(l.itens.slice(0, revisar).every((c) => c.situacao === 'REVISAR')).toBe(true);
    await expect(page.locator('main h2')).toHaveText(['Para revisar', 'Já resolvidos']);
    await expect(page.getByRole('region', { name: 'Para revisar' }).getByRole('row')).toHaveCount(revisar + 1);
    await expect(page.getByRole('region', { name: 'Já resolvidos' }).getByRole('columnheader', { name: 'Situação' })).toBeVisible();

    await page.getByRole('link', { name: 'Ver por registro' }).click();
    await expect(page).toHaveURL(/\/app\/ocorrencias\/registros$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Registros da placa' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Ocorrências' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('link', { name: 'Ver por caso' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Ocorrências' })).toBeVisible();
  });

  test('tratativas abertas em ordem de prazo, vencidas primeiro e sem prazo no fim', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const dia = 86_400_000;
    const T = (id: string, dias: number | null, status = 'IN_PROGRESS') => ({
      id, title: id, status, severity: 'LOW', openedAt: new Date(Date.now() - 20 * dia).toISOString(), closedAt: status === 'CLOSED' ? new Date().toISOString() : null,
      dueAt: dias === null ? null : new Date(Date.now() + dias * dia).toISOString(), atrasado: status !== 'CLOSED' && dias !== null && dias < 0, assignedTo: null, zona: null, eventos: 1, acoes: { total: 0, pendentes: 0 },
    });
    await page.route('**/portal/incidentes', (rota) => rota.fulfill({ json: [T('sem prazo', null), T('em 7 dias', 7), T('encerrada', -9, 'CLOSED'), T('venceu ontem', -1), T('amanhã', 1), T('venceu há 5 dias', -5)] }));
    await page.goto('/app/tratativas');
    const abertas = ['venceu há 5 dias', 'venceu ontem', 'amanhã', 'em 7 dias', 'sem prazo'];
    await expect(page.locator('tbody td.principal')).toHaveText(abertas);
    await page.getByRole('button', { name: 'Todas' }).click();
    await expect(page.locator('tbody td.principal')).toHaveText([...abertas, 'encerrada']);
  });

  test('na lista ao lado do caso, a data e a hora ficam em uma linha só', async ({ page }) => {
    await entrar(page, 'TECNICO');
    const [c] = await casosParados(page);
    for (const largura of [900, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width: largura, height: 900 });
      await abrirCaso(page, c!);
      const instantes = lista(page).getByText(/^\d\d\/\d\d \d\d:\d\d$/);
      await expect(instantes.first()).toBeVisible();
      expect(await instantes.evaluateAll((l) => l.filter((e) => new Set([...e.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size !== 1 || e.getBoundingClientRect().right > e.closest('li')!.getBoundingClientRect().right).length), `${largura} px`).toBe(0);
    }
  });

  const TELAS: [string, string, 'ADMIN' | 'TECNICO' | 'OPERADOR'][] = [
    ['painel', '/app', 'TECNICO'],
    ['ocorrencias', '/app/ocorrencias', 'TECNICO'],
    ['tratativas', '/app/tratativas', 'TECNICO'],
    ['analise', '/app/analise', 'TECNICO'],
    ['relatorios', '/app/relatorios', 'TECNICO'],
    ['ajustes', '/app/ajustes', 'ADMIN'],
    ['calculos', '/app/ajustes/calculos', 'ADMIN'],
    ['placa', '/app/ajustes/placa', 'ADMIN'],
    ['auditoria', '/app/ajustes/auditoria', 'ADMIN'],
    ['registros', '/app/ocorrencias/registros', 'ADMIN'],
    ['interessados', '/app/ajustes/interessados', 'ADMIN'],
  ];

  for (const tema of ['claro', 'escuro'] as const) {
    /** Abre o portal no tema pedido e devolve a verificação do axe: nenhuma violação grave ou crítica (WCAG 2.2 AA). */
    const prepararAxe = async (page: Page) => {
      await page.addInitScript((t) => localStorage.setItem('tema', t), tema);
      // A preferência é da conta; aqui a resposta é trocada para não disputar com os outros testes.
      await page.route('**/portal/preferencias', async (rota) => {
        const r = await rota.fetch();
        await rota.fulfill({ json: { ...(await r.json()), tema } });
      });
      return async (nome: string) => {
        expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe(tema);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(graves.map((v) => `${nome}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes[0]?.target}`)).toEqual([]);
      };
    };

    test(`acessibilidade no tema ${tema}, no computador`, async ({ page }) => {
      const verificar = await prepararAxe(page);
      await page.goto('/app/entrar');
      await verificar('entrar');
      await entrar(page, 'ADMIN');
      for (const [nome, url] of TELAS) {
        await page.goto(url);
        await expect(page.locator('main h1')).toBeVisible();
        await page.waitForTimeout(400);
        await verificar(nome);
      }
      const [caso] = await casosParados(page);
      await abrirCaso(page, caso!);
      await verificar('caso');
      await page.getByRole('button', { name: 'Detecção errada' }).click();
      await verificar('caso, detecção errada');
      await page.getByRole('link', { name: 'Dados deste registro' }).click();
      await expect(page.getByRole('region', { name: 'Onde' })).toBeVisible();
      await verificar('registro');
    });

    test(`acessibilidade no tema ${tema}, no celular`, async ({ page }) => {
      const verificar = await prepararAxe(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await entrar(page, 'ADMIN');
      const [caso] = await casosParados(page);
      await abrirCaso(page, caso!);
      await verificar('caso no celular');
      await page.goto('/app/analise');
      await expect(page.getByLabel('Números do período')).toBeVisible();
      await verificar('análise no celular');
      await page.getByRole('button', { name: /Ver em tabela/ }).click();
      await verificar('análise em tabela no celular');
      await page.goto('/app/ajustes');
      await page.getByRole('textbox', { name: 'Prazo das tratativas' }).fill('0');
      await verificar('ajustes no celular, com erro');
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
      const [caso] = await casosParados(page);
      await abrirCaso(page, caso!);
      await capturar('caso');
      await page.getByRole('link', { name: 'Dados deste registro' }).click();
      await expect(page.getByRole('region', { name: 'Onde' }).locator('svg')).toBeVisible();
      await capturar('registro');
    });
  }
});
