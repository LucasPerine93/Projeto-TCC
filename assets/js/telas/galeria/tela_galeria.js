import { buscarOcorrencias } from "../../core/registros.js";
import { duracao, ehRisco, hora, nivelTipo, nomeDia, nomeTipo, plural } from "../../utils/ocorrencias.js";
import { recorte } from "../../utils/recorte.js";
import { abrirOcorrencia } from "./detalhe.js";

const galeria = document.getElementById("galeria-fotos");
const filtros = document.getElementById("filtro-tipo");
const botaoMais = document.getElementById("mostrar-mais");

const POR_VEZ = 24;
const FILTROS = {
  todas: () => true,
  capacete: (g) => /capacete/i.test(g.tipo),
  colete: (g) => /colete/i.test(g.tipo),
  risco: (g) => ehRisco(g.tipo),
};
let grupos = [];
let filtro = "todas";
let limite = POR_VEZ;

export async function carregarFotos() {
  try {
    grupos = await buscarOcorrencias();
    mostrar();
  } catch (erro) {
    console.error("Falha ao ler as ocorrências:", erro);
    mensagem("Não foi possível ler as ocorrências", "Confira se o pendrive está conectado na placa.");
  }
}

function mensagem(titulo, texto) {
  const div = document.createElement("div");
  div.className = "sem-nada";
  const h = document.createElement("h2");
  const p = document.createElement("p");
  h.textContent = titulo;
  p.textContent = texto;
  div.append(h, p);
  galeria.replaceChildren(div);
  botaoMais.hidden = true;
}

function mostrar() {
  const lista = grupos.filter(FILTROS[filtro]);
  if (!lista.length) {
    mensagem(grupos.length ? "Nenhuma ocorrência deste tipo" : "Nenhuma ocorrência ainda", grupos.length ? "Escolha outro filtro para ver as demais." : "Quando a câmera achar alguém sem EPI, a foto aparece aqui.");
    return;
  }
  const partes = [];
  let dia = "";
  let grade = null;
  for (const g of lista.slice(0, limite)) {
    const nome = nomeDia(g.fim);
    if (nome !== dia) {
      dia = nome;
      const titulo = document.createElement("h2");
      titulo.textContent = nome;
      const conta = document.createElement("span");
      conta.textContent = plural(lista.filter((x) => nomeDia(x.fim) === nome).length, "ocorrência", "ocorrências");
      titulo.append(conta);
      grade = document.createElement("div");
      grade.className = "grade-fotos";
      partes.push(titulo, grade);
    }
    grade.append(cartao(g));
  }
  galeria.replaceChildren(...partes);
  botaoMais.hidden = lista.length <= limite;
}

function cartao(g) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = `foto-card${g.fotos.length > 1 ? " pilha" : ""}`;
  const moldura = document.createElement("span");
  moldura.className = "foto-moldura";
  moldura.append(recorte(g.fotos[0]));
  const nome = document.createElement("strong");
  nome.className = `marca-${nivelTipo(g.tipo)}`;
  nome.textContent = nomeTipo(g.tipo);
  const info = document.createElement("small");
  info.textContent = `${hora(g.fim)}${g.fotos.length > 1 ? ` · ${g.fotos.length} fotos em ${duracao(g)}` : " · 1 foto"}`;
  botao.append(moldura, nome, info);
  botao.addEventListener("click", () => abrirOcorrencia(g, carregarFotos));
  return botao;
}

filtros.addEventListener("click", (e) => {
  const botao = e.target.closest("[data-filtro]");
  if (!botao) return;
  filtro = botao.dataset.filtro;
  limite = POR_VEZ;
  filtros.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === botao)));
  mostrar();
});
botaoMais.addEventListener("click", () => {
  limite += POR_VEZ;
  mostrar();
});
