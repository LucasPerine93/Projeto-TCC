import { ui } from "../../core/conexao_ui.js";
import { aoMudarPausa, pausada } from "../../componentes/pausa.js";

const formulario = document.getElementById("form-llm");
const campoTexto = document.getElementById("campo-texto-llm");
const botaoEnviar = document.getElementById("botao-enviar-llm");
const botaoParar = document.getElementById("parar-resposta-llm");
const botaoLimpar = document.getElementById("limpar-chat-llm");
const conversa = document.getElementById("galeria-chat-llm");
const mensagemErro = document.getElementById("mensagem-erro-llm");
const bloqueado = document.getElementById("chat-bloqueado");
const sugestoes = document.getElementById("chat-sugestoes");

let respostaAtual = null;
let respondendo = false;
let timer = null;

/** Mostra a parte certa da tela: pausar primeiro, sugestões ou a conversa. */
function arrumar() {
  const vazia = conversa.childElementCount === 0;
  bloqueado.hidden = pausada || !vazia;
  sugestoes.hidden = !pausada || !vazia;
  conversa.hidden = vazia;
  campoTexto.disabled = !pausada;
  botaoEnviar.disabled = !pausada || respondendo;
  botaoParar.hidden = !respondendo;
  botaoLimpar.hidden = vazia;
  campoTexto.placeholder = pausada ? "Escreva sua pergunta" : "Pause a câmera para perguntar";
}

export function abrirChat() {
  arrumar();
  if (pausada) campoTexto.focus();
}
aoMudarPausa(arrumar);

function fala(classe, texto) {
  const p = document.createElement("p");
  p.className = classe;
  p.textContent = texto;
  conversa.append(p);
  arrumar();
  conversa.scrollTop = conversa.scrollHeight;
  return p;
}

function perguntar(texto) {
  const prompt = texto.trim();
  if (!prompt || !pausada) return;
  if (respondendo) {
    mostrarErroLLM("Espere a resposta terminar, ou aperte Parar");
    return;
  }
  ui.send_message("rodar_inferencia_llm", { prompt });
  fala("pergunta", prompt);
  campoTexto.value = "";
}

formulario.addEventListener("submit", (e) => {
  e.preventDefault();
  perguntar(campoTexto.value);
});
sugestoes.addEventListener("click", (e) => {
  const botao = e.target.closest("button");
  if (botao) perguntar(botao.textContent);
});
botaoLimpar.addEventListener("click", () => {
  conversa.replaceChildren();
  respostaAtual = null;
  campoTexto.value = "";
  ui.send_message("executar_comando_llm", { comando: "limpar" });
  arrumar();
  campoTexto.focus();
});
botaoParar.addEventListener("click", () => ui.send_message("executar_comando_llm", { comando: "parar" }));

ui.on_message("estado_inferencia", (estado) => {
  respondendo = Boolean(estado);
  if (!respondendo && respostaAtual) {
    respostaAtual.classList.remove("pensando");
    if (respostaAtual.textContent.trim() === "") respostaAtual.textContent = "Resposta interrompida.";
  }
  arrumar();
});
ui.on_message("criar_novo_campo", () => {
  respostaAtual = fala("resposta pensando", "");
});
ui.on_message("resposta", (parte) => {
  if (!respostaAtual) return;
  respostaAtual.classList.remove("pensando");
  respostaAtual.textContent += parte;
  conversa.scrollTop = conversa.scrollHeight;
});
ui.on_message("erro", (mensagem) => mostrarErroLLM(mensagem));

export function mostrarErroLLM(mensagem) {
  clearTimeout(timer);
  mensagemErro.textContent = mensagem;
  timer = setTimeout(() => (mensagemErro.textContent = ""), 6000);
}
