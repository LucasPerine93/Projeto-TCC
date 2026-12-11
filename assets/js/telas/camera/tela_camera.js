import { navegarPara } from "../../app.js";
import { ui } from "../../core/conexao_ui.js";

const ipUnoq = window.location.hostname;

const videoIframe = document.getElementById("video");
videoIframe.src = `http://${ipUnoq}:4912/embed`;

const botaoNavCamera = document.getElementById("nav-camera");
const botaoLimparLogs = document.getElementById("limpar-logs");
const botaoBloquear = document.getElementById("bloquear");
const botaoDashBoard = document.getElementById("botao-dashboard");
const botaoVerGaleria = document.getElementById("ver-galeria");
const botaoTela3d = document.getElementById("modelo-3d");
const mostrarLogs = document.getElementById("mostrar-logs");
const botaoPausaCamera = document.getElementById("controle-camera");
const mensagemMonitoramento = document.getElementById("mensagem-monitoramento");
const campoSenhaMonitoramento = document.getElementById("campo-senha-camera");
const inputSenha = document.getElementById("caixa-senha-camera");
const botaoConfirmarSenha = document.getElementById("confirmar-senha");
const botaoCancelarSenha = document.getElementById("cancelar-senha");
const mensagemEstadoCamera = document.getElementById("mensagem-camera");

ui.on_message("log_deteccao", (log) => {
  const novoLog = document.createElement("span");

  novoLog.classList.add("mostrar-logs");
  novoLog.innerText = log + "\n";
  mostrarLogs.appendChild(novoLog);
});

botaoPausaCamera.addEventListener("click", () => {
  campoSenhaMonitoramento.style.display = "block";
  inputSenha.focus();
});

campoSenhaMonitoramento.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter") {
    botaoConfirmarSenha.click();
  }
});

botaoConfirmarSenha.addEventListener("click", () => {
  const senha = String(inputSenha.value).trim();

  if (senha === "") {
    campoSenhaMonitoramento.style.display = "none";
    
    mensagemEstadoCamera.innerText = "Acesso negado";
    setTimeout(() => {
      mensagemEstadoCamera.innerHTML = "";
    }, 2000);

    return;
  }

  ui.send_message("alternar_estado_camera", {"senha": senha});
  inputSenha.value = "";
});

botaoCancelarSenha.addEventListener("click", () => {
  inputSenha.value = "";
  campoSenhaMonitoramento.style.display = "none";

  mensagemEstadoCamera.innerText = "Operação cancelada";
  setTimeout(() => {
    mensagemEstadoCamera.innerHTML = "";
  }, 2000);
});

function alterarVisualPausa(estado) {
  if (estado) {
    botaoPausaCamera.textContent = "Retomar câmera";
    mensagemMonitoramento.style.display = "block";
  }
  else {
    botaoPausaCamera.textContent = "Pausar câmera";
    mensagemMonitoramento.style.display = "none";
  }
}

ui.on_message("estado_camera_aprovado", (dados) => {
  campoSenhaMonitoramento.style.display = "none";
  alterarVisualPausa(dados.estado);

  mensagemEstadoCamera.innerText = "Operação executada com sucesso";
  setTimeout(() => {
    mensagemEstadoCamera.innerHTML = "";
  }, 2000);
});

ui.on_message("estado_camera_negada", () => {
  campoSenhaMonitoramento.style.display = "none";

  mensagemEstadoCamera.innerText = "Acesso negado";
  setTimeout(() => {
  mensagemEstadoCamera.innerHTML = "";
  }, 2000);
});

ui.on_message("estado_camera_erro", () => {
  campoSenhaMonitoramento.style.display = "none";

  mensagemEstadoCamera.innerText = "Falha ao trocar estado da câmera";
  setTimeout(() => {
  mensagemEstadoCamera.innerHTML = "";
  }, 2000);
});

ui.on_message("estado_camera", (dados) => {
    alterarVisualPausa(dados.estado);
  });


botaoLimparLogs.addEventListener("click", () => mostrarLogs.innerHTML = "");

botaoNavCamera.addEventListener("click", () => navegarPara("camera"));

botaoBloquear.addEventListener("click", () => navegarPara("telaBloqueio"));

botaoDashBoard.addEventListener("click", () => navegarPara("painel"));

botaoVerGaleria.addEventListener("click", () => navegarPara("galeria"));

botaoTela3d.addEventListener("click", () => navegarPara("tela3d"));