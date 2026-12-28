import { navegarPara} from "../app.js";
import { ui } from "../core/conexao_ui.js";

export const campoSenha = document.getElementById("caixa-senha");
const botaoSenha = document.getElementById("enviar-senha");
const mensagemErro = document.getElementById("mensagem-erro");

let timerTelaBloqueio = null;

botaoSenha.addEventListener("click", () => {
  const senha = String(campoSenha.value).trim();

  if (senha === "") {
    mostrarMensagem("Senha incorreta, tente novamente");

    return;
  }

  ui.send_message("senha", { senha });
  campoSenha.value = "";
});

campoSenha.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter") {
    botaoSenha.click();
  }
});

ui.on_message("liberado", () => navegarPara("camera"));

ui.on_message("rejeitado", () => {
  navegarPara("telaBloqueio");

  mostrarMensagem("Senha incorreta, tente novamente");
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