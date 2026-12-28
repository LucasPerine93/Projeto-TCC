import { formatarDataHora } from "../../utils/formatarDataHora.js";
import { CORES, CORES_INFRACAO } from "../../utils/cores.js";

export function exportarDadosPDF(dados, mensagemErro) {
    if (!dados || dados.total_observacoes === 0) {
      mensagemErro.innerText = "Sem dados no banco";
      setTimeout(() => {
          mensagemErro.innerText = "";
      }, 2000);
      return;
    }

    const grafico = renderizarGraficos(dados);
    if (!grafico) {
        mensagemErro.innerText = "O gráfico não foi gerado";
        setTimeout(() => {
            mensagemErro.innerText = "";
        }, 2000);
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4"});

    doc.setFontSize(16);
    doc.text("Relatório de Conformidade de EPIs", 14, 18);
    doc.setFontSize(12);
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 14, 25);

    const tiposInfra = Object.keys(dados.resumo_conformidade);
    tiposInfra.sort((a, b) => dados.resumo_conformidade[b] - dados.resumo_conformidade[a]);
    const maisComum = tiposInfra[0];

    const KPIs = [
        ["Total de Observações", dados.total_observacoes],
        ["Tipos de Infração", Object.keys(dados.resumo_conformidade).join(", ")],
        ["Número de Tipos de Infração", tiposInfra.length],
        ["Infração Mais Comum", maisComum],
        ["Última Ocorrência", formatarDataHora(dados.eventos_recentes[0].timestamp)]
    ];

    doc.autoTable({ startY: 32, head: [["Indicador", "Valor"]], body: KPIs, headStyles: { fillColor: CORES.fundo }});

    const yGrafico = doc.lastAutoTable.finalY + 10;

    if (grafico) {
      const imagemGrafico = grafico.toBase64Image();
      grafico.destroy();
    
      doc.addImage(imagemGrafico, "PNG", 65, yGrafico, 80, 80);
    }
    
    const yTabela = yGrafico + 80 + 10;

    const linhas = [];
    dados.eventos_recentes.forEach((evento) => {
        const linha = [
            formatarDataHora(evento.timestamp), 
            evento.tipo_infracao, 
            evento.posicao_x.toFixed(1), 
            evento.posicao_y.toFixed(1), 
            evento.conf_pessoa.toFixed(2)
        ];
        linhas.push(linha);
    });

    doc.autoTable({startY: yTabela, head:[["Data", "Infração", "Pos. X", "Pos. Y", "Conf. Pessoa"]], body: linhas, headStyles: { fillColor: CORES.fundo }});
    doc.save("relatorio_dashboard.pdf");
}

function renderizarGraficos(dados) {
  const rotulos = Object.keys(dados.resumo_conformidade);
  const valores = Object.values(dados.resumo_conformidade);
  const canvasTemp = document.createElement("canvas");
  canvasTemp.width = 500;
  canvasTemp.height = 500;

  const grafico = new Chart(
    canvasTemp,
    {
      type: "doughnut",
      data: {
        labels: rotulos,
        datasets: [
          {
            data: valores,
            backgroundColor: rotulos.map((rotulo) => CORES_INFRACAO[rotulo] ?? CORES.texto),
            borderColor: CORES.superficie,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: 1,
        plugins: {
          legend: {
            position: "bottom",
            labels: { color: CORES.fundo },
          },
        },
      },
    },
  );

  return grafico
}