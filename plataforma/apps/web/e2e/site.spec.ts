import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Fase 6: o site institucional em "/". Não depende do banco; roda entre portal.spec.ts e tres-d.spec.ts.
const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/fase-6');

/** Paradas da narrativa: seção e quanto dela já rolou. */
const PARADAS: [string, number][] = [
  ['inicio', 0], ['problema', 0.45], ['camera', 0.55], ['pixel-ao-piso', 0.12], ['pixel-ao-piso', 0.55], ['pixel-ao-piso', 0.95],
  ['zonas', 0.35], ['zonas', 0.6], ['zonas', 0.9], ['offline', 0.4], ['offline', 0.8], ['gestao', 0.4], ['privacidade', 0.4], ['escopo', 0.4], ['creditos', 0],
];

async function rolarAte(page: Page, id: string, p: number) {
  const y = await page.evaluate(([id, p]) => {
    const el = document.getElementById(id as string)!;
    const palco = window.innerWidth < 1024 ? el.querySelector('[data-palco]') : null;
    const r = (palco ?? el).getBoundingClientRect();
    const ref = palco ? 0.85 : id === 'inicio' ? 0 : 0.5;
    return Math.max(0, r.top + window.scrollY + (p as number) * r.height - ref * window.innerHeight);
  }, [id, p] as const);
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await page.waitForTimeout(1400);
}

async function cenaPronta(page: Page) {
  await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
}

test.describe.serial('site', () => {
  test('narrativa: uma única cena 3D, chamadas e conteúdo honesto', async ({ page }) => {
    // Só este teste passa do limite geral de 60 s: rola as 15 paradas da narrativa com a cena 3D ligada, desenhada pelo processador (D-101).
    test.setTimeout(120_000);
    const t0 = Date.now();
    const tempos: string[] = [];
    const marcar = (nome: string, desde: number) => { tempos.push(`${nome} ${((Date.now() - desde) / 1000).toFixed(1)} s`); };
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Do pixel ao piso.' })).toBeVisible();
    await cenaPronta(page);

    marcar('abrir a página e a cena', t0);
    const t1 = Date.now();
    // A capa estática do index.html precisa dizer o mesmo que o React renderiza.
    const html = (await (await page.request.get('/')).text()).replace(/\s+/g, ' ');
    const paragrafo = (await page.locator('#inicio p').first().innerText()).replace(/\s+/g, ' ');
    expect(html).toContain('Do pixel ao piso.</h1>');
    expect(html).toContain(paragrafo);
    await expect(page.locator('#capa')).toHaveCount(0);

    await expect(page.getByRole('link', { name: 'Ver a demonstração' })).toHaveAttribute('href', '/app/entrar');
    await expect(page.getByRole('link', { name: /Ler o TCC/ }).first()).toHaveAttribute('href', '/tcc.pdf');
    const pdf = await page.request.get('/tcc.pdf');
    expect(pdf.ok()).toBe(true);
    expect(pdf.headers()['content-type']).toContain('pdf');

    for (const id of ['inicio', 'problema', 'camera', 'pixel-ao-piso', 'zonas', 'offline', 'gestao', 'privacidade', 'escopo', 'creditos']) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    // Métricas de IA não medidas aparecem como pendentes; números do simulador levam o selo.
    await expect(page.getByText('aguardando ensaios', { exact: true })).toHaveCount(5);
    await expect(page.locator('#offline').getByText('dados simulados', { exact: true })).toBeVisible();
    await expect(page.locator('#problema').getByRole('link', { name: /Ministério do Trabalho e Emprego/ })).toBeVisible();
    const texto = (await page.locator('body').innerText()).toLowerCase();
    for (const proibido of ['evita acidentes', 'reconhecimento facial ativo', 'precisão de 9']) expect(texto).not.toContain(proibido);

    // A narrativa inteira rola sem erro e sem criar uma segunda cena.
    marcar('conferir textos e links', t1);
    const t2 = Date.now();
    for (const [id, p] of PARADAS) {
      const t = Date.now();
      await rolarAte(page, id, p);
      marcar(`  ${id} ${p}`, t);
    }
    marcar('rolar as 15 paradas', t2);
    test.info().annotations.push({ type: 'tempo', description: tempos.join('; ') });
    console.log(`narrativa: ${((Date.now() - t0) / 1000).toFixed(1)} s. ${tempos.join('; ')}`);
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(erros).toEqual([]);
  });

  test('sem WebGL ou com movimento reduzido: versão estática com o texto completo', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Do pixel ao piso.' })).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByRole('img', { name: /Quadro ilustrativo da câmera CAM-01/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /homografia H/ })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(10);
    await expect(page.getByRole('heading', { level: 2, name: 'Tem interesse? Fale com a gente.' })).toBeVisible();
  });

  test('acessibilidade: sem violação grave ou crítica (axe, WCAG 2.2 AA), com e sem 3D', async ({ page }) => {
    for (const url of ['/', '/?estatico=1']) {
      await page.goto(url);
      await page.waitForTimeout(2500);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(graves.map((v) => `${url}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
    }
  });

  for (const largura of [1440, 390]) {
    test(`capturas de tela em ${largura} px`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: largura, height: largura > 800 ? 900 : 844 });
      await page.goto('/');
      await cenaPronta(page);
      for (const [id, p] of PARADAS) {
        await rolarAte(page, id, p);
        await page.screenshot({ path: path.join(CAPTURAS, `${id}-${String(Math.round(p * 100)).padStart(3, '0')}-${largura}.png`) });
      }
      await page.goto('/?estatico=1');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(CAPTURAS, `estatico-pagina-${largura}.png`), fullPage: true });
    });
  }
});
