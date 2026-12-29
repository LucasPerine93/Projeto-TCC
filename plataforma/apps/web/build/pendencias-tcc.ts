import { inflateSync } from 'node:zlib';

/**
 * Lê o texto do PDF do TCC, sem biblioteca, e devolve as páginas que ainda têm "PENDÊNCIA DA DUPLA".
 * Cobre o que o LibreOffice e o Word geram: texto comprimido em Flate, com a tabela ToUnicode de cada fonte.
 * Se não conseguir ler, dá erro em vez de dizer que está tudo certo: o sinal de leitura boa é achar "REFERÊNCIAS".
 */
const MARCA = 'PENDÊNCIADADUPLA';
const CONTROLE = 'REFERÊNCIAS';

export function paginasPendentes(pdf: Buffer): number[] {
  // Sem espaços: a marca pode estar quebrada em duas linhas.
  const paginas = textoPorPagina(pdf).map((t) => t.replace(/\s+/g, '').normalize('NFC').toUpperCase());
  if (!paginas.some((t) => t.includes(CONTROLE))) throw new Error('não consegui ler o texto do PDF (não achei "Referências")');
  return paginas.flatMap((t, i) => (t.includes(MARCA) ? [i + 1] : []));
}

type Fonte = { bytes: number; mapa: Map<number, string> };

export function textoPorPagina(pdf: Buffer): string[] {
  const objetos = lerObjetos(pdf);
  const dic = (n: number) => objetos.get(n)?.dic ?? '';
  const conteudo = (n: number) => objetos.get(n)?.dados?.toString('latin1') ?? '';
  const fontes = new Map<number, Fonte>();
  const fonte = (n: number) => {
    if (!fontes.has(n)) fontes.set(n, lerToUnicode(conteudo(Number(/\/ToUnicode\s+(\d+)/.exec(dic(n))?.[1]))));
    return fontes.get(n)!;
  };
  /** Um valor do dicionário, escrito ali mesmo ou em outro objeto. */
  const valor = (d: string, chave: string): string => {
    const m = new RegExp(`/${chave}\\s*(?:(\\d+)\\s+\\d+\\s+R|(?=<<|\\[))`).exec(d);
    return !m ? '' : m[1] ? dic(Number(m[1])) : trecho(d, m.index + m[0].length);
  };
  const paginas: string[] = [];
  const visitar = (n: number, recursos: string) => {
    const d = dic(n);
    const r = valor(d, 'Resources') || recursos;
    if (/\/Kids\b/.test(d)) return void refs(valor(d, 'Kids')).forEach((k) => visitar(k, r));
    const nomes = new Map([...valor(r, 'Font').matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g)].map((m) => [m[1]!, Number(m[2])]));
    const unico = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(d);
    const partes = unico && objetos.get(Number(unico[1]))?.dados ? [Number(unico[1])] : refs(valor(d, 'Contents'));
    paginas.push(lerTexto(partes.map(conteudo).join('\n'), (nome) => (nomes.has(nome) ? fonte(nomes.get(nome)!) : undefined)));
  };
  const raiz = [...objetos.values()].find((o) => /\/Type\s*\/Catalog\b/.test(o.dic));
  const topo = /\/Pages\s+(\d+)/.exec(raiz?.dic ?? '');
  if (topo) visitar(Number(topo[1]), '');
  return paginas;
}

const refs = (s: string) => [...s.matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1]));

/** Do `<<` ou `[` até o par que fecha. */
function trecho(s: string, i: number) {
  const [abre, fecha] = s[i] === '[' ? ['[', ']'] : ['<<', '>>'];
  let nivel = 0;
  for (let j = i; j < s.length; j++) {
    if (s.startsWith(abre!, j)) { nivel++; j += abre!.length - 1; }
    else if (s.startsWith(fecha!, j)) { nivel--; j += fecha!.length - 1; if (!nivel) return s.slice(i, j + 1); }
  }
  return s.slice(i);
}

function lerObjetos(pdf: Buffer) {
  const s = pdf.toString('latin1');
  const objetos = new Map<number, { dic: string; dados?: Buffer }>();
  const re = /(\d+)\s+\d+\s+obj\b/g;
  for (let m; (m = re.exec(s)); ) {
    const inicio = re.lastIndex;
    const fim = s.indexOf('endobj', inicio);
    const st = /\bstream\r?\n/g;
    st.lastIndex = inicio;
    const x = st.exec(s);
    if (!x || (fim >= 0 && x.index > fim)) { objetos.set(Number(m[1]), { dic: s.slice(inicio, fim < 0 ? undefined : fim) }); continue; }
    const dic = s.slice(inicio, x.index);
    const acaba = s.indexOf('endstream', st.lastIndex);
    const cru = pdf.subarray(st.lastIndex, acaba);
    // Só interessa texto: imagem e fonte embutida ficam de fora se não abrirem.
    let dados: Buffer | undefined = cru;
    if (/\/FlateDecode/.test(dic)) try { dados = inflateSync(cru); } catch { dados = undefined; }
    objetos.set(Number(m[1]), { dic, dados });
    re.lastIndex = acaba;
  }
  // PDF 1.5 em diante: dicionários guardados juntos, dentro de um objeto comprimido.
  for (const { dic, dados } of [...objetos.values()]) {
    if (!dados || !/\/Type\s*\/ObjStm\b/.test(dic)) continue;
    const t = dados.toString('latin1');
    const primeiro = Number(/\/First\s+(\d+)/.exec(dic)?.[1]);
    const indice = t.slice(0, primeiro).trim().split(/\s+/).map(Number);
    for (let i = 0; i < indice.length; i += 2) objetos.set(indice[i]!, { dic: t.slice(primeiro + indice[i + 1]!, i + 3 < indice.length ? primeiro + indice[i + 3]! : undefined) });
  }
  return objetos;
}

const utf16 = (hex: string) => (hex.match(/.{1,4}/g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join('');

function lerToUnicode(cmap: string): Fonte {
  const mapa = new Map<number, string>();
  const bytes = (/begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(cmap)?.[1]?.length ?? 2) / 2;
  for (const [, b] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of b!.matchAll(/<([^>]+)>\s*<([^>]+)>/g)) mapa.set(parseInt(m[1]!, 16), utf16(m[2]!));
  for (const [, b] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of b!.matchAll(/<([^>]+)>\s*<([^>]+)>\s*(?:<([^>]+)>|\[([^\]]*)\])/g)) {
      const a = parseInt(m[1]!, 16), z = parseInt(m[2]!, 16);
      const lista = m[4]?.match(/[0-9a-fA-F]+/g);
      for (let c = a; c <= z; c++) mapa.set(c, lista ? utf16(lista[c - a] ?? '') : utf16(m[3]!.slice(0, -4)) + String.fromCharCode(parseInt(m[3]!.slice(-4), 16) + c - a));
    }
  }
  return { bytes, mapa };
}

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

function lerTexto(conteudo: string, fontePorNome: (nome: string) => Fonte | undefined) {
  let atual: Fonte | undefined;
  let saida = '';
  for (const m of conteudo.matchAll(/\/([^\s/<>[\]()]+)\s+[\d.+-]+\s+Tf|<([0-9a-fA-F\s]+)>|\(((?:\\[\s\S]|[^\\()])*)\)/g)) {
    if (m[1]) { atual = fontePorNome(m[1]); continue; }
    const codigos = m[2] !== undefined
      ? Buffer.from(m[2].replace(/\s/g, ''), 'hex')
      : Buffer.from(m[3]!.replace(/\\(?:([0-7]{1,3})|(\r?\n)|([\s\S]))/g, (_, o, quebra, c) => (o ? String.fromCharCode(parseInt(o, 8)) : quebra ? '' : ESCAPES[c] ?? c)), 'latin1');
    const passo = atual?.bytes ?? 1;
    for (let i = 0; i + passo <= codigos.length; i += passo) {
      const c = codigos.readUIntBE(i, passo);
      // Fonte sem tabela: vale o código, como na codificação padrão do Windows.
      saida += atual?.mapa.size ? atual.mapa.get(c) ?? '' : String.fromCharCode(c);
    }
  }
  return saida;
}
