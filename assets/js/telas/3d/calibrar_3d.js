import { navegarPara } from "../../app.js";
import { avisar } from "../../componentes/aviso.js";
import { ui } from "../../core/conexao_ui.js";
import { CORES } from "../../utils/cores.js";
import { enderecoCalibracao } from "../../utils/enderecos.js";

// A ordem dos pontos importa: a placa liga cada um a um canto do piso, nesta sequência (visao/homografia.py).
const imagem = document.getElementById("foto-calibracao");
const canvas = document.getElementById("area-calibrar");
const ctx = canvas.getContext("2d");
const passo = document.getElementById("passo-calibracao");
const itens = [...document.querySelectorAll("#passos-pontos li")];
const campoLargura = document.getElementById("largura");
const campoComprimento = document.getElementById("comprimento");
const retorno = document.getElementById("mesagem-calibracao");

let pontos = [];
let temImagem = false;

export function iniciarCalibracao() {
  temImagem = false;
  recomecar();
  imagem.onload = () => {
    temImagem = true;
    canvas.width = imagem.naturalWidth;
    canvas.height = imagem.naturalHeight;
    mostrar();
  };
  imagem.onerror = () => {
    temImagem = false;
    mostrar();
  };
  imagem.src = enderecoCalibracao();
}

function mostrar() {
  imagem.hidden = !temImagem;
  canvas.hidden = !temImagem;
  itens.forEach((li, i) => {
    li.classList.toggle("feito", i < pontos.length);
    if (temImagem && i === pontos.length) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
  passo.textContent = !temImagem ? "A câmera precisa estar ligada para calibrar" : pontos.length < 4 ? `Clique no ponto ${pontos.length + 1}: ${itens[pontos.length].textContent.toLowerCase()}` : "Agora informe as medidas e salve";

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!pontos.length) return;
  ctx.beginPath();
  pontos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (pontos.length === 4) {
    ctx.closePath();
    ctx.fillStyle = CORES.alerta + "2e";
    ctx.fill();
  }
  ctx.strokeStyle = CORES.alerta;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = "600 13px 'Hanken Grotesk', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  pontos.forEach(([x, y], i) => {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = CORES.alerta;
    ctx.fill();
    ctx.fillStyle = CORES.fundo;
    ctx.fillText(String(i + 1), x, y + 1);
  });
}

canvas.addEventListener("click", (e) => {
  if (pontos.length >= 4) return;
  const r = canvas.getBoundingClientRect();
  pontos.push([Math.round((e.clientX - r.left) * (canvas.width / r.width)), Math.round((e.clientY - r.top) * (canvas.height / r.height))]);
  retorno.textContent = "";
  mostrar();
  if (pontos.length === 4) campoLargura.focus();
});

/** Falso quando as linhas se cruzam: sinal de que os pontos foram marcados fora de ordem. */
function ordemCerta() {
  const giro = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const giros = pontos.map((p, i) => giro(p, pontos[(i + 1) % 4], pontos[(i + 2) % 4]));
  return giros.every((g) => g === 1);
}

document.getElementById("form-calibracao").addEventListener("submit", (e) => {
  e.preventDefault();
  const largura = Number(campoLargura.value);
  const comprimento = Number(campoComprimento.value);
  if (pontos.length < 4) {
    retorno.textContent = "Marque os quatro cantos na imagem primeiro";
    return;
  }
  if (!ordemCerta()) {
    retorno.textContent = "Os cantos ficaram fora de ordem. Recomece pelo fundo, à esquerda";
    return;
  }
  if (!(largura > 0) || !(comprimento > 0)) {
    retorno.textContent = "Informe a largura e o comprimento em metros";
    return;
  }
  retorno.textContent = "Salvando…";
  ui.send_message("dados_calibracao", { pontos_foto: pontos, largura, comprimento });
});

ui.on_message("dados_salvos", (dados) => {
  if (dados.sucesso) {
    avisar("Piso calibrado");
    navegarPara("tela3d");
  } else retorno.textContent = "Não foi possível salvar. Confira se o pendrive está conectado";
});

function recomecar() {
  pontos = [];
  campoLargura.value = "";
  campoComprimento.value = "";
  retorno.textContent = "";
  mostrar();
}
document.getElementById("limpar-calibracao").addEventListener("click", recomecar);
document.getElementById("voltar-calibracao").addEventListener("click", () => navegarPara("tela3d"));
