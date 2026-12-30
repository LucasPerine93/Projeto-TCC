import { ui } from "./core/conexao_ui.js";
import { focarSenha } from "./telas/tela_bloqueio.js";
import "./componentes/pausa.js";
import "./componentes/telemetria_placa.js";
import { atualizarCamera } from "./telas/camera/tela_camera.js";
import "./telas/camera/tela_canvas.js";
import { carregarDashboard } from "./telas/dashboard/tela_dashboard.js";
import { carregarFotos } from "./telas/galeria/tela_galeria.js";
import { iniciar3D } from "./telas/3d/tela_3d.js";
import { iniciarCalibracao } from "./telas/3d/calibrar_3d.js";
import { abrirChat } from "./telas/chat_llm/llm.js";
import "./telas/chat_llm/tools_llm.js";

// O que cada tela faz ao abrir. O CSS mostra a tela que está em body[data-tela].
const AO_ABRIR = {
  telaBloqueio: focarSenha,
  camera: atualizarCamera,
  galeria: carregarFotos,
  painel: carregarDashboard,
  tela3d: iniciar3D,
  calibrar3d: iniciarCalibracao,
  chatllm: abrirChat,
};

export function navegarPara(tela) {
  if (!(tela in AO_ABRIR)) {
    console.error("Tela não encontrada:", tela);
    return;
  }

  document.body.dataset.tela = tela;
  // A calibração faz parte do Piso 3D, então o menu continua marcando ele.
  const noMenu = tela === "calibrar3d" ? "tela3d" : tela;
  document.querySelectorAll("[data-ir]").forEach((botao) => {
    if (botao.dataset.ir === noMenu) botao.setAttribute("aria-current", "page");
    else botao.removeAttribute("aria-current");
  });

  window.scrollTo(0, 0);
  AO_ABRIR[tela]();
}

document.querySelectorAll("[data-ir]").forEach((botao) => {
  botao.addEventListener("click", () => navegarPara(botao.dataset.ir));
});

document.getElementById("bloquear").addEventListener("click", () => {
  fetch("/logout", { method: "POST" }).catch(() => {});
  navegarPara("telaBloqueio");
});

window.addEventListener("DOMContentLoaded", () => {
  ui.send_message("retornar_box_risco", {});
  ui.send_message("retornar_estado_camera", {});
});
