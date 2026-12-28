import { ui } from "../../core/conexao_ui.js";

const botaoChatLlm = document.getElementById("botao-chat-llm");
const campoTexto = document.getElementById('campo-texto-llm');
const botaoEnviar = document.getElementById('botao-enviar-llm');
const limparChat = document.getElementById('limpar-chat-llm');
const pararResposta = document.getElementById('parar-resposta-llm');
const galeriaChat = document.getElementById('galeria-chat-llm');
const mensagemErro = document.getElementById('mensagem-erro-llm');

let respostaAtual = null;
let perguntaAtual = null;
let chatLiberado = false;
let estadoAtualInferencia = false;
let timerChatLLM = null;

botaoChatLlm.addEventListener("click", () => {
    if (!chatLiberado) {
        mostrarErroLLM("Pause a câmera para usar o chat");
    }
});

botaoEnviar.addEventListener("click", () => {
    if (estadoAtualInferencia) {
        campoTexto.value = "";
        mostrarErroLLM("Uma resposta ja está sendo gerada, aguarde");

        return;
    }
    
    if (chatLiberado) {
      const prompt = campoTexto.value;
  
      if (prompt.trim() !== "") {
          ui.send_message("rodar_inferencia_llm", {prompt: prompt});
  
          perguntaAtual = document.createElement('span');
          galeriaChat.appendChild(perguntaAtual);
          perguntaAtual.innerText = prompt + '\n';

          galeriaChat.scrollTop = galeriaChat.scrollHeight;
  
          campoTexto.value = "";
      } else {
  
        mostrarErroLLM("Campo de texto vazio");
      }
    }
});

ui.on_message("estado_inferencia", (estado) => {
  estadoAtualInferencia = estado;

  if (!estadoAtualInferencia && respostaAtual && respostaAtual.innerText.trim() === "") {
        respostaAtual.innerText = "Resposta interrompida";
    }
});

campoTexto.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        botaoEnviar.click();
    }
});

limparChat.addEventListener("click", () => {
    galeriaChat.innerHTML = "";
    respostaAtual = null;
    campoTexto.value = "";

    ui.send_message("executar_comando_llm", { comando: "limpar" });
});

pararResposta.addEventListener("click", () => {
    ui.send_message("executar_comando_llm", { comando: "parar" });
});

ui.on_message("criar_novo_campo", () => {
    respostaAtual = document.createElement("span");
    galeriaChat.appendChild(respostaAtual);
});

ui.on_message("resposta", (data) => {
    if (!respostaAtual) return;
    respostaAtual.innerText += data;

    // Auto-scroll
    galeriaChat.scrollTop = galeriaChat.scrollHeight;
});

ui.on_message("erro", (data) => {
    mostrarErroLLM(data)
});

ui.on_message("estado_camera_aprovado", (dados) => {
    alternarEstadoChat(dados.estado);

    if (!dados.estado && !estadoAtualInferencia) {
        mostrarErroLLM("Pause a câmera para usar o chat");
    }
});

ui.on_message("estado_camera", (dados) => {
    alternarEstadoChat(dados.estado);
});

function alternarEstadoChat(estado) {
    if (estado) {
        chatLiberado = true;
        campoTexto.disabled = false;
        botaoEnviar.disabled = false;
        campoTexto.placeholder = "Digite aqui sua pergunta...";
    }
    else {
        chatLiberado = false;
        campoTexto.disabled = true;
        botaoEnviar.disabled = true;
        campoTexto.value = "";
        campoTexto.placeholder = "Pause a câmera para usar o chat";
    }
}

// Ja nesce bloqueada
alternarEstadoChat(false);

export function mostrarErroLLM(erro) {
    if (timerChatLLM) {
      clearTimeout(timerChatLLM);
    }
  
    mensagemErro.innerText = erro;
    timerChatLLM = setTimeout(() => {
        mensagemErro.innerText = "";
    }, 2500);
}