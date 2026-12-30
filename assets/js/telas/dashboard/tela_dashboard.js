import { buscarOcorrencias } from "../../core/registros.js";
import { avisar } from "../../componentes/aviso.js";
import { diasAtras, duracao, ehRisco, nivelTipo, nomeTipo, plural, quando } from "../../utils/ocorrencias.js";
import { abrirOcorrencia } from "../galeria/detalhe.js";
import { CORES_ROSCA } from "../../utils/cores.js";
import { exportarDadosCSV } from "./exportar_csv.js";
import { exportarDadosPDF } from "./exportar_pdf.js";

const $ = (id) => document.getElementById(id);
const periodo = $("filtro-periodo");
let grupos = [];
let dias = 1;
let jeito = "rosca";

export async function carregarDashboard() {
  try {
    grupos = await buscarOcorrencias();
    mostrar();
  } catch (erro) {
    console.error("Erro ao carregar o painel:", erro);
    $("painel-frase").textContent = "Não foi possível ler as ocorrências";
    $("painel-apoio").textContent = "Confira se o pendrive está conectado na placa.";
    $("painel-conteudo").hidden = true;
  }
}

function contar(lista, chave) {
  const mapa = new Map();
  lista.forEach((x) => mapa.set(chave(x), (mapa.get(chave(x)) ?? 0) + 1));
  return mapa;
}

function mostrar() {
  const lista = grupos.filter((g) => diasAtras(g.fim) < dias);
  const antes = grupos.filter((g) => diasAtras(g.fim) >= dias && diasAtras(g.fim) < dias * 2).length;
  const quandoFoi = dias === 1 ? "hoje" : `nos últimos ${dias} dias`;
  $("painel-conteudo").hidden = lista.length === 0;

  if (!lista.length) {
    $("painel-frase").textContent = `Nenhuma ocorrência ${quandoFoi}`;
    $("painel-apoio").textContent = grupos.length ? `A última foi ${quando(grupos[0].fim)}.` : "Quando a câmera achar alguém sem EPI, os números aparecem aqui.";
    return;
  }

  const tipos = [...contar(lista, (g) => g.tipo)].sort((a, b) => b[1] - a[1]);
  $("painel-frase").textContent = `${plural(lista.length, "ocorrência", "ocorrências")} ${quandoFoi}`;
  const comparado = dias === 1 ? `Ontem, o dia inteiro teve ${antes}.` : `Nos ${dias} dias anteriores, foram ${antes}.`;
  $("painel-apoio").textContent = `A mais comum foi ${nomeTipo(tipos[0][0]).toLowerCase()}. ${comparado}`;

  if (jeito === "rosca") rosca(tipos, lista.length);
  else barras(tipos);
  if (dias === 1) porHora(lista);
  else porDia(lista);
  tabela(lista);
}

/** Rosca com o total no meio. Os nomes e os números ficam do lado, então não precisa de legenda. */
function rosca(tipos, total) {
  const NS = "http://www.w3.org/2000/svg";
  const area = document.createElement("div");
  area.className = "rosca";
  const desenho = document.createElement("div");
  desenho.className = "rosca-desenho";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  const meio = document.createElement("p");
  const numero = document.createElement("b");
  const nomeMeio = document.createElement("span");
  meio.append(numero, nomeMeio);
  const itens = document.createElement("ul");
  const porcento = (n) => `${Math.round((n / total) * 100)}%`;

  // Passar o mouse numa fatia, ou no nome dela, apaga as outras e mostra a parte dela no meio.
  const destacar = (k) => {
    area.classList.toggle("destaque", k !== null);
    [svg, itens].forEach((pai) => [...pai.children].forEach((x, i) => x.classList.toggle("atual", i === k)));
    numero.textContent = k === null ? total.toLocaleString("pt-BR") : porcento(tipos[k][1]);
    nomeMeio.textContent = k === null ? (total === 1 ? "ocorrência" : "ocorrências") : "do total";
  };

  const volta = 2 * Math.PI * 40;
  const vao = tipos.length > 1 ? 1.4 : 0;
  let inicio = 0;
  tipos.forEach(([tipo, n], k) => {
    const cor = CORES_ROSCA[tipo] ?? "#aab1b3";
    const parte = (n / total) * volta;
    const fatia = document.createElementNS(NS, "circle");
    Object.entries({ cx: 50, cy: 50, r: 40, stroke: cor, "stroke-dasharray": `${Math.max(0.6, parte - vao)} ${volta}`, "stroke-dashoffset": -inicio }).forEach(([a, v]) => fatia.setAttribute(a, v));
    inicio += parte;
    svg.append(fatia);

    const item = document.createElement("li");
    const nome = document.createElement("span");
    const valor = document.createElement("b");
    nome.textContent = nomeTipo(tipo);
    nome.style.setProperty("--cor", cor);
    valor.textContent = n.toLocaleString("pt-BR");
    item.append(nome, valor);
    itens.append(item);
    [fatia, item].forEach((x) => {
      x.addEventListener("pointerenter", () => destacar(k));
      x.addEventListener("pointerleave", () => destacar(null));
    });
  });
  destacar(null);
  desenho.append(svg, meio);
  area.append(desenho, itens);
  $("grafico-tipos").replaceChildren(area);
}

function barras(tipos) {
  const maior = tipos[0][1];
  $("grafico-tipos").replaceChildren(...tipos.map(([tipo, n]) => {
    const linha = document.createElement("div");
    linha.className = `barra${ehRisco(tipo) ? " risco" : ""}`;
    const nome = document.createElement("span");
    const valor = document.createElement("b");
    const trilho = document.createElement("i");
    nome.textContent = nomeTipo(tipo);
    valor.textContent = n.toLocaleString("pt-BR");
    trilho.style.width = `${(n / maior) * 100}%`;
    linha.append(nome, valor, trilho);
    return linha;
  }));
}

/** Colunas: o valor fica escrito em cima da maior, e as outras mostram no foco e no mouse. */
function colunas(titulo, itens) {
  $("g-tempo").textContent = titulo;
  const maior = Math.max(1, ...itens.map((i) => i.n));
  const passo = Math.ceil(itens.length / 12);
  $("grafico-tempo").replaceChildren(...itens.map((i, k) => {
    const col = document.createElement("div");
    col.className = i.n === maior ? "coluna maior" : "coluna";
    col.title = `${i.longo}: ${plural(i.n, "ocorrência", "ocorrências")}`;
    const valor = document.createElement("b");
    const barra = document.createElement("i");
    const nome = document.createElement("span");
    valor.textContent = i.n || "";
    barra.style.height = `${(i.n / maior) * 100}%`;
    nome.textContent = k % passo === 0 ? i.curto : "";
    col.append(valor, barra, nome);
    return col;
  }));
}
function porHora(lista) {
  const n = contar(lista, (g) => new Date(g.fim).getHours());
  const horas = [...n.keys()];
  const de = Math.min(7, ...horas);
  const ate = Math.max(18, ...horas);
  colunas("Em que hora", Array.from({ length: ate - de + 1 }, (_, i) => ({ n: n.get(de + i) ?? 0, curto: `${de + i}h`, longo: `Das ${de + i}h às ${de + i + 1}h` })));
}
function porDia(lista) {
  const n = contar(lista, (g) => diasAtras(g.fim));
  colunas("Em que dia", Array.from({ length: dias }, (_, i) => {
    const d = dias - 1 - i;
    const data = new Date();
    data.setDate(data.getDate() - d);
    const curto = d === 0 ? "hoje" : data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    return { n: n.get(d) ?? 0, curto, longo: d === 0 ? "Hoje" : data.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" }) };
  }));
}

function tabela(lista) {
  $("tabela-eventos-corpo").replaceChildren(...lista.slice(0, 10).map((g) => {
    const tr = document.createElement("tr");
    const celulas = [quando(g.fim), nomeTipo(g.tipo), duracao(g), String(g.fotos.length)].map((t) => {
      const td = document.createElement("td");
      td.textContent = t;
      return td;
    });
    celulas[1].className = `marca-${nivelTipo(g.tipo)}`;
    const acao = document.createElement("td");
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "ligacao";
    botao.textContent = "Ver";
    botao.setAttribute("aria-label", `Ver ${nomeTipo(g.tipo)}, ${quando(g.fim)}`);
    botao.addEventListener("click", () => abrirOcorrencia(g, carregarDashboard));
    acao.append(botao);
    tr.append(...celulas, acao);
    return tr;
  }));
}

periodo.addEventListener("click", (e) => {
  const botao = e.target.closest("[data-dias]");
  if (!botao) return;
  dias = Number(botao.dataset.dias);
  periodo.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === botao)));
  mostrar();
});

$("jeito-tipos").addEventListener("click", (e) => {
  const botao = e.target.closest("[data-jeito]");
  if (!botao) return;
  jeito = botao.dataset.jeito;
  $("jeito-tipos").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === botao)));
  mostrar();
});

async function exportar(funcao, nome) {
  try {
    const resposta = await fetch("/dashboard_dados");
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    funcao(await resposta.json(), avisar);
  } catch (erro) {
    console.error(`Falha ao gerar o ${nome}:`, erro);
    avisar(`Não foi possível gerar o ${nome}`);
  }
}
$("exportar-pdf").addEventListener("click", () => exportar(exportarDadosPDF, "PDF"));
$("exportar-csv").addEventListener("click", () => exportar(exportarDadosCSV, "CSV"));
