import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { projetar } from '../src/site/cenario.ts';

// O site público: página inicial, Como funciona, Privacidade e limites, Fale com a gente. Não depende do banco (o formulário está em interesse.spec.ts).
const CAPTURAS = path.resolve(import.meta.dirname, '../../../docs/screenshots/site-novo');
const LARGURAS = [1440, 390] as const;
const TITULO = 'Uma câmera que confere capacete e colete';
const PAGINAS = [['/como-funciona', 'Como funciona'], ['/privacidade', 'Privacidade e limites'], ['/contato', 'Fale com a gente']] as const;

/** Erros do navegador e avisos de contexto WebGL esquecido aberto. */
function vigiar(page: Page) {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('console', (m) => (m.type() === 'error' || /webgl context/i.test(m.text())) && erros.push(m.text()));
  return erros;
}
const etapas = (page: Page) => page.getByRole('navigation', { name: 'Etapas' });
const etapa = (page: Page, nome: string) => etapas(page).getByRole('button', { name: nome, exact: true });
async function abrirInicio(page: Page) {
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
}
/** Espera a página ser desenhada. O vídeo é emulado pelo processador, e o teste anterior pode deixar a fila cheia por alguns segundos. */
const pintada = (page: Page) => page.evaluate(() => new Promise<void>((k) => requestAnimationFrame(() => requestAnimationFrame(() => k()))));
/** Espera o elemento aparecer na tela de verdade, pelo mesmo sinal que o site usa para começar uma animação. */
const naTela = (alvo: Locator) => alvo.evaluate((e) => new Promise<void>((k) => new IntersectionObserver((avisos) => avisos.at(-1)!.isIntersecting && k(), { threshold: 0.5 }).observe(e)));
async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}
/** Nenhuma violação grave ou crítica. `soft`: mostra as de todas as telas de uma vez. */
async function axe(page: Page, nome: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  const graves = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect.soft(graves.map((v) => `${nome}: ${v.id} (${v.nodes.length}) ${v.help}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
}
type Voz = { sons: HTMLAudioElement[]; juntas: number; inicios: { arquivo: string; em: number }[] };
/** Guarda todo som que a página cria: o que começou a tocar, de que ponto, e se duas vozes já se cruzaram. */
async function ouvir(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { voz: Voz };
    w.voz = { sons: [], juntas: 0, inicios: [] };
    const Original = window.Audio;
    window.Audio = class extends Original {
      constructor(src?: string) {
        super(src);
        w.voz.sons.push(this);
        this.addEventListener('play', () => { w.voz.juntas = Math.max(w.voz.juntas, w.voz.sons.filter((s) => !s.paused).length); });
        this.addEventListener('playing', () => w.voz.inicios.push({ arquivo: new URL(this.src).pathname, em: this.currentTime }));
      }
    };
  });
  const pedidos: string[] = [];
  page.on('request', (r) => r.url().includes('/voz/') && pedidos.push(new URL(r.url()).pathname));
  const inicios = () => page.evaluate(() => (window as unknown as { voz: Voz }).voz.inicios);
  let ouvidos = 0;
  return {
    pedidos,
    /** Desde a última conferência, só este arquivo começou a tocar, e o som andou. Devolve o ponto em que ele começou. */
    toca: async (n: number) => {
      await expect.poll(async () => (await inicios()).slice(ouvidos).map((i) => i.arquivo), { intervals: [100] }).toEqual([`/voz/${n}.mp3`]);
      const { em } = (await inicios()).at(-1)!;
      ouvidos++;
      await expect.poll(() => page.evaluate(() => (window as unknown as { voz: Voz }).voz.sons.at(-1)!.currentTime), { intervals: [100] }).toBeGreaterThan(em);
      return em;
    },
    /** Nada toca, nem volta a tocar logo depois. */
    silencio: async () => {
      const parados = () => page.evaluate(() => (window as unknown as { voz: Voz }).voz.sons.every((s) => s.paused));
      await expect.poll(parados, { intervals: [100] }).toBe(true);
      await page.waitForTimeout(400);
      expect(await parados()).toBe(true);
      expect(await inicios()).toHaveLength(ouvidos);
    },
    juntas: () => page.evaluate(() => (window as unknown as { voz: Voz }).voz.juntas),
  };
}
const telasDoFilme = (page: Page) => page.getByRole('region', { name: 'Como o Confere trabalha' }).evaluate((e) => e.getBoundingClientRect().height / (window.innerHeight - 64));
const foto = (page: Page, nome: string, largura: number, inteira = false) => page.screenshot({ path: path.join(CAPTURAS, `${nome}-${largura}.png`), fullPage: inteira });

for (const largura of LARGURAS) {
  test.describe(`site em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: largura > 800 ? 900 : 844 } });
    const celular = largura < 768;

    test('início: uma única cena 3D, capa igual à página e as seis etapas', async ({ page }) => {
      const erros = vigiar(page);
      await abrirInicio(page);
      await expect(page).toHaveTitle('Confere: câmera que confere capacete e colete');
      await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible();
      await expect(page.locator('#capa')).toHaveCount(0);

      // A capa estática do index.html precisa dizer o mesmo que o React desenha.
      const html = await (await page.request.get('/')).text();
      const capa = await page.evaluate((h) => {
        const d = new DOMParser().parseFromString(h, 'text/html').querySelector('#capa')!;
        const limpo = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
        return { menu: [...d.querySelectorAll('header a')].map((a) => `${limpo(a)} ${a.getAttribute('href')}`), h1: limpo(d.querySelector('h1')), p: limpo(d.querySelector('main p')), botoes: [...d.querySelectorAll('main .flex > span')].map(limpo) };
      }, html);
      const real = await page.evaluate(() => {
        const limpo = (e: Element | null) => e!.textContent!.replace(/\s+/g, ' ').trim();
        const abertura = document.querySelector('h1')!.parentElement!;
        return { menu: [...document.querySelectorAll('header a')].map((a) => `${limpo(a)} ${a.getAttribute('href')}`), h1: limpo(abertura.querySelector('h1')), p: limpo(abertura.querySelector('p')), botoes: [...abertura.querySelectorAll('button')].map(limpo) };
      });
      expect(capa).toEqual(real);

      const visitar = [['Início', TITULO], ['Câmera', 'A câmera procura capacete e colete'], ['Posição', 'Quatro pontos dizem onde a pessoa está'], ['Área de risco', 'Entrou na área de risco, fica registrado'], ['Sem internet', 'Sem internet, a placa continua'], ['Mapa', 'Visto de cima, vira um mapa']] as const;
      await expect(etapas(page).getByRole('button')).toHaveCount(visitar.length);
      for (const [i, [nome, titulo]] of visitar.entries()) {
        await etapa(page, nome).click();
        await expect(etapa(page, nome)).toHaveAttribute('aria-current', 'step');
        await expect(page.getByRole('heading', { name: titulo })).toBeVisible();
        await page.waitForTimeout(1200);
        await foto(page, `inicio-${i + 1}`, largura);
      }
      await expect(page.locator('canvas')).toHaveCount(1);
      await semRolagemLateral(page);
      expect(erros).toEqual([]);
    });

    test('Assistir até o fim, Continuar, e a página já curta', async ({ page }) => {
      const erros = vigiar(page);
      await abrirInicio(page);
      expect(await telasDoFilme(page)).toBeCloseTo(5.5, 1);
      await page.getByRole('button', { name: /^Assistir/ }).click();
      const filme = page.getByRole('dialog', { name: 'Animação do Confere' });
      await expect(filme.getByText('Este é um trabalhador.')).toBeVisible();
      await expect(page.locator('header')).toBeHidden();
      await page.waitForTimeout(600);
      await foto(page, 'assistir', largura);
      // Espaço pausa e retoma.
      await page.keyboard.press('Space');
      await expect(filme.getByRole('button', { name: 'Retomar' })).toBeVisible();
      await page.keyboard.press('Space');
      await expect(filme.getByRole('button', { name: 'Pausar' })).toBeVisible();
      // As sete partes, uma a uma. A última corre sozinha até o fim.
      for (const [n, texto] of [[2, 'Uma câmera comum olha a cena'], [3, 'não reconhece rosto'], [4, 'Quatro pontos marcados'], [5, 'isso vira um registro'], [6, 'Sem internet, a placa'], [7, 'tudo vira um mapa']] as const) {
        await filme.getByRole('button', { name: `Parte ${n}` }).click();
        await expect(filme.getByText(texto)).toBeVisible();
      }
      const continuar = filme.getByRole('button', { name: 'Continuar' });
      await expect(continuar).toBeFocused({ timeout: 25_000 });
      await continuar.click();
      await expect(filme).toHaveCount(0);
      await expect(page.locator('header')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Visto de cima, vira um mapa' })).toBeVisible();
      expect(await telasDoFilme(page)).toBeCloseTo(2.1, 1);
      await expect(etapas(page)).toHaveCount(0);
      await expect(page.getByText('A animação que você viu dura 50 segundos.')).toBeAttached();
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.getByRole('button', { name: 'Assistir de novo' })).toBeVisible();
      await page.getByRole('button', { name: 'Rever por etapas' }).click();
      expect(await telasDoFilme(page)).toBeCloseTo(5.5, 1);
      await expect(page.locator('canvas')).toHaveCount(1);
      expect(erros).toEqual([]);
    });

    test('voz do Assistir: só baixa no clique, e cada parte toca o seu arquivo', async ({ page }) => {
      const erros = vigiar(page);
      const voz = await ouvir(page);
      await abrirInicio(page);
      await etapa(page, 'Mapa').click();
      await expect(etapa(page, 'Mapa')).toHaveAttribute('aria-current', 'step');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(800);
      expect(voz.pedidos).toEqual([]);

      await page.getByRole('button', { name: /^Assistir/ }).click();
      const filme = page.getByRole('dialog', { name: 'Animação do Confere' });
      await voz.toca(1);
      // A troca de legenda, sozinha, troca o arquivo.
      await expect(filme.getByText('Uma câmera comum olha a cena')).toBeVisible({ timeout: 15_000 });
      await voz.toca(2);
      for (const n of [3, 4, 5, 6, 7, 1]) {
        await filme.getByRole('button', { name: `Parte ${n}` }).click();
        await voz.toca(n);
      }
      expect(await voz.juntas()).toBe(1);
      expect(erros).toEqual([]);
    });

    test('voz do Assistir: pausar e sair calam a voz, e retomar continua do mesmo ponto', async ({ page }) => {
      const erros = vigiar(page);
      const voz = await ouvir(page);
      await abrirInicio(page);
      await page.getByRole('button', { name: /^Assistir/ }).click();
      const filme = page.getByRole('dialog', { name: 'Animação do Confere' });
      await voz.toca(1);
      await filme.getByRole('button', { name: 'Parte 3' }).click();
      await voz.toca(3);
      await page.waitForTimeout(500);
      await filme.getByRole('button', { name: 'Pausar' }).click();
      await voz.silencio();
      await axe(page, 'filme pausado');
      await filme.getByRole('button', { name: 'Retomar' }).click();
      // Retoma de onde parou, e não do começo da frase.
      expect(await voz.toca(3)).toBeGreaterThan(0.3);
      await filme.getByRole('button', { name: 'Sair' }).click();
      await expect(filme).toHaveCount(0);
      await voz.silencio();
      expect(await voz.juntas()).toBe(1);
      expect(erros).toEqual([]);
    });

    test('voz do Assistir: o fim do filme cala a voz e mostra o crédito', async ({ page }) => {
      const erros = vigiar(page);
      const voz = await ouvir(page);
      const credito = page.getByText('Narração feita com IA, elevenlabs.io', { exact: true });
      await abrirInicio(page);
      await page.getByRole('button', { name: /^Assistir/ }).click();
      const filme = page.getByRole('dialog', { name: 'Animação do Confere' });
      await voz.toca(1);
      await expect(credito).toHaveCount(0);
      await filme.getByRole('button', { name: 'Parte 7' }).click();
      await voz.toca(7);
      await expect(filme.getByRole('button', { name: 'Continuar' })).toBeFocused({ timeout: 25_000 });
      await voz.silencio();
      await expect(credito).toBeVisible();
      await expect(credito).toBeInViewport({ ratio: 1 });
      await page.waitForTimeout(600);
      await axe(page, 'fim do filme');
      await foto(page, 'assistir-fim', largura);
      expect(await voz.juntas()).toBe(1);
      expect(erros).toEqual([]);
    });

    test('voz do Assistir: o botão desliga e liga, e quem desligou continua sem voz ao rever', async ({ page }) => {
      const erros = vigiar(page);
      const voz = await ouvir(page);
      await abrirInicio(page);
      const assistir = page.getByRole('button', { name: /^Assistir/ });
      await assistir.click();
      const filme = page.getByRole('dialog', { name: 'Animação do Confere' });
      const ligar = filme.getByRole('button', { name: 'Ligar a voz' });
      const desligar = filme.getByRole('button', { name: 'Desligar a voz' });
      await voz.toca(1);
      await desligar.click();
      await voz.silencio();
      await filme.getByRole('button', { name: 'Parte 4' }).click();
      await expect(filme.getByText('Quatro pontos marcados')).toBeVisible();
      await voz.silencio();
      await ligar.click();
      await voz.toca(4);
      await desligar.click();
      await voz.silencio();
      await filme.getByRole('button', { name: 'Sair' }).click();

      // Ao rever, nem baixa.
      const pedidos = voz.pedidos.length;
      await page.evaluate(() => window.scrollTo(0, 0));
      await assistir.click();
      await expect(ligar).toBeVisible();
      await voz.silencio();
      await filme.getByRole('button', { name: 'Parte 7' }).click();
      await expect(filme.getByRole('button', { name: 'Continuar' })).toBeFocused({ timeout: 25_000 });
      await filme.getByRole('button', { name: 'Ver de novo' }).click();
      await expect(ligar).toBeVisible();
      await voz.silencio();
      expect(voz.pedidos).toHaveLength(pedidos);
      await ligar.click();
      await voz.toca(1);
      expect(await voz.juntas()).toBe(1);
      expect(erros).toEqual([]);
    });

    test('sem os arquivos de voz, o filme segue com a legenda até o fim', async ({ page }) => {
      const quebras: string[] = [];
      page.on('pageerror', (e) => quebras.push(String(e)));
      // Os dois jeitos de faltar: erro 404, e a hospedagem que devolve o index.html no lugar do arquivo.
      await page.route('**/voz/*.mp3', (r) => (/[1357]\.mp3/.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })));
      const voz = await ouvir(page);
      await abrirInicio(page);
      await page.getByRole('button', { name: /^Assistir/ }).click();
      const filme = page.getByRole('dialog', { name: 'Animação do Confere' });
      await expect(filme.getByText('Este é um trabalhador.')).toBeVisible();
      await expect(filme.getByText('Uma câmera comum olha a cena')).toBeVisible({ timeout: 15_000 });
      await filme.getByRole('button', { name: 'Pausar' }).click();
      await filme.getByRole('button', { name: 'Retomar' }).click();
      await filme.getByRole('button', { name: 'Parte 7' }).click();
      await expect(filme.getByText('tudo vira um mapa')).toBeVisible();
      const continuar = filme.getByRole('button', { name: 'Continuar' });
      await expect(continuar).toBeFocused({ timeout: 25_000 });
      expect(voz.pedidos.length).toBeGreaterThan(0);
      await continuar.click();
      await expect(page.getByRole('heading', { name: 'Visto de cima, vira um mapa' })).toBeVisible();
      expect(quebras).toEqual([]);
    });

    test('sair no meio do Assistir continua da mesma etapa', async ({ page }) => {
      const erros = vigiar(page);
      await abrirInicio(page);
      for (const [parte, nome, sair] of [[5, 'Área de risco', 'Escape'], [4, 'Posição', 'botão']] as const) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.getByRole('button', { name: /^Assistir/ }).click();
        await page.getByRole('button', { name: `Parte ${parte}` }).click();
        if (sair === 'Escape') await page.keyboard.press('Escape');
        else await page.getByRole('button', { name: 'Sair' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(etapa(page, nome)).toHaveAttribute('aria-current', 'step');
        // Continua com a história inteira: quem não viu até o fim ainda pode rolar o resto.
        expect(await telasDoFilme(page)).toBeCloseTo(5.5, 1);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.getByRole('button', { name: 'Pular a animação' }).click();
      await expect(page.getByRole('heading', { name: 'Leve a pessoa até a saída sem gerar registro' })).toBeInViewport();
      expect(erros).toEqual([]);
    });

    /** Abre a travessia e devolve o toque em um ponto do piso (metros), pela mesma câmera virtual do desenho (viewBox 0 62 640 368). */
    const abrirTravessia = async (page: Page) => {
      await page.goto('/?estatico=1');
      const jogo = page.getByRole('region', { name: 'Leve a pessoa até a saída sem gerar registro' });
      const sala = jogo.getByRole('group', { name: /^Sala com a pessoa/ });
      const tocar = async (x: number, z: number) => {
        await sala.scrollIntoViewIfNeeded();
        const c = (await sala.boundingBox())!;
        const p = projetar([x, 0, z]);
        await page.mouse.click(c.x + (p.x / 640) * c.width, c.y + ((p.y - 62) / 368) * c.height);
      };
      const peloLadoDaBancada = async () => {
        await tocar(3, 2.7);
        // Espera a pessoa chegar, e não um tempo fixo: com a máquina ocupada, ela anda mais devagar.
        await expect(jogo.getByText(/m · z/)).toHaveText('x 3,0 m · z 2,7 m', { timeout: 10_000 });
        await tocar(5.05, 0.4);
      };
      await expect(jogo.getByText('Nada até agora.')).toBeVisible();
      await pintada(page);
      return { jogo, sala, tocar, peloLadoDaBancada };
    };

    test('travessia com clique ou toque: sem EPI, a área da máquina gera registro', async ({ page }) => {
      const erros = vigiar(page);
      const { jogo, tocar, peloLadoDaBancada } = await abrirTravessia(page);
      await tocar(3.9, 6.6);
      await expect(jogo.getByText('Entrou no entorno da máquina, sem capacete e sem colete')).toBeVisible();
      await foto(page, 'travessia-registro', largura);
      await peloLadoDaBancada();
      await expect(jogo.getByText(/^Chegou, com \d registros?\.$/)).toBeVisible({ timeout: 10_000 });
      await jogo.getByRole('button', { name: 'De novo' }).click();
      await expect(jogo.getByText('Nada até agora.')).toBeVisible();
      expect(erros).toEqual([]);
    });

    test('travessia com clique ou toque: de capacete e colete, pelo lado da bancada, chega sem registro', async ({ page }) => {
      const erros = vigiar(page);
      const { jogo, peloLadoDaBancada } = await abrirTravessia(page);
      await jogo.getByRole('button', { name: /^Capacete/ }).click();
      await jogo.getByRole('button', { name: /^Colete/ }).click();
      await peloLadoDaBancada();
      await expect(jogo.getByText('Chegou sem nenhum registro.')).toBeVisible({ timeout: 10_000 });
      await expect(jogo.getByText('Nada até agora.')).toBeVisible();
      await foto(page, 'travessia-livre', largura);
      await jogo.getByRole('link', { name: 'Ver o que o técnico vê' }).click();
      await expect(page).toHaveURL(/\/como-funciona#tecnico$/);
      await expect(page.getByRole('heading', { name: 'O que o técnico vê' })).toBeInViewport();
      expect(erros).toEqual([]);
    });

    test('travessia só pelo teclado, com e sem registro', async ({ page }) => {
      const { jogo, sala } = await abrirTravessia(page);
      /** Uma seta por vez, esperando o fim do passo: a marca do destino some quando a pessoa chega. */
      const andar = async (tecla: string, vezes: number) => {
        for (let i = 0; i < vezes; i++) {
          await page.keyboard.press(tecla);
          await pintada(page);
          await expect.poll(() => sala.locator('ellipse[rx="11"]').count(), { intervals: [100] }).toBe(0);
        }
      };
      await jogo.getByRole('button', { name: /^Colete/ }).focus();
      await page.keyboard.press('Enter');
      await sala.focus();
      await andar('ArrowUp', 3);
      await andar('ArrowRight', 1);
      // Mesmo de colete, a área da máquina sempre registra.
      await expect(jogo.getByText('Entrou no entorno da máquina, sem capacete')).toBeVisible();
      await andar('ArrowLeft', 2);
      await jogo.getByRole('button', { name: /^Capacete/ }).focus();
      await page.keyboard.press('Enter');
      await sala.focus();
      const chegar = async () => { await andar('ArrowUp', 8); await andar('ArrowRight', 4); await andar('ArrowUp', 4); };
      await chegar();
      await expect(jogo.getByText('Chegou, com 1 registro.')).toBeVisible();

      await jogo.getByRole('button', { name: 'De novo' }).focus();
      await page.keyboard.press('Enter');
      await sala.focus();
      await andar('ArrowUp', 3);
      await chegar();
      await expect(jogo.getByText('Chegou sem nenhum registro.')).toBeVisible();
    });

    test('Como funciona: as cinco folhas, o cabo e a lupa, sem 3D', async ({ page }) => {
      const erros = vigiar(page);
      await page.goto('/como-funciona');
      const folhas = page.getByRole('region', { name: 'Uma imagem, separada em cinco folhas' });
      // Abrem sozinhas quando aparecem na tela.
      await naTela(folhas.locator('.folhas'));
      await expect(folhas.getByRole('button', { name: 'Juntar tudo' })).toBeVisible();
      for (const [nome, titulo] of [['Imagem', 'Primeiro, só uma imagem'], ['Equipamentos', 'A IA procura capacete e colete'], ['Posição', 'Os pés dizem onde a pessoa está'], ['Área', 'Cada área tem a sua regra'], ['Registro', 'O que sobra é um registro']] as const) {
        const b = folhas.getByRole('group', { name: 'Folhas da imagem' }).getByRole('button', { name: nome, exact: true });
        await b.click();
        await expect(b).toHaveAttribute('aria-pressed', 'true');
        await expect(folhas.getByRole('heading', { name: titulo })).toBeVisible();
        await expect(folhas.getByText('Na placa, hoje')).toBeVisible();
      }
      await folhas.getByRole('button', { name: 'Juntar tudo' }).click();
      await expect(folhas.getByText('Juntas, elas são tudo o que o Confere vê neste instante.')).toBeVisible();

      const cabo = page.getByRole('region', { name: 'Puxe o cabo da internet' });
      await cabo.scrollIntoViewIfNeeded();
      await expect(cabo.getByText(/^\d+ recebidos?$/)).toBeVisible();
      await cabo.getByRole('button', { name: 'Puxar o cabo' }).click();
      await expect(cabo.getByText('Sem rede, a placa não para.')).toBeVisible();
      await expect(cabo.getByText('3 na fila')).toBeVisible();
      const recebidos = await cabo.getByText(/^\d+ recebidos?$/).innerText();
      await expect(cabo.getByText('4 na fila')).toBeVisible();
      await expect(cabo.getByText(recebidos, { exact: true })).toBeVisible();
      await cabo.getByRole('button', { name: 'Ligar de novo' }).click();
      await expect(cabo.getByText('A rede voltou.')).toBeVisible();
      await expect(cabo.getByText('fila vazia')).toBeVisible({ timeout: 10_000 });

      const tecnico = page.getByRole('region', { name: 'O que o técnico vê' });
      await tecnico.scrollIntoViewIfNeeded();
      const tela = tecnico.getByRole('img', { name: 'Tela de um caso no portal, com dados simulados' });
      expect(await tela.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(1000);
      const lupa = () => page.locator('.lupa').evaluate((e) => (e as HTMLElement).style.transform);
      const lugares = new Set([await lupa()]);
      for (const [nome, texto] of [['A cena é redesenhada', 'Aqui não tem foto nem rosto.'], ['Alguém decide', 'O sistema só mostra.'], ['Depois, dá para comparar', 'não prova que foi por causa dela.']] as const) {
        await tecnico.getByRole('button', { name: nome }).click();
        await expect(tecnico.getByText(texto)).toBeVisible();
        lugares.add(await lupa());
      }
      await tecnico.getByRole('button', { name: 'Ver a tela inteira' }).click();
      lugares.add(await lupa());
      expect(lugares.size).toBe(5);
      await expect(page.locator('.lupa-marca')).toHaveCount(0);

      // O link do TCC, ligado e desligado, é conferido em build.spec.ts.
      await expect(page.getByText(/^As cenas são ilustrações com dados simulados\./)).toBeVisible();
      await page.waitForTimeout(800);
      await foto(page, 'como-funciona', largura, true);
      expect(erros).toEqual([]);
    });

    test('trocar de página várias vezes: sem erro, sem rolagem lateral e sem 3D fora do início', async ({ page }) => {
      const erros = vigiar(page);
      const tresD: string[] = [];
      page.on('request', (r) => /CenaSite|react-three|\/three/.test(r.url()) && tresD.push(r.url()));
      const ir = async (nome: string) => {
        if (nome === 'Fale com a gente') return page.locator('header').getByRole('link', { name: nome }).click();
        if (celular) await page.getByRole('button', { name: 'Menu' }).click();
        await page.locator('header').getByRole('link', { name: nome }).click();
      };
      for (const [url, titulo] of PAGINAS) {
        await page.goto(url);
        await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await page.reload();
        await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
        await expect(page).toHaveTitle(`${titulo} · Confere`);
        await semRolagemLateral(page);
        await foto(page, url.slice(1), largura, true);
      }
      expect(tresD).toEqual([]);
      for (let volta = 0; volta < 3; volta++) {
        await page.getByRole('link', { name: 'Confere, início' }).click();
        await expect(page.locator('canvas')).toHaveCount(1, { timeout: 20_000 });
        for (const [, titulo] of PAGINAS) {
          await ir(titulo);
          await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
          await expect(page.locator('canvas')).toHaveCount(0);
          expect(await page.evaluate(() => window.scrollY)).toBe(0);
        }
      }
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: 'Privacidade e limites' })).toBeVisible();
      if (celular) await page.getByRole('button', { name: 'Menu' }).click();
      await expect(page.locator('header').getByRole('link', { name: 'Entrar no portal' })).toHaveAttribute('href', '/app/entrar');
      expect(erros).toEqual([]);
    });

    test('movimento reduzido, sem WebGL e /?estatico=1: a mesma história em desenhos', async ({ page, browser }) => {
      const conferir = async (p: Page) => {
        await expect(p.getByRole('heading', { level: 1, name: TITULO })).toBeVisible();
        for (const t of ['A câmera procura capacete e colete', 'Quatro pontos dizem onde a pessoa está', 'Entrou na área de risco, fica registrado', 'Sem internet, a placa continua']) await expect(p.getByRole('heading', { level: 2, name: t })).toBeVisible();
        await expect(p.getByRole('button', { name: /Assistir/ })).toHaveCount(0);
        await p.waitForTimeout(800);
        await expect(p.locator('canvas')).toHaveCount(0);
        await p.getByRole('button', { name: 'Tentar atravessar' }).click();
        await expect(p.getByRole('heading', { name: 'Leve a pessoa até a saída sem gerar registro' })).toBeInViewport();
        await semRolagemLateral(p);
      };
      const erros = vigiar(page);
      await page.goto('/?estatico=1');
      await conferir(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/');
      await conferir(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await foto(page, 'sem-3d', largura, true);
      await page.goto('/como-funciona');
      await expect(page.getByRole('button', { name: 'Juntar tudo' })).toBeVisible();
      expect(erros).toEqual([]);

      const outro = await (await browser.newContext({ viewport: page.viewportSize()!, locale: 'pt-BR' })).newPage();
      const errosSemWebGL = vigiar(outro);
      await outro.addInitScript(() => {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...r: unknown[]) {
          return tipo.startsWith('webgl') ? null : (original as (...a: unknown[]) => unknown).call(this, tipo, ...r);
        } as typeof original;
      });
      await outro.goto('/');
      await conferir(outro);
      expect(errosSemWebGL).toEqual([]);
      await outro.context().close();
    });

    // Dois testes: a cena 3D desenhada pelo processador deixa o axe lento na página inicial.
    test('acessibilidade da página inicial, com e sem 3D (axe, WCAG 2.2 AA)', async ({ page }) => {
      await page.goto('/?estatico=1');
      await page.waitForTimeout(500);
      await axe(page, 'início sem 3D');
      await abrirInicio(page);
      await page.waitForTimeout(1200);
      await axe(page, 'início');
      await etapa(page, 'Mapa').click();
      await expect(etapa(page, 'Mapa')).toHaveAttribute('aria-current', 'step');
      await page.waitForTimeout(1200);
      await axe(page, 'início, mapa');
    });

    test('acessibilidade de Como funciona, Privacidade e Contato (axe, WCAG 2.2 AA)', async ({ page }) => {
      await page.goto('/como-funciona');
      await expect(page.getByRole('button', { name: 'Juntar tudo' })).toBeVisible();
      await page.waitForTimeout(1000);
      await axe(page, 'como funciona');
      await page.goto('/privacidade');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await axe(page, 'privacidade');
      await page.goto('/contato');
      await page.getByText('Como usamos seus dados').click();
      await axe(page, 'contato');
      if (celular) {
        await page.getByRole('button', { name: 'Menu' }).click();
        await axe(page, 'menu do celular');
      }
    });
  });
}
