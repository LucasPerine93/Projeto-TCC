import { navegarPara } from "../../app.js";
import { ui } from "../../core/conexao_ui.js";

const videoDeteccao = document.getElementById("video");
const camadaBoxes = document.getElementById("overlay-camera");

const botaoNavCamera = document.getElementById("nav-camera");
const botaoLimparLogs = document.getElementById("limpar-logs");
const botaoBloquear = document.getElementById("bloquear");
const botaoDashBoard = document.getElementById("botao-dashboard");
const botaoVerGaleria = document.getElementById("ver-galeria");
const botaoTela3d = document.getElementById("modelo-3d");
const botaoChatLLM = document.getElementById("botao-chat-llm");

const mostrarLogs = document.getElementById("mostrar-logs");
const botaoPausaCamera = document.getElementById("controle-camera");
const mensagemMonitoramento = document.getElementById("mensagem-monitoramento");
const campoSenhaMonitoramento = document.getElementById("campo-senha-camera");
const inputSenha = document.getElementById("caixa-senha-camera");
const botaoConfirmarSenha = document.getElementById("confirmar-senha");
const botaoCancelarSenha = document.getElementById("cancelar-senha");
const mensagemEstadoCamera = document.getElementById("mensagem-camera");

ui.on_message("frame_camera", (dados) => {
  videoDeteccao.src = `data:image/jpeg;base64,${dados.frame}`;
});

ui.on_message("caixas_inferencia", (dados) => {
  camadaBoxes.innerHTML = "";
  const listaOperarios = dados.operarios;
  if (!Array.isArray(listaOperarios)) return;

  for (const op of listaOperarios) {
    if (op.box_pessoa) {
      const boxPessoa = document.createElement("div");

      if (op.tipo_infracao === "Operario seguro") {
        boxPessoa.className = "box-camera-operario seguro";
      } else if (op.tipo_infracao === "Sem colete") {
        boxPessoa.className = "box-camera-operario alerta";
      } else if (op.tipo_infracao === "Sem capacete") {
        boxPessoa.className = "box-camera-operario alerta";
      } else {
        boxPessoa.className = "box-camera-operario perigo";
      }

      const boxId = document.createElement("span");
      boxId.className = "box-camera-badge";
      boxId.textContent = `#${op.id}`;
      boxPessoa.appendChild(boxId);

      aplicarPosicaoPercentual(boxPessoa, op.box_pessoa);
      camadaBoxes.appendChild(boxPessoa)
    }

    if (op.box_capacete) {
      const boxCapacete = document.createElement("div");
      boxCapacete.className = "box-camera-epi box-camera-capacete";
      aplicarPosicaoPercentual(boxCapacete, op.box_capacete);
      camadaBoxes.appendChild(boxCapacete);
    }

    if (op.box_colete) {
      const boxColete = document.createElement("div");
      boxColete.className = "box-camera-epi box-camera-colete";
      aplicarPosicaoPercentual(boxColete, op.box_colete);
      camadaBoxes.appendChild(boxColete);
    }
  }
});

function aplicarPosicaoPercentual(elemento, box) {
  const [x1, y1, x2, y2] = box;
  elemento.style.left = `${(x1 / 640) * 100}%`;
  elemento.style.top = `${(y1 / 480) * 100}%`;
  elemento.style.width = `${((x2 - x1) / 640) * 100}%`;
  elemento.style.height = `${((y2 - y1) / 480) * 100}%`; 
}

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
    camadaBoxes.innerHTML = "";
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

botaoDashBoard.addEventListener("click", () => navegarPara("painel"));

botaoVerGaleria.addEventListener("click", () => navegarPara("galeria"));

botaoTela3d.addEventListener("click", () => navegarPara("tela3d"));

botaoChatLLM.addEventListener("click", () => navegarPara("chatllm"));

botaoBloquear.addEventListener("click", () => navegarPara("telaBloqueio"));