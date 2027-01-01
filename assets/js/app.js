import "./telas/tela_bloqueio.js";
import "./telas/camera/tela_camera.js";
import "./telas/camera/tela_canvas.js";
import "./componentes/telemetria_placa.js"
import "./telas/dashboard/tela_dashboard.js";
import "./telas/galeria/tela_galeria.js";
import "./telas/3d/tela_3d.js";
import "./telas/3d/calibrar_3d.js";
import "./telas/chat_llm/llm.js";
import "./telas/chat_llm/tools_llm.js";

import { ui } from "./core/conexao_ui.js";
import { campoSenha } from "./telas/tela_bloqueio.js";
import { carregarDashboard } from "./telas/dashboard/tela_dashboard.js";
import { carregarFotos } from "./telas/galeria/tela_galeria.js";
import { iniciar3D } from "./telas/3d/tela_3d.js";

export function navegarPara(tela) {
  document.getElementById("tela-bloqueio").style.display = "none";
  document.getElementById("video-camera").style.display = "none";
  document.getElementById("capturas-infracoes").style.display = "none";
  document.getElementById("dashboard").style.display = "none";
  document.getElementById("tela-3d").style.display = "none";
  document.getElementById("tela-calibrar").style.display = "none";
  document.getElementById("chat-llm").style.display = "none";

  if (tela === "telaBloqueio") {
    document.getElementById("tela-bloqueio").style.display = "block";
    campoSenha.focus();

    return;
  }
  else if (tela === "painel") {
    carregarDashboard();
    document.getElementById("dashboard").style.display = "block";
  }
  else if (tela === "galeria") {
    carregarFotos();
    document.getElementById("capturas-infracoes").style.display = "block";

  } else if (tela === "camera") {
    document.getElementById("video-camera").style.display = "block";

  } else if(tela === "tela3d") {
    document.getElementById("tela-3d").style.display = "block";
    iniciar3D();

  } else if(tela === "calibrar3d") {
    document.getElementById("tela-calibrar").style.display = "block";

  } else if(tela === "chatllm") {
    document.getElementById("chat-llm").style.display = "block";

  } else {
    console.error("Tela não encontrada");
    return;

  }
}

window.addEventListener("DOMContentLoaded", async () => {
  const resposta = await fetch("/verificar_login");
  if (resposta.ok && resposta.status === 200) {
    ui.connect();
    navegarPara("camera");
  }
  else {
    navegarPara("telaBloqueio");
  }
});

ui.on_connect(() => {
  ui.send_message("retornar_box_risco", {});
  ui.send_message("retornar_estado_camera", {});
});