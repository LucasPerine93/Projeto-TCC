import "./tela_bloqueio.js";
import "./tela_camera.js";
import "./tela_canvas.js";
import "./telemetria_placa.js"
import "./tela_dashboard.js";
import "./tela_galeria.js";
import "./tela_3d.js";
import "./calibrar_3d.js";

import { ui } from "./conexao_ui.js";
import { campoSenha } from "./tela_bloqueio.js";
import { carregarDashboard } from "./tela_dashboard.js";
import { carregarFotos } from "./tela_galeria.js";
import { iniciar3D } from "./tela_3d.js";

export function navegarPara(tela) {
  document.getElementById("tela-bloqueio").style.display = "none";
  document.getElementById("video-camera").style.display = "none";
  document.getElementById("capturas-infracoes").style.display = "none";
  document.getElementById("dashboard").style.display = "none";
  document.getElementById("tela-3d").style.display = "none";
  document.getElementById("tela-calibrar").style.display = "none";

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

  } else {
    console.error("Tela não encontrada");
    return;

  }
}

window.addEventListener("DOMContentLoaded", () => {
  ui.send_message("retornar_box_risco", {});
  ui.send_message("retornar_estado_camera", {});
});