import { ui } from "../core/conexao_ui.js";
import { avisar } from "./aviso.js";

// Pausar e retomar a câmera, de qualquer tela. A senha é conferida pela placa.
const janela = document.getElementById("campo-senha-camera");
const formulario = document.getElementById("form-pausa");
const titulo = document.getElementById("pausa-t");
const texto = document.getElementById("pausa-texto");
const campo = document.getElementById("caixa-senha-camera");
const erro = document.getElementById("erro-pausa");
const confirmar = document.getElementById("confirmar-senha");
const faixa = document.getElementById("mensagem-monitoramento");
const botaoCamera = document.getElementById("controle-camera");

export let pausada = false;
const ouvintes = [];
/** Chama a função agora e a cada mudança. */
export function aoMudarPausa(funcao) {
  ouvintes.push(funcao);
  funcao(pausada);
}

function mudar(estado) {
  pausada = Boolean(estado);
  faixa.hidden = !pausada;
  document.body.classList.toggle("pausada", pausada);
  botaoCamera.classList.toggle("botao-primario", pausada);
  botaoCamera.querySelector("span").textContent = pausada ? "Retomar câmera" : "Pausar câmera";
  botaoCamera.querySelector("use").setAttribute("href", pausada ? "icones.svg#play" : "icones.svg#pausa");
  ouvintes.forEach((funcao) => funcao(pausada));
}

document.addEventListener("click", (evento) => {
  if (!evento.target.closest("[data-pausar]")) return;
  titulo.textContent = pausada ? "Retomar a câmera" : "Pausar a câmera";
  texto.textContent = pausada ? "O monitoramento volta na hora. O assistente fica indisponível." : "Enquanto ela estiver pausada, ninguém é monitorado.";
  confirmar.textContent = pausada ? "Retomar" : "Pausar";
  erro.textContent = "";
  campo.value = "";
  janela.showModal();
  campo.focus();
});

formulario.addEventListener("submit", (evento) => {
  evento.preventDefault();
  const senha = campo.value.trim();
  if (senha === "") {
    erro.textContent = "Digite a senha";
    return;
  }
  confirmar.disabled = true;
  ui.send_message("alternar_estado_camera", { senha });
});
document.getElementById("cancelar-senha").addEventListener("click", () => janela.close());
janela.addEventListener("close", () => (confirmar.disabled = false));

function recusar(mensagem) {
  confirmar.disabled = false;
  if (!janela.open) return;
  erro.textContent = mensagem;
  campo.value = "";
  campo.focus();
}

ui.on_message("estado_camera", (dados) => mudar(dados.estado));
ui.on_message("estado_camera_aprovado", (dados) => {
  mudar(dados.estado);
  if (janela.open) janela.close();
  // Ao pausar, a faixa amarela já avisa em todas as telas.
  if (!dados.estado) avisar("Câmera ligada de novo");
});
ui.on_message("estado_camera_negada", () => recusar("Senha incorreta"));
ui.on_message("estado_camera_erro", () => recusar("A câmera não respondeu. Tente de novo"));
