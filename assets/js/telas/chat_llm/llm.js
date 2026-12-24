import { ui } from "../../core/conexao_ui.js";

const campoTexto = document.getElementById('campo-texto-llm');
const botaoEnviar = document.getElementById('botao-enviar-llm');
const limparChat = document.getElementById('limpar-chat-llm');
const pararResposta = document.getElementById('parar-resposta-llm');
const galeriaChat = document.getElementById('galeria-chat-llm');
const mensagemErro = document.getElementById('mensagem-erro-llm');

let respostaAtual = null;
let perguntaAtual = null;

botaoEnviar.addEventListener('click', () => {
    const prompt = campoTexto.value;

    if (prompt.trim() !== "") {
        ui.send_message('rodar_inferencia_llm', {prompt: prompt});

        perguntaAtual = document.createElement('span');
        galeriaChat.appendChild(perguntaAtual);
        perguntaAtual.innerText = prompt + '\n';

        campoTexto.value = '';
    } else {

        mensagemErro.innerText = 'Campo de texto vazio';
        setTimeout(() => {
            mensagemErro.innerText = '';
        }, 2500);
    }
});

campoTexto.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        botaoEnviar.click();
    }
});

limparChat.addEventListener('click', () => {
    galeriaChat.innerHTML = '';
    respostaAtual = null;

    ui.send_message('executar_comando_llm', { comando: "limpar" });
});

pararResposta.addEventListener('click', () => {
    ui.send_message('executar_comando_llm', { comando: "parar" });
});

ui.on_message("criar_novo_campo", () => {
    respostaAtual = document.createElement('span');
    galeriaChat.appendChild(respostaAtual);
});

ui.on_message("resposta", (data) => {
    if (!respostaAtual) return;
    respostaAtual.innerText += data;

    galeriaChat.scrollTop = galeriaChat.scrollHeight;
});

ui.on_message('erro', (data) => {
    mensagemErro.innerText = data;

    setTimeout(() => {
        mensagemErro.innerText = '';
    }, 2500);
});