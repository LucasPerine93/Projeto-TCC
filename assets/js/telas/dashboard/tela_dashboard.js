import { formatarDataHora } from "../../utils/formatarDataHora.js";
import { exportarDadosCSV } from "./exportar_csv.js";
import { exportarDadosPDF } from "./exportar_pdf.js";

// Guarda a instância do gráfico para poder destruí-la antes de recriar.
let graficoConformidade = null;
let dados = null;

const botaoExportar = document.getElementById("exportar");
const botaoExportarCSV = document.getElementById("exportar-csv");
const botaoExportarPDF = document.getElementById("exportar-pdf");
const botaoCancelarExportar = document.getElementById("cancelar-exportar");
const botaoAtualizarPainel = document.getElementById("botao-atualizar-painel");
const mensagemDashboard = document.getElementById("mensagem-dashboard");

export async function carregarDashboard() {
  dados = null;
  const resposta = await fetch("/dashboard_dados");

  if (!resposta.ok) {
    console.error("Erro ao carregar dashboard:", `(HTTP ${resposta.status})`);

    document.getElementById("kpi-total").innerText = "--";
    document.getElementById("kpi-tipos").innerText = "--";
    document.getElementById("kpi-comum").innerText = "--";
    document.getElementById("kpi-ultima").innerText = "--";
    return;
  }
  dados = await resposta.json();

  atualizarKPIs(dados);
  renderizarGraficos(dados);
  renderizarTabela(dados);
}

function atualizarKPIs(dados) {
  if (dados.total_observacoes === 0) {
    document.getElementById("kpi-total").innerText = "--";
    document.getElementById("kpi-tipos").innerText = "--";
    document.getElementById("kpi-comum").innerText = "--";
    document.getElementById("kpi-ultima").innerText = "--";
    return;
  }

  const tiposInfra = Object.keys(dados.resumo_conformidade);
  document.getElementById("kpi-total").innerText = dados.total_observacoes;
  document.getElementById("kpi-tipos").innerText = tiposInfra.length;

  tiposInfra.sort((a, b) => dados.resumo_conformidade[b] - dados.resumo_conformidade[a]);
  const maisComum = tiposInfra[0];

  document.getElementById("kpi-comum").innerText = maisComum;
  document.getElementById("kpi-comum").title = `${dados.resumo_conformidade[maisComum]} ocorrências`;

  // Última ocorrência registrada (eventos_recentes vem ordenado por id DESC).
  const ultima = dados.eventos_recentes[0];
  document.getElementById("kpi-ultima").innerText = formatarDataHora(ultima.timestamp);
}

function renderizarGraficos(dados) {
  const rotulos = Object.keys(dados.resumo_conformidade);
  const valores = Object.values(dados.resumo_conformidade);

  if (graficoConformidade) {
    graficoConformidade.destroy();
  }

  graficoConformidade = new Chart(
    document.getElementById("grafico-conformidade"),
    {
      type: "doughnut",
      data: {
        labels: rotulos,
        datasets: [
          {
            data: valores,
            backgroundColor: [
              "#38bdf8",
              "#f87171",
              "#fbbf24",
              "#4ade80",
              "#a78bfa",
              "#fb923c",
            ],
            borderColor: "rgba(13, 23, 42, 0.9)",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: "#e2e8f0" },
          },
        },
      },
    },
  );
}

function renderizarTabela(dados) {
  const corpoTabela = document.getElementById("tabela-eventos-corpo");
  corpoTabela.innerHTML = "";

  dados.eventos_recentes.forEach((evento) => {
    const linha = document.createElement("tr");

    const dataFormatada = formatarDataHora(evento.timestamp);

    linha.innerHTML = `
      <td>${dataFormatada}</td>
      <td>${evento.tipo_infracao}</td>
      <td>${evento.posicao_x.toFixed(1)}</td>
      <td>${evento.posicao_y.toFixed(1)}</td>
      <td>${evento.conf_pessoa.toFixed(2)}</td>
    `;

    corpoTabela.appendChild(linha);
  });
}

botaoAtualizarPainel.addEventListener("click", carregarDashboard);

botaoExportar.addEventListener("click", () => {
  document.getElementById("modos-exportacao").style.display = "block";
});

botaoExportarCSV.addEventListener("click", () => {
  document.getElementById("modos-exportacao").style.display = "none";
  mensagemDashboard.innerText = "Exportando dados em CSV";
  setTimeout(() => {
      mensagemDashboard.innerText = "";
  }, 2000);

  exportarDadosCSV(dados);
});

botaoExportarPDF.addEventListener("click", () => {
  document.getElementById("modos-exportacao").style.display = "none";
  mensagemDashboard.innerText = "Exportando dados em PDF";
  setTimeout(() => {
      mensagemDashboard.innerText = "";
  }, 2000);

  exportarDadosPDF(dados, graficoConformidade);
});

botaoCancelarExportar.addEventListener("click", () => {
  document.getElementById("modos-exportacao").style.display = "none";

  mensagemDashboard.innerText = "Exportação cancelada";
  setTimeout(() => {
      mensagemDashboard.innerText = "";
  }, 2000);
});