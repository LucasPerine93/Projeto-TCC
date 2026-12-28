import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { GRUPO, PORTAS } from './banco-e2e.ts';
import { emailPreenchido } from '../src/site/contato.ts';

// O site como vai para a hospedagem: build de verdade, servido por um servidor que devolve o index.html nas rotas do site e do portal.
// `--mode teste` é a única forma de passar pela trava do e-mail, e grava em node_modules/.build-teste, nunca em dist.
const WEB = path.resolve(import.meta.dirname, '..');
const PORTA = 5280 + GRUPO;
const U = `http://localhost:${PORTA}`;
const vite = path.resolve(WEB, '../../node_modules/vite/bin/vite.js');
let servidor: ChildProcess;

test.describe.serial('build', () => {
  test.beforeAll(async () => {
    const r = spawnSync(process.execPath, [vite, 'build', '--mode', 'teste'], { cwd: WEB, encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    servidor = spawn(process.execPath, [vite, 'preview', '--mode', 'teste', '--port', String(PORTA), '--strictPort'], { cwd: WEB, stdio: 'ignore', env: { ...process.env, API_PORT: String(PORTAS.api) } });
    await expect.poll(() => fetch(U).then((x) => x.status, () => 0), { timeout: 15_000 }).toBe(200);
  });
  test.afterAll(() => void servidor?.kill());

  test('o build de produção continua travado enquanto o e-mail do projeto não existir', () => {
    test.skip(emailPreenchido(), 'e-mail já preenchido');
    const r = spawnSync(process.execPath, [vite, 'build', '--outDir', 'node_modules/.build-travado'], { cwd: WEB, encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('falta o e-mail do projeto');
  });

  test('endereço direto e atualizar a página funcionam; o Three.js só vem na página inicial', async ({ page }) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && !/401/.test(m.text()) && erros.push(m.text()));
    const scripts: string[] = [];
    page.on('request', (r) => /\.js$/.test(r.url()) && scripts.push(r.url()));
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
    const pdf = await page.request.get(`${U}/tcc.pdf`);
    expect(pdf.headers()['content-type']).toContain('pdf');
    expect(erros).toEqual([]);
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
});
