import { ui } from "../../core/conexao_ui.js";
import { avisar } from "../../componentes/aviso.js";
import { CORES } from "../../utils/cores.js";

// Área de risco: um retângulo na imagem. Só dá para desenhar depois de apertar "Marcar área de risco",
// para ninguém mudar a área sem querer ao clicar no vídeo.
const canvas = document.getElementById("area-risco");
const ctx = canvas.getContext("2d");
const botaoMarcar = document.getElementById("marcar-area");
const botaoLimpar = document.getElementById("limpar-box");
const dica = document.getElementById("aviso-marcar");

let area = null;
let inicio = null;

function ponto(e) {
  const r = canvas.getBoundingClientRect();
  const limite = (v, max) => Math.round(Math.min(max, Math.max(0, v)));
  return { x: limite((e.clientX - r.left) * (canvas.width / r.width), canvas.width), y: limite((e.clientY - r.top) * (canvas.height / r.height), canvas.height) };
}

function desenhar(a) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!a) return;
  ctx.fillStyle = CORES.perigo + "2e";
  ctx.strokeStyle = CORES.perigo;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 6]);
  ctx.fillRect(a.x1, a.y1, a.x2 - a.x1, a.y2 - a.y1);
  ctx.strokeRect(a.x1, a.y1, a.x2 - a.x1, a.y2 - a.y1);
}
function guardar(nova) {
  area = nova;
  botaoLimpar.hidden = !area;
  botaoMarcar.querySelector("span").textContent = area ? "Mudar área de risco" : "Marcar área de risco";
  desenhar(area);
}
function marcando(sim) {
  canvas.classList.toggle("marcando", sim);
  botaoMarcar.setAttribute("aria-pressed", String(sim));
  dica.hidden = !sim;
  inicio = null;
}
const retangulo = (a, b) => ({ x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y), x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y) });

// Eventos de ponteiro: servem para mouse, caneta e dedo.
canvas.addEventListener("pointerdown", (e) => {
  if (!canvas.classList.contains("marcando")) return;
  inicio = ponto(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => inicio && desenhar(retangulo(inicio, ponto(e))));
canvas.addEventListener("pointercancel", () => {
  inicio = null;
  desenhar(area);
});
canvas.addEventListener("pointerup", (e) => {
  if (!inicio) return;
  const nova = retangulo(inicio, ponto(e));
  inicio = null;
  if (nova.x2 - nova.x1 < 12 || nova.y2 - nova.y1 < 12) {
    desenhar(area);
    return;
  }
  guardar(nova);
  marcando(false);
  ui.send_message("area_marcada", nova);
  avisar("Área de risco marcada");
});

botaoMarcar.addEventListener("click", () => marcando(!canvas.classList.contains("marcando")));
botaoLimpar.addEventListener("click", () => {
  guardar(null);
  marcando(false);
  ui.send_message("limpar_box_risco", {});
  avisar("Área de risco retirada");
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !canvas.classList.contains("marcando")) return;
  marcando(false);
  desenhar(area);
});

ui.on_message("box_risco", (d) => guardar(d && d.length === 4 ? { x1: Math.min(d[0], d[2]), y1: Math.min(d[1], d[3]), x2: Math.max(d[0], d[2]), y2: Math.max(d[1], d[3]) } : null));
