import { navegarPara } from "../../app.js";
import { ui } from "../../core/conexao_ui.js";
import { CORES } from "../../utils/cores.js";

const botaoVoltarCalibracao = document.getElementById("voltar-calibracao");
const imagemCalibracao = document.getElementById("foto-calibracao");

let dados = [];
let rect = 0;
const dadosMaximos = 4;

const botaoEnviarCalibracao = document.getElementById("enviar-calibracao");
const botaoLimparCalibracao = document.getElementById("limpar-calibracao");
const inputLargura = document.getElementById("largura");
const inputComprimento = document.getElementById("comprimento");
const mensagemCalibracao = document.getElementById("mesagem-calibracao");
const canvas = document.getElementById("area-calibrar");
const ctx = canvas.getContext("2d");

export async function iniciarCalibracao() {
    limparDados();

    imagemCalibracao.onload = () => {
        imagemCalibracao.style.display = "block";

        canvas.width = imagemCalibracao.clientWidth;
        canvas.height = imagemCalibracao.clientHeight;
    };

  
    imagemCalibracao.onerror = () => {
        imagemCalibracao.style.display = "none";

        mensagemCalibracao.innerText = "Ative a detecção para calibrar";
        setTimeout(() => {
            mensagemCalibracao.innerText = "";
        }, 3000);
    };
    
    imagemCalibracao.src = "/foto_calibrar?t=" + Date.now();
}

function getMousePos(e) {
    rect = canvas.getBoundingClientRect();
    return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
    };
}

canvas.addEventListener("click", (e) => {
    if (dados.length < dadosMaximos) {
        const pos = getMousePos(e);

        const xAtual = pos.x * (imagemCalibracao.naturalWidth / rect.width);
        const yAtual = pos.y * (imagemCalibracao.naturalHeight / rect.height);

        dados.push([Math.round(xAtual), Math.round(yAtual)]);

        desenharPontos(pos.x, pos.y);
    }
});

function desenharPontos(x, y) {
    ctx.beginPath();

    // Sintaxe: ctx.arc(x, y, raio, anguloInicial, anguloFinal)
    ctx.arc(x, y, 5, 0, Math.PI * 2);

    ctx.fillStyle = CORES.alerta;
    ctx.fill();

    ctx.strokeStyle = CORES.fundo;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.closePath();
}

botaoEnviarCalibracao.addEventListener("click", () => {
    const largura = Number(inputLargura.value);
    const comprimento = Number(inputComprimento.value);

    if (!largura || !comprimento || largura <= 0 || comprimento <= 0) {
        mensagemCalibracao.innerText = "Preencha os campos de largura e comprimento";
        setTimeout(() => {
            mensagemCalibracao.innerText = "";
        }, 2500);

        return;
    }

    if (isNaN(largura) || isNaN(comprimento)) {
        mensagemCalibracao.innerText = "Insira apenas numeros";
        setTimeout(() => {
            mensagemCalibracao.innerText = "";
        }, 2500);

        return;
    }

    if (dados.length !== 4) {
        mensagemCalibracao.innerText = "Marque 4 pontos na tela";
        setTimeout(() => {
            mensagemCalibracao.innerText = "";
        }, 2500);

        return;
    }

    ui.send_message("dados_calibracao", {pontos_foto: dados, largura, comprimento});

});

function limparDados() {
    dados = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    inputLargura.value = "";
    inputComprimento.value = "";
}
ui.on_message("dados_salvos", (dados) => {
    if (dados.sucesso) {
        limparDados();
        mensagemCalibracao.innerText = "Sucesso, dados enviados!";
        setTimeout(() => {
            mensagemCalibracao.innerText = "";
        }, 2500);
    }
    else {
        mensagemCalibracao.innerText = "Falha ao salvar dados!";
        setTimeout(() => {
            mensagemCalibracao.innerText = "";
        }, 2500);
    }
})
botaoLimparCalibracao.addEventListener("click", () => limparDados());

botaoVoltarCalibracao.addEventListener("click", () =>  navegarPara("tela3d"));