import { ui } from "../../core/conexao_ui.js";
import { buscarOcorrencias } from "../../core/registros.js";
import { aoMudarPausa, pausada } from "../../componentes/pausa.js";
import { caixaEpi, caixaPessoa, posicionar } from "../../utils/caixas.js";
import { diasAtras, duracao, ehRisco, nivelTipo, nomeTipo, plural, quando } from "../../utils/ocorrencias.js";
import { recorte } from "../../utils/recorte.js";
import { abrirOcorrencia } from "../galeria/detalhe.js";

const video = document.getElementById("video");
const camada = document.getElementById("overlay-camera");
const situacao = document.getElementById("situacao");
const icone = document.getElementById("situacao-icone");
const titulo = document.getElementById("situacao-titulo");
const texto = document.getElementById("situacao-texto");
const lista = document.getElementById("lista-recentes");
const resumoHoje = document.getElementById("resumo-hoje");
const logs = document.getElementById("mostrar-logs");
const totalLogs = document.getElementById("total-logs");
const botaoTV = document.getElementById("modo-tv");

const MAXIMO_LOGS = 200;
const SEM_IMAGEM_MS = 5000;
/** Um aviso novo só aparece se durar isto, para o texto não piscar quando a IA erra um quadro. */
const FIRME_MS = 600;

let ultimoQuadro = 0;
let operarios = [];
let atual = "";
let candidato = { chave: "", desde: 0 };

ui.on_message("frame_camera", (dados) => {
  video.src = `data:image/jpeg;base64,${dados.frame}`;
  ultimoQuadro = Date.now();
});

ui.on_message("caixas_inferencia", (dados) => {
  operarios = Array.isArray(dados.operarios) ? dados.operarios : [];
  desenhar();
  avaliar();
});

function desenhar() {
  const novas = [];
  for (const op of operarios) {
    if (!op.box_pessoa) continue;
    for (const box of [op.box_capacete, op.box_colete]) {
      if (!box) continue;
      const epi = caixaEpi();
      posicionar(epi, box);
      novas.push(epi);
    }
    const pessoa = caixaPessoa(op);
    posicionar(pessoa, op.box_pessoa);
    novas.push(pessoa);
  }
  camada.replaceChildren(...novas);
}

/** Resume o que a câmera vê em uma frase. */
function resumir() {
  if (pausada) return ["alerta", "pausa", "Câmera pausada", "Ninguém está sendo monitorado agora."];
  if (!ultimoQuadro) return ["neutro", "camera", "Esperando a imagem da câmera", "Assim que ela chegar, a situação aparece aqui."];
  if (Date.now() - ultimoQuadro > SEM_IMAGEM_MS) return ["perigo", "sem-sinal", "Sem imagem da câmera", "Confira o cabo da câmera e a energia da placa."];

  const n = operarios.length;
  if (n === 0) return ["neutro", "camera", "Ninguém na imagem", "A câmera está ligada e olhando."];

  const risco = operarios.filter((o) => ehRisco(o.tipo_infracao)).length;
  const capacete = operarios.filter((o) => !o.box_capacete).length;
  const colete = operarios.filter((o) => !o.box_colete).length;
  const faltando = operarios.filter((o) => !o.box_capacete || !o.box_colete).length;
  const naImagem = plural(n, "pessoa na imagem", "pessoas na imagem");
  const partes = [capacete && `${capacete} sem capacete`, colete && `${colete} sem colete`].filter(Boolean).join(", ");

  if (risco) return ["perigo", "alerta", `${plural(risco, "pessoa", "pessoas")} na área de risco`, `${naImagem}${partes ? `: ${partes}` : ", com capacete e colete"}.`];
  if (faltando) {
    const falta = capacete && colete ? "sem EPI" : capacete ? "sem capacete" : "sem colete";
    const nivel = operarios.some((o) => nivelTipo(o.tipo_infracao) === "perigo") ? "perigo" : "alerta";
    return [nivel, "alerta", `${plural(faltando, "pessoa", "pessoas")} ${falta}`, `${naImagem}${capacete && colete ? `: ${partes}` : ""}.`];
  }
  return ["ok", "confere", "Tudo certo", `${naImagem}, com capacete e colete.`];
}

function avaliar() {
  const nova = resumir();
  const chave = nova.join("|");
  if (chave === atual) {
    candidato = { chave: "", desde: 0 };
    return;
  }
  const agora = Date.now();
  if (chave !== candidato.chave) candidato = { chave, desde: agora };
  if (atual && agora - candidato.desde < FIRME_MS) return;

  atual = chave;
  situacao.dataset.nivel = nova[0];
  icone.setAttribute("href", `icones.svg#${nova[1]}`);
  titulo.textContent = nova[2];
  texto.textContent = nova[3];
}
setInterval(avaliar, 300);
aoMudarPausa((sim) => {
  if (sim) {
    operarios = [];
    camada.replaceChildren();
  } else ultimoQuadro = 0;
  atual = "";
  avaliar();
});

// ---------- Últimas ocorrências ----------
export async function atualizarCamera() {
  try {
    const grupos = await buscarOcorrencias();
    const hoje = grupos.filter((g) => diasAtras(g.fim) === 0);
    resumoHoje.textContent = hoje.length ? `${plural(hoje.length, "hoje", "hoje")}, ${plural(hoje.reduce((s, g) => s + g.fotos.length, 0), "foto", "fotos")}` : "Nenhuma hoje";
    lista.replaceChildren(...(grupos.length ? grupos.slice(0, 6).map(itemRecente) : [vazio()]));
  } catch (erro) {
    console.error("Falha ao ler as ocorrências:", erro);
    resumoHoje.textContent = "Não foi possível ler o pendrive";
  }
}

function vazio() {
  const li = document.createElement("li");
  li.className = "vazio";
  li.textContent = "Quando a câmera achar alguém sem EPI, a foto aparece aqui.";
  return li;
}

function itemRecente(g) {
  const li = document.createElement("li");
  const botao = document.createElement("button");
  botao.type = "button";
  const info = document.createElement("span");
  const nome = document.createElement("strong");
  nome.className = `marca-${nivelTipo(g.tipo)}`;
  nome.textContent = nomeTipo(g.tipo);
  const detalhe = document.createElement("small");
  detalhe.textContent = `${quando(g.fim)}${g.fotos.length > 1 ? ` · ${g.fotos.length} fotos em ${duracao(g)}` : ""}`;
  info.append(nome, detalhe);
  botao.append(recorte(g.fotos[0]), info);
  botao.addEventListener("click", () => abrirOcorrencia(g, atualizarCamera));
  li.append(botao);
  return li;
}

// Quando a placa avisa que salvou uma foto, a lista se atualiza, no máximo uma vez a cada 10 segundos.
let espera = null;
function atualizarLogo() {
  espera ??= setTimeout(() => {
    espera = null;
    if (document.body.dataset.tela === "camera") atualizarCamera();
  }, lista.childElementCount ? 10000 : 0);
}

// ---------- Registro técnico ----------
ui.on_message("log_deteccao", (log) => {
  const linha = document.createElement("p");
  linha.textContent = log;
  if (/^\[(ERRO|AVISO)/.test(log)) linha.className = "ruim";
  logs.prepend(linha);
  while (logs.childElementCount > MAXIMO_LOGS) logs.lastElementChild.remove();
  totalLogs.textContent = `(${logs.childElementCount})`;
  if (log.includes("Imagem salva")) atualizarLogo();
});
document.getElementById("limpar-logs").addEventListener("click", () => {
  logs.replaceChildren();
  totalLogs.textContent = "";
});

// ---------- Modo TV: só a situação, a imagem e as últimas, para um monitor na parede ----------
function modoTV(ligar) {
  document.body.classList.toggle("tv", ligar);
  botaoTV.setAttribute("aria-pressed", String(ligar));
  botaoTV.querySelector("span").textContent = ligar ? "Sair do modo TV" : "Modo TV";
  if (ligar) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}
botaoTV.addEventListener("click", () => modoTV(!document.body.classList.contains("tv")));
document.addEventListener("fullscreenchange", () => !document.fullscreenElement && modoTV(false));
document.addEventListener("keydown", (e) => e.key === "Escape" && document.body.classList.contains("tv") && modoTV(false));
