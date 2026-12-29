import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { GRUPO, PORTAS } from './banco-e2e.ts';
import { paginasPendentes, textoPorPagina } from '../build/pendencias-tcc.ts';
import { emailPreenchido, TCC_PRONTO } from '../src/site/contato.ts';

// O site como vai para a hospedagem: build de verdade, servido por um servidor que devolve o index.html nas rotas do site e do portal.
// `--mode teste` é a única forma de passar pela trava do e-mail, e grava em node_modules/.build-teste, nunca em dist.
const WEB = path.resolve(import.meta.dirname, '..');
const PORTA = 5280 + GRUPO;
const U = `http://localhost:${PORTA}`;
const vite = path.resolve(WEB, '../../node_modules/vite/bin/vite.js');
// O TCC está fora do Git por enquanto (D-120): quem baixa o projeto não tem o PDF, e os testes que o leem são pulados.
const PDF = path.resolve(WEB, '../../../TCC_OFICIAL.pdf');
const SEM_PDF = 'TCC_OFICIAL.pdf não está na raiz do repositório: ele fica fora do Git até o TCC ficar pronto (D-120)';
const pularSemPdf = () => {
  if (!existsSync(PDF)) console.warn(`Teste pulado: ${SEM_PDF}.`);
  test.skip(!existsSync(PDF), SEM_PDF);
};
let servidor: ChildProcess | undefined;

const ambiente = (tcc: boolean) => ({ ...process.env, API_PORT: String(PORTAS.api), CONFERE_TESTE_TCC: tcc ? 'ligado' : '' });
const construir = (args: string[], tcc = false) => spawnSync(process.execPath, [vite, 'build', ...args], { cwd: WEB, encoding: 'utf8', env: ambiente(tcc) });
/** O Vite aceita um `preview` por projeto: o anterior, deste teste, sai antes do próximo. */
async function servir(pasta: string) {
  if (servidor) {
    const saiu = once(servidor, 'exit');
    servidor.kill();
    await saiu;
  }
  servidor = spawn(process.execPath, [vite, 'preview', '--mode', 'teste', '--outDir', pasta, '--port', String(PORTA), '--strictPort'], { cwd: WEB, stdio: 'ignore', env: ambiente(false) });
  await expect.poll(() => fetch(U).then((x) => x.status, () => 0), { timeout: 15_000 }).toBe(200);
}

test.describe.serial('build', () => {
  test.beforeAll(async () => {
    const r = construir(['--mode', 'teste']);
    expect(r.status, r.stderr).toBe(0);
    await servir('node_modules/.build-teste');
  });
  test.afterAll(() => {
    servidor?.kill();
    rmSync(path.join(WEB, 'node_modules/.build-teste-tcc'), { recursive: true, force: true });
  });

  test('o build de produção continua travado enquanto o e-mail do projeto não existir', () => {
    test.skip(emailPreenchido(), 'e-mail já preenchido');
    const r = construir(['--outDir', 'node_modules/.build-travado']);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('falta o e-mail do projeto');
  });

  test('endereço direto e atualizar a página funcionam; o Three.js só vem na página inicial', async ({ page }) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && !/401/.test(m.text()) && erros.push(m.text()));
    const scripts: string[] = [];
    page.on('request', (r) => /\.js$/.test(r.url()) && scripts.push(r.url()));
    const vozes: string[] = [];
    page.on('request', (r) => r.url().includes('/voz/') && vozes.push(r.url()));
    for (const [url, titulo] of [['/como-funciona', 'Como funciona'], ['/privacidade', 'Privacidade e limites'], ['/contato', 'Fale com a gente']] as const) {
      await page.goto(U + url);
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    }
    await page.waitForLoadState('networkidle');
    expect(scripts.filter((s) => /CenaSite|Zonas3D/.test(s))).toEqual([]);
    await page.goto(`${U}/app/entrar`);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await page.goto(`${U}/`);
    await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
    expect(scripts.filter((s) => /CenaSite/.test(s))).toHaveLength(1);
    // A voz do filme vai no build, mas a página não a baixa ao abrir.
    expect(vozes).toEqual([]);
    for (let n = 1; n <= 7; n++) expect((await page.request.get(`${U}/voz/${n}.mp3`)).headers()['content-type']).toContain('audio');
    expect(erros).toEqual([]);
  });

  test('TCC desligado: nenhum link, e o PDF não sai no build nem pelo endereço direto', async ({ page }) => {
    test.skip(TCC_PRONTO, 'TCC já ligado');
    expect(existsSync(path.join(WEB, 'node_modules/.build-teste/tcc.pdf'))).toBe(false);
    const r = await page.request.get(`${U}/tcc.pdf`);
    expect((await r.body()).subarray(0, 5).toString()).not.toBe('%PDF-');
    for (const url of ['/', '/como-funciona', '/privacidade', '/contato']) {
      await page.goto(U + url);
      await expect(page.getByRole('contentinfo')).toBeVisible();
      await expect(page.locator('a[href*="tcc"]')).toHaveCount(0);
      await expect(page.getByRole('link', { name: /TCC/ })).toHaveCount(0);
    }
    await page.goto(`${U}/como-funciona`);
    await expect(page.getByText(/^As cenas são ilustrações com dados simulados\.$/)).toBeVisible();
  });

  test('TCC ligado com pendência no PDF: o build de produção falha e diz as páginas', () => {
    pularSemPdf();
    const paginas = paginasPendentes(readFileSync(PDF));
    test.skip(!paginas.length, 'o PDF já não tem pendência');
    const r = construir(['--outDir', 'node_modules/.build-travado'], true);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(`TCC_OFICIAL.pdf ainda tem "PENDÊNCIA DA DUPLA" em ${paginas.length} páginas: ${paginas.join(', ')}.`);
    expect(existsSync(path.join(WEB, 'node_modules/.build-travado/tcc.pdf'))).toBe(false);
  });

  test('a leitura do PDF acha a marca, aceita um texto limpo e não aprova o que não consegue ler', () => {
    const pdf = (...linhas: string[]) => Buffer.from(
      `%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[${linhas.map((_, i) => `${i * 2 + 3} 0 R`).join(' ')}]/Count ${linhas.length}>>\nendobj\n` +
        linhas.map((t, i) => `${i * 2 + 3} 0 obj\n<</Type/Page/Contents ${i * 2 + 4} 0 R>>\nendobj\n${i * 2 + 4} 0 obj\n<<>>\nstream\nBT ${t} ET\nendstream\nendobj\n`).join(''), 'latin1');
    expect(paginasPendentes(pdf('(REFERÊNCIAS) Tj', '([PENDÊNCIA) Tj (DA DUPLA]) Tj'))).toEqual([2]);
    expect(paginasPendentes(pdf('(Referências) Tj', '(Texto final) Tj'))).toEqual([]);
    expect(() => paginasPendentes(pdf('(???) Tj'))).toThrow('não consegui ler');
    expect(() => paginasPendentes(Buffer.from('isto não é um PDF'))).toThrow('não consegui ler');
  });

  test('a leitura abre o PDF de verdade do TCC', () => {
    pularSemPdf();
    expect(textoPorPagina(readFileSync(PDF)).length).toBeGreaterThan(50);
  });

  test('a capa estática aparece antes do JavaScript, e só na página inicial', async ({ page }) => {
    await page.route('**/assets/*.js', (r) => r.abort());
    const capa = (p: Page) => p.locator('#capa');
    await page.goto(`${U}/`);
    await expect(capa(page).getByRole('heading', { level: 1, name: 'Uma câmera que confere capacete e colete' })).toBeVisible();
    await expect(capa(page).getByText('Assistir 50 s')).toBeVisible();
    for (const url of ['/como-funciona', '/privacidade', '/contato', '/app', '/app/entrar']) {
      await page.goto(U + url);
      await expect(capa(page)).toBeAttached();
      await expect(capa(page)).toBeHidden();
    }
  });

  test('TCC ligado: os links voltam e abrem o PDF', async ({ page }) => {
    pularSemPdf();
    const pasta = 'node_modules/.build-teste-tcc';
    const b = construir(['--mode', 'teste', '--outDir', pasta], true);
    expect(b.status, b.stderr).toBe(0);
    await servir(pasta);
    for (const url of ['/', '/como-funciona', '/privacidade', '/contato']) {
      await page.goto(U + url);
      await expect(page.getByRole('contentinfo').getByRole('link', { name: 'TCC (PDF)', exact: true })).toHaveAttribute('href', '/tcc.pdf');
    }
    await page.goto(`${U}/como-funciona`);
    await expect(page.getByText('As cenas são ilustrações com dados simulados. Para o detalhe de tudo, leia o TCC em PDF.')).toBeVisible();
    const pdf = await page.request.get(`${U}/tcc.pdf`);
    expect(pdf.headers()['content-type']).toContain('pdf');
    expect((await pdf.body()).equals(readFileSync(PDF))).toBe(true);
  });
});
