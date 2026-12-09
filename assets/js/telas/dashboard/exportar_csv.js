import { formatarDataHora } from "../../utils/formatarDataHora.js";
const mensagemDashboard = document.getElementById("mensagem-dashboard");

export function exportarDadosCSV(dados) {
    if (!dados || dados.total_observacoes === 0) {
      mensagemDashboard.innerText = "Sem dados no banco";
      setTimeout(() => {
          mensagemDashboard.innerText = "";
      }, 2000);
      return;
    }
    const linhas = [];

    // KPIs
    linhas.push("Indicador;Valor");
    linhas.push(`Total de Observações;${dados.total_observacoes}`);
    linhas.push(`Tipos de Infração;${Object.keys(dados.resumo_conformidade).join(", ")}`);
    
    const tiposInfra = Object.keys(dados.resumo_conformidade);
    tiposInfra.sort((a, b) => dados.resumo_conformidade[b] - dados.resumo_conformidade[a]);
    const maisComum = tiposInfra[0];
    linhas.push(`Número de Tipos de Infração;${tiposInfra.length}`);
    linhas.push(`Infração Mais Comum;${maisComum}`);
    
    linhas.push(`Última Ocorrência;${formatarDataHora(dados.eventos_recentes[0].timestamp)}`);

    // Espaço de separação
    linhas.push("");

    // Ocorrencias 
    linhas.push("Data;Infração;Pos. X;Pos. Y;Conf. Pessoa");
    dados.eventos_recentes.forEach((evento) => {
        const linha = [
            formatarDataHora(evento.timestamp), 
            evento.tipo_infracao, 
            evento.posicao_x.toFixed(1), 
            evento.posicao_y.toFixed(1), 
            evento.conf_pessoa.toFixed(2)
        ].join(";");
        linhas.push(linha);
    });

    const csv = linhas.join("\n");

    baixarCSV(csv);
}

function baixarCSV(conteudo) {
    const blob = new Blob(["\uFEFF" + conteudo], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "dados_dashboard.csv";
    document.body.appendChild(link);
    link.click();

    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}