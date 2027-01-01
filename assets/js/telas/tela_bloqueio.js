import { navegarPara} from "../app.js";
import { ui } from "../core/conexao_ui.js";

export const campoSenha = document.getElementById("caixa-senha");
const botaoSenha = document.getElementById("enviar-senha");
const mensagemErro = document.getElementById("mensagem-erro");

let timerTelaBloqueio = null;

botaoSenha.addEventListener("click", async () => {
  const senha = String(campoSenha.value).trim();

  if (senha === "") {
    mostrarMensagem("O campo da senha está vazio");
    return;
  }

  try {
    const resposta = await fetch("/login", {
      method: "POST", 
      headers: { "Content-Type": "application/json" }, 
      body: JSON.stringify({ senha })
    });

    if (!resposta.ok) {
      try {
        const erro = await resposta.json();
        if (erro.detail) mostrarMensagem(erro.detail);
        campoSenha.value = "";

      } catch (erro) {
        console.error(`Falha na requisição: ${erro}`);
      }
      return;
    }

    ui.connect();
    navegarPara("camera");

    campoSenha.value = "";
  } catch (erro) {
    mostrarMensagem("Falha de conexão com o servidor");
    console.error(`Falha de conexão com o servidor: ${erro}`);
  }
});

campoSenha.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter") {
    botaoSenha.click();
  }
});

function mostrarMensagem(mensagem) {
  if (timerTelaBloqueio) {
    clearTimeout(timerTelaBloqueio);
  }
  
  mensagemErro.innerText = mensagem;
  timerTelaBloqueio = setTimeout(() => {
    mensagemErro.innerHTML = "";
  }, 2000);
}