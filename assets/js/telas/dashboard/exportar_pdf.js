import { formatarDataHora } from "../../utils/formatarDataHora.js";
import { CORES } from "../../utils/cores.js";
const mensagemDashboard = document.getElementById("mensagem-dashboard");

export function exportarDadosPDF(dados, grafico) {
    if (!dados || dados.total_observacoes === 0) {
      mensagemDashboard.innerText = "Sem dados no banco";
      setTimeout(() => {
          mensagemDashboard.innerText = "";
      }, 2000);
      return;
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
      grafico.options.plugins.legend.labels.color = CORES.fundo;
      grafico.update("none");
      const imagemGrafico = grafico.toBase64Image();
      grafico.options.plugins.legend.labels.color = CORES.texto;
      grafico.update("none");
    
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