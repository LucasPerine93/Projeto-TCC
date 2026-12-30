import { avisar } from "../../componentes/aviso.js";
import { caixaEpi, caixaPessoa, posicionar } from "../../utils/caixas.js";
import { hora, nomeDia, nomeTipo } from "../../utils/ocorrencias.js";
import { enderecoFoto } from "../../utils/enderecos.js";

// Janela de uma ocorrência: passa pelas fotos e mostra o que a câmera viu em cada pessoa.
const $ = (id) => document.getElementById(id);
const janela = $("mostrar-dados-imagem");
const imagem = $("foto-ampliada");
const camada = $("overlay-deteccoes");
const permissao = $("permissao-apagar");

let grupo = null;
let indice = 0;
let aoMudar = () => {};

export function abrirOcorrencia(g, depois = () => {}) {
  grupo = g;
  indice = 0;
  aoMudar = depois;
  mostrar();
  if (!janela.open) janela.showModal();
}

function mostrar() {
  const foto = grupo.fotos[indice];
  const ms = new Date(foto.timestamp).getTime();
  $("tipo-infracao").textContent = nomeTipo(grupo.tipo);
  $("data-infracao").textContent = `${nomeDia(ms)}, ${new Date(ms).toLocaleTimeString("pt-BR")}`;
  $("fotos-grupo").hidden = grupo.fotos.length < 2;
  $("foto-conta").textContent = `Foto ${indice + 1} de ${grupo.fotos.length}`;
  $("foto-anterior").disabled = indice === 0;
  $("foto-seguinte").disabled = indice === grupo.fotos.length - 1;
  permissao.hidden = true;
  $("botao-deletar-foto").hidden = false;
  camada.replaceChildren();
  imagem.onload = () => desenharPessoas(foto);
  imagem.src = enderecoFoto(foto.caminho_foto);
}

function desenharPessoas(foto) {
  const pessoas = foto.deteccoes_frame ?? [];
  if (!pessoas.length) {
    escolher(foto, 0, 1);
    return;
  }
  const [l, a] = [imagem.naturalWidth || 640, imagem.naturalHeight || 480];
  const botoes = pessoas.map((p, i) => {
    const botao = caixaPessoa(p, "button");
    botao.type = "button";
    botao.setAttribute("aria-label", `Pessoa ${i + 1}: ${nomeTipo(p.tipo_infracao)}`);
    posicionar(botao, p.box_pessoa, l, a);
    // A pessoa menor fica por cima, para dar para clicar nela.
    const [x1, y1, x2, y2] = p.box_pessoa;
    botao.style.zIndex = String(Math.round(1000 - ((x2 - x1) * (y2 - y1) * 1000) / (l * a)));
    botao.addEventListener("click", () => marcar(i));
    return botao;
  });
  const epis = pessoas.flatMap((p) => [p.box_capacete, p.box_colete].filter(Boolean)).map((box) => {
    const c = caixaEpi();
    posicionar(c, box, l, a);
    return c;
  });
  const marcar = (i) => {
    botoes.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    escolher(pessoas[i], i, pessoas.length);
  };
  camada.replaceChildren(...epis, ...botoes);
  marcar(Math.max(0, pessoas.findIndex((p) => p.principal)));
}

function escolher(p, i, total) {
  $("pessoa-escolhida").textContent = total > 1 ? `Pessoa ${i + 1} de ${total}: ${nomeTipo(p.tipo_infracao).toLowerCase()}. Clique em outra na foto para ver.` : "Quanto a câmera confia no que achou.";
  const linhas = [["Pessoa", p.conf_pessoa], ["Capacete", p.conf_capacete], ["Colete", p.conf_colete]].map(([nome, v]) => {
    const div = document.createElement("div");
    const dt = document.createElement("dt");
    const dd = document.createElement("dd");
    dt.textContent = nome;
    div.append(dt, dd);
    if (v == null || Number.isNaN(Number(v))) {
      dd.textContent = "não achou";
      dd.className = "ruim";
    } else {
      const pc = Math.round(v * 100);
      dd.textContent = `${pc}%`;
      const barra = document.createElement("meter");
      Object.assign(barra, { min: 0, max: 100, value: pc });
      barra.setAttribute("aria-hidden", "true");
      div.append(barra);
    }
    return div;
  });
  $("lista-confianca").replaceChildren(...linhas);
}

function andar(passo) {
  const novo = indice + passo;
  if (!grupo || novo < 0 || novo >= grupo.fotos.length) return;
  indice = novo;
  mostrar();
}
$("foto-anterior").addEventListener("click", () => andar(-1));
$("foto-seguinte").addEventListener("click", () => andar(1));
janela.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") andar(-1);
  if (e.key === "ArrowRight") andar(1);
});
$("fechar-dados-imagem").addEventListener("click", () => janela.close());
janela.addEventListener("click", (e) => e.target === janela && janela.close());

$("botao-deletar-foto").addEventListener("click", () => {
  permissao.hidden = false;
  $("botao-deletar-foto").hidden = true;
  $("botao-cancelar").focus();
});
$("botao-cancelar").addEventListener("click", () => {
  permissao.hidden = true;
  $("botao-deletar-foto").hidden = false;
});
$("botao-apagar").addEventListener("click", async () => {
  const foto = grupo.fotos[indice];
  try {
    const resposta = await fetch(`/excluir_ocorrencias?imagem_deletar=${encodeURIComponent(foto.caminho_foto)}&id=${foto.id}`, { method: "DELETE" });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    avisar("Foto apagada");
    grupo.fotos.splice(indice, 1);
    if (grupo.fotos.length) {
      indice = Math.min(indice, grupo.fotos.length - 1);
      mostrar();
    } else janela.close();
    aoMudar();
  } catch (erro) {
    console.error("Falha ao apagar:", erro);
    avisar("Não foi possível apagar a foto");
  }
});
