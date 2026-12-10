import { inserirDadosFoto, imagemAmpliada } from "./tela_galeria.js";

const overlayDeteccoes = document.getElementById("overlay-deteccoes");

// Fecha o modal de detalhes ao clicar no fundo escurecido (overlay).
document.getElementById("mostrar-dados-imagem").addEventListener("click", (e) => {
  if (e.target.id === "mostrar-dados-imagem") {
    overlayDeteccoes.innerHTML = "";
    document.getElementById("mostrar-dados-imagem").style.display = "none";
  }
});

export function renderizarDeteccoes(dado) {
  overlayDeteccoes.innerHTML = "";

   if (!dado.deteccoes_frame || dado.deteccoes_frame.length === 0) {
      inserirDadosFoto(dado);
      return;
    }

  const larguraImg = imagemAmpliada.naturalWidth || 640;
  const alturaImg = imagemAmpliada.naturalHeight || 480;
  const botoes = [];

  function selecionarOperario(indice) {
    botoes.forEach((btn, i) => {
      btn.classList.toggle("selecionado", i === indice);
    });
    inserirDadosFoto(dado.deteccoes_frame[indice], dado.timestamp);
  }

  dado.deteccoes_frame.forEach((deteccao, indice) => {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "box-operario";

    if (deteccao.tipo_infracao === "Operario seguro") {
      botao.classList.add("seguro");
    }

    aplicarPosicaoPercentual(botao, deteccao.box_pessoa, larguraImg, alturaImg);

    const [x1, y1, x2, y2] = deteccao.box_pessoa;
    const areaRelativa = ((x2 - x1) * (y2 - y1)) / (larguraImg * alturaImg);
    botao.style.zIndex = String(Math.max(1, Math.round((1 - areaRelativa) * 1000)));

    const etiqueta = document.createElement("span");
    etiqueta.className = "box-etiqueta";
    etiqueta.innerText = `#${indice + 1}`;
    botao.appendChild(etiqueta);

    botao.addEventListener("click", () => selecionarOperario(indice));

    overlayDeteccoes.appendChild(botao);
    botoes.push(botao);

    if (deteccao.box_capacete) {
      const boxCapacete = document.createElement("div");
      boxCapacete.className = "box-epi box-capacete";
      aplicarPosicaoPercentual(boxCapacete, deteccao.box_capacete, larguraImg, alturaImg);
      overlayDeteccoes.appendChild(boxCapacete);
    }

    if (deteccao.box_colete) {
      const boxColete = document.createElement("div");
      boxColete.className = "box-epi box-colete";
      aplicarPosicaoPercentual(boxColete, deteccao.box_colete, larguraImg, alturaImg);
      overlayDeteccoes.appendChild(boxColete);
    }
  });

  const indicePrincipal = dado.deteccoes_frame.findIndex((i) => i.principal);
  selecionarOperario(indicePrincipal >= 0 ? indicePrincipal : 0);
}

export function limparOverlay() {
   overlayDeteccoes.innerHTML = "";
}

function aplicarPosicaoPercentual(elemento, box, larguraImg, alturaImg) {
  const [x1, y1, x2, y2] = box;
  elemento.style.left = `${(x1 / larguraImg) * 100}%`;
  elemento.style.top = `${(y1 / alturaImg) * 100}%`;
  elemento.style.width = `${((x2 - x1) / larguraImg) * 100}%`;
  elemento.style.height = `${((y2 - y1) / alturaImg) * 100}%`; 
}