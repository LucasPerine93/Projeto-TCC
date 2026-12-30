import { navegarPara } from "../app.js";

const formulario = document.getElementById("form-senha");
const campoSenha = document.getElementById("caixa-senha");
const botaoSenha = document.getElementById("enviar-senha");
const mensagemErro = document.getElementById("mensagem-erro");

export function focarSenha() {
  mensagemErro.textContent = "";
  campoSenha.value = "";
  campoSenha.focus();
}

formulario.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const senha = campoSenha.value.trim();

  if (senha === "") {
    mostrarErro("Digite a senha");
    return;
  }

  botaoSenha.disabled = true;
  try {
    const resposta = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senha }),
    });

    if (!resposta.ok) {
      const erro = await resposta.json().catch(() => ({}));
      campoSenha.value = "";
      mostrarErro(erro.detail ?? "Não foi possível entrar");
      return;
    }

    campoSenha.value = "";
    navegarPara("camera");
  } catch (erro) {
    mostrarErro("Sem conexão com a placa. Confira a rede e tente de novo");
    console.error("Falha de conexão com o servidor:", erro);
  } finally {
    botaoSenha.disabled = false;
  }
});

campoSenha.addEventListener("input", () => (mensagemErro.textContent = ""));

function mostrarErro(mensagem) {
  mensagemErro.textContent = mensagem;
  campoSenha.focus();
}
