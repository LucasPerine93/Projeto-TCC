// Caixas de detecção por cima de uma imagem de 640 x 480. Usadas ao vivo e nas fotos.
import { nivelTipo } from "./ocorrencias.js";

export function posicionar(elemento, [x1, y1, x2, y2], largura = 640, altura = 480) {
  elemento.style.left = `${(x1 / largura) * 100}%`;
  elemento.style.top = `${(y1 / altura) * 100}%`;
  elemento.style.width = `${((x2 - x1) / largura) * 100}%`;
  elemento.style.height = `${((y2 - y1) / altura) * 100}%`;
}

/** O que escrever em cima da pessoa. Quem está certo não leva texto: a cor fica para o problema. */
export function textoPessoa(op) {
  if (op.tipo_infracao === "Operario seguro") return "";
  const falta = [!op.box_capacete && "sem capacete", !op.box_colete && "sem colete"].filter(Boolean).join(" e ");
  return op.tipo_infracao === "Operario na area de risco" ? `área de risco${falta ? `, ${falta}` : ""}` : falta;
}

export function caixaPessoa(op, tag = "div") {
  const caixa = document.createElement(tag);
  caixa.className = `caixa caixa-${nivelTipo(op.tipo_infracao)}`;
  const texto = textoPessoa(op);
  if (texto) {
    const rotulo = document.createElement("span");
    // Perto do topo, o texto entra na caixa; perto da direita, cresce para a esquerda.
    rotulo.className = `caixa-texto${op.box_pessoa[1] < 28 ? " dentro" : ""}${op.box_pessoa[0] > 400 ? " direita" : ""}`;
    rotulo.textContent = texto;
    caixa.append(rotulo);
  }
  return caixa;
}
export function caixaEpi() {
  const caixa = document.createElement("div");
  caixa.className = "caixa caixa-epi";
  return caixa;
}
