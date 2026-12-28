import { formatarDataHora } from "../../utils/formatarDataHora.js"
import { formatarCoord } from "../../utils/formatarCoord.js";

import { renderizarDeteccoes, limparOverlay } from "./overlay_deteccoes.js";

const galeriaFotos = document.getElementById("galeria-fotos");
const botaoAtualizarFotos = document.getElementById("botao-atualizar");
const botaoFecharImagemAmpliada = document.getElementById("fechar-dados-imagem");
export const imagemAmpliada = document.getElementById("foto-ampliada");
const botaoDeletar = document.getElementById("botao-deletar-foto");
const botaoConfirmaApagar = document.getElementById("botao-apagar");
const botaoCancelaApagar = document.getElementById("botao-cancelar");
const mensagemStatusApagar = document.getElementById("mensagem-status-apagar");

let fotoSelecionada = null;
let timerGaleria = null;

export async function carregarFotos() {
  const resposta = await fetch("/listar_ocorrencias");

  if (!resposta.ok) {
    // Mantém a mensagem de "galeria vazia" visível em caso de falha.
    galeriaFotos.innerHTML = "";
    return;
  }
  const dadosFoto = await resposta.json();
  filtrarDados(dadosFoto);
}

function filtrarDados(dadosFoto) {
  //Limpa a galeria para as fotos atualizadas aparecerem
  galeriaFotos.innerHTML = "";
  
  dadosFoto.forEach((dado) => {

    // Cartão moderno (mesmo padrão visual do painel analítico).
    const card = document.createElement("figure");
    card.className = "foto-card";

    // Selo com ícone SVG no canto do cartão.
    const badge = document.createElement("span");
    badge.className = "foto-card-badge";
    badge.innerHTML = '<svg class="ic" aria-hidden="true"><use href="icones.svg#camera" /></svg>';

    const foto = document.createElement("img");
    foto.src = `/foto/${dado.caminho_foto}`;
    foto.alt = `Evidência: ${dado.tipo_infracao}`;
    foto.loading = "lazy";

    // Rodapé com o tipo de infração e a data/hora do registro.
    const info = document.createElement("figcaption");
    info.className = "foto-card-info";

    const tipo = document.createElement("span");
    tipo.className = "foto-card-tipo";
    tipo.innerText = dado.tipo_infracao;

    const data = document.createElement("span");
    data.className = "foto-card-data";
    data.innerText = `#${dado.id} · ${formatarDataHora(dado.timestamp)}`;

    info.appendChild(tipo);
    info.appendChild(data);

    card.appendChild(badge);
    card.appendChild(foto);
    card.appendChild(info);

    // Abre o modal de detalhes ao clicar em qualquer parte do cartão.
    card.addEventListener("click", () => {
      mostrarDetalhesFoto(dado);
    });

    galeriaFotos.appendChild(card);
  });
}

function mostrarDetalhesFoto(dado) {
  fotoSelecionada = dado;
  imagemAmpliada.onload = () => renderizarDeteccoes(dado);
  imagemAmpliada.src = `/foto/${dado.caminho_foto}`;

  // Caso a imagem esteja em cache
  if (imagemAmpliada.complete && imagemAmpliada.naturalWidth > 0) { 
    renderizarDeteccoes(dado); 
  }
}

export function inserirDadosFoto(dado, timestamp = dado.timestamp) {
  const dataFormatada = formatarDataHora(timestamp);
  document.getElementById("data-infracao").innerText = dataFormatada;

  document.getElementById("tipo-infracao").innerText = dado.tipo_infracao;
  document.getElementById("tipo-infracao").classList.toggle("status-seguro", dado.tipo_infracao === "Operario seguro");

  const posX = (dado.box_pessoa[0] + dado.box_pessoa[2]) / 2;
  const posY = (dado.box_pessoa[1] + dado.box_pessoa[3]) / 2;

  document.getElementById("posicaox-infracao").innerText = formatarCoord(posX);
  document.getElementById("posicaoy-infracao").innerText = formatarCoord(posY);

  aplicarBarraConfianca("confiancap-infracao", "barra-conf-pessoa", dado.conf_pessoa);
  aplicarBarraConfianca("confiancacp-infracao", "barra-conf-capacete", dado.conf_capacete);
  aplicarBarraConfianca("confiancacl-infracao", "barra-conf-colete", dado.conf_colete);

  document.getElementById("mostrar-dados-imagem").style.display = "block";
}

function aplicarBarraConfianca(idValor, idBarra, valor) {
  const rotulo = document.getElementById(idValor);
  const barra = document.getElementById(idBarra);
  if (!rotulo || !barra) return;

  if (valor === null || valor === undefined || isNaN(valor)) {
    rotulo.innerText = "--";
    barra.style.width = "0%";
    barra.className = "conf-trilha-barra"; // ou limpa as classes
    return;
  }

  const porcentagem = Math.round(valor * 100);
  rotulo.innerText = `${porcentagem}%`;
  barra.style.width = `${porcentagem}%`;

  barra.classList.remove("conf-alta", "conf-media", "conf-baixa");
  if (porcentagem >= 75) {
    barra.classList.add("conf-alta");
  } else if (porcentagem >= 50) {
    barra.classList.add("conf-media");
  } else {
    barra.classList.add("conf-baixa");
  }
}

async function deletarFoto(dado) {
  
  /*
  No FastAPI, parâmetros de funções em 
  rotas sem chaves no caminho são recebidos
  como Query Parameters (parâmetros de 
  URL com /rota?chave=valor&chave2=valor2).
  */

  const nome_foto = dado.caminho_foto;
  const id = dado.id;

  const url = `/excluir_ocorrencias?imagem_deletar=${nome_foto}&id=${id}`;
  const resposta = await fetch(url, {
    method: "DELETE"
  });

  if (resposta.ok) {
    document.getElementById("permissao-apagar").style.display = "none";
    document.getElementById("mostrar-dados-imagem").style.display = "none";

    fotoSelecionada = null;
    carregarFotos();

    mensagemStatusApagar.className = "status-sucesso";
    mensagemStatusApagar.innerHTML = `
      <svg class="ic ic-status" aria-hidden="true"><use href="icones.svg#confere" /></svg>
      <span>Imagem apagada com sucesso</span>
    `;

    limparMensagem();

  }
  else {
    mensagemStatusApagar.className = "status-erro";
    mensagemStatusApagar.innerHTML = `
      <svg class="ic ic-status" aria-hidden="true"><use href="icones.svg#x" /></svg>
      <span>Erro ao tentar apagar a imagem</span>
    `;
    document.getElementById("permissao-apagar").style.display = "none";
    document.getElementById("mostrar-dados-imagem").style.display = "none";

    limparMensagem();
  }
}

function limparMensagem() {
  if (timerGaleria) {
    clearTimeout(timerGaleria);
  }

  timerGaleria = setTimeout(() => {
    mensagemStatusApagar.innerHTML = "";
    mensagemStatusApagar.className = "";
  }, 2500);
}

botaoDeletar.addEventListener("click", () => {
  document.getElementById("permissao-apagar").style.display = "block";
});

botaoConfirmaApagar.addEventListener("click", () => {
  if (fotoSelecionada) {
    deletarFoto(fotoSelecionada);
  }
});

botaoCancelaApagar.addEventListener("click", () => {
  document.getElementById("permissao-apagar").style.display = "none";
  document.getElementById("mostrar-dados-imagem").style.display = "none";
});

botaoFecharImagemAmpliada.addEventListener("click", () => {
  limparOverlay();
  document.getElementById("mostrar-dados-imagem").style.display = "none";
  document.getElementById("permissao-apagar").style.display = "none";

  fotoSelecionada = null;
});

botaoAtualizarFotos.addEventListener("click", carregarFotos);