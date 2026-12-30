import * as THREE from "../../../libs/Three.js/three.module.js";
import { OrbitControls } from "../../../libs/Three.js/OrbitControls.js";
import { navegarPara } from "../../app.js";
import { ui } from "../../core/conexao_ui.js";
import { CORES } from "../../utils/cores.js";
import { plural } from "../../utils/ocorrencias.js";

const container = document.getElementById("container-3d");
const vistas = document.getElementById("vistas-3d");
const resumo = document.getElementById("resumo-3d");
const semCalibracao = document.getElementById("sem-calibracao");

// Tamanho de exemplo, até chegar uma calibração salva.
let largura = 4;
let comprimento = 3;
let vista = "canto";

let cena = null;
let camera = null;
let controles = null;
let renderer = null;
let piso = null;
const pessoas = new Map();

export function iniciar3D() {
  if (!cena) montar();
  medir();
  ui.send_message("retornar_calibracao", {});
}

function montar() {
  cena = new THREE.Scene();
  cena.background = new THREE.Color("#121618");
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(renderer.domElement);

  controles = new OrbitControls(camera, renderer.domElement);
  controles.enableDamping = true;
  controles.maxPolarAngle = Math.PI / 2 - 0.05;
  controles.addEventListener("start", () => marcarVista(null));

  cena.add(new THREE.HemisphereLight(0xffffff, 0x3a4448, 2.2));
  const sol = new THREE.DirectionalLight(0xffffff, 1.6);
  sol.position.set(4, 10, 8);
  cena.add(sol);

  refazerPiso();
  new ResizeObserver(medir).observe(container);
  renderer.setAnimationLoop(quadro);
}

/** Linhas de 1 em 1 metro, só dentro do piso. */
function refazerPiso() {
  if (piso) {
    cena.remove(piso);
    piso.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
  }
  piso = new THREE.Group();
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(largura, comprimento), new THREE.MeshStandardMaterial({ color: "#2b3235", roughness: 1 }));
  chao.rotation.x = -Math.PI / 2;
  chao.position.set(largura / 2, -0.01, comprimento / 2);
  const pontos = [];
  const passo = (total) => Array.from({ length: Math.floor(total) + 1 }, (_, i) => i).concat(total % 1 ? [total] : []);
  passo(largura).forEach((x) => pontos.push(x, 0, 0, x, 0, comprimento));
  passo(comprimento).forEach((z) => pontos.push(0, 0, z, largura, 0, z));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pontos, 3));
  piso.add(chao, new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#5b666b" })));
  cena.add(piso);
  olhar(vista ?? "canto");
}

function marcarVista(nome) {
  vista = nome;
  vistas.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.vista === nome)));
}
function olhar(nome) {
  marcarVista(nome);
  const centro = new THREE.Vector3(largura / 2, 0, comprimento / 2);
  // De cima, uma lente longa: as pessoas não "tombam" para os lados.
  camera.fov = nome === "cima" ? 9 : 40;
  camera.updateProjectionMatrix();
  // Afasta até o piso inteiro (e quem está em pé nele) caber, deixando livre a faixa da legenda embaixo.
  const direcao = nome === "cima" ? new THREE.Vector3(0, 1, 0.0001) : new THREE.Vector3(0.5, 0.72, 0.9);
  direcao.normalize();
  const cantos = [0, largura].flatMap((x) => [0, comprimento].flatMap((z) => [0, nome === "cima" ? 0 : 1.8].map((y) => new THREE.Vector3(x, y, z))));
  const base = Math.hypot(largura, comprimento) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  for (let d = base * 0.6; d < base * 6; d *= 1.04) {
    camera.position.copy(centro).addScaledVector(direcao, d);
    camera.lookAt(centro);
    camera.updateMatrixWorld();
    if (cantos.every((c) => { const p = c.clone().project(camera); return Math.abs(p.x) < 0.92 && p.y < 0.92 && p.y > -0.8; })) break;
  }
  controles.target.copy(centro);
  controles.update();
}
vistas.addEventListener("click", (e) => {
  const botao = e.target.closest("[data-vista]");
  if (botao && cena) olhar(botao.dataset.vista);
});

function medir() {
  const { clientWidth: w, clientHeight: h } = container;
  if (!renderer || !w || !h) return;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (vista) olhar(vista);
}

// ---------- Pessoas ----------
const FORMAS = {
  corpo: new THREE.CapsuleGeometry(0.23, 1.2, 8, 24),
  capacete: new THREE.SphereGeometry(0.265, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  aba: new THREE.CylinderGeometry(0.33, 0.33, 0.035, 24),
  colete: new THREE.CylinderGeometry(0.245, 0.245, 0.5, 24, 1, true),
  anel: new THREE.RingGeometry(0.34, 0.46, 40),
};
const TINTAS = {
  corpo: new THREE.MeshStandardMaterial({ color: "#c9cdce", roughness: 0.8 }),
  epi: new THREE.MeshStandardMaterial({ color: CORES.alerta, roughness: 0.6 }),
  ok: new THREE.MeshBasicMaterial({ color: CORES.conforme }),
  alerta: new THREE.MeshBasicMaterial({ color: CORES.alerta }),
  perigo: new THREE.MeshBasicMaterial({ color: CORES.perigo }),
};

function novaPessoa() {
  const g = new THREE.Group();
  const peca = (forma, tinta, y) => {
    const m = new THREE.Mesh(FORMAS[forma], TINTAS[tinta]);
    m.position.y = y;
    g.add(m);
    return m;
  };
  peca("corpo", "corpo", 0.85);
  const capacete = [peca("capacete", "epi", 1.45), peca("aba", "epi", 1.45)];
  const colete = peca("colete", "epi", 0.95);
  const anel = peca("anel", "ok", 0.02);
  anel.rotation.x = -Math.PI / 2;
  cena.add(g);
  return { g, capacete, colete, anel, alvo: new THREE.Vector3(), visto: 0 };
}

const estado = (op) => (op.risco || (!op.tem_capacete && !op.tem_colete) ? "perigo" : op.tem_capacete && op.tem_colete ? "ok" : "alerta");

ui.on_message("operarios_3d", (lista) => {
  if (!cena) return;
  for (const op of lista) {
    let p = pessoas.get(op.id);
    if (!p) {
      p = novaPessoa();
      p.g.position.set(op.x, 0, op.z);
      pessoas.set(op.id, p);
    }
    p.alvo.set(op.x, 0, op.z);
    p.visto = Date.now();
    p.nivel = estado(op);
    p.capacete.forEach((m) => (m.visible = op.tem_capacete));
    p.colete.visible = op.tem_colete;
    p.anel.material = TINTAS[p.nivel];
  }
  resumir();
});

function resumir() {
  const todas = [...pessoas.values()];
  const ruins = todas.filter((p) => p.nivel !== "ok").length;
  const frase = !todas.length ? "Ninguém no piso agora." : `${plural(todas.length, "pessoa", "pessoas")} no piso${ruins ? `, ${ruins} fora do padrão` : ", com capacete e colete"}.`;
  if (resumo.textContent !== frase) resumo.textContent = frase;
}

function quadro() {
  if (document.body.dataset.tela !== "tela3d") return;
  for (const [id, p] of pessoas) {
    if (Date.now() - p.visto > 1500) {
      cena.remove(p.g);
      pessoas.delete(id);
      resumir();
    } else p.g.position.lerp(p.alvo, 0.15);
  }
  controles.update();
  renderer.render(cena, camera);
}

// ---------- Calibração ----------
semCalibracao.hidden = false;
ui.on_message("calibracao_3d", (dados) => {
  semCalibracao.hidden = true;
  if (largura === dados.largura && comprimento === dados.comprimento) return;
  largura = dados.largura;
  comprimento = dados.comprimento;
  if (cena) refazerPiso();
});

document.getElementById("calibrar-3d").addEventListener("click", () => navegarPara("calibrar3d"));
