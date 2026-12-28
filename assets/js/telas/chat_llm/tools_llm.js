import { ui } from "../../core/conexao_ui.js";
import { exportarDadosCSV } from "../dashboard/exportar_csv.js";
import { exportarDadosPDF } from "../dashboard/exportar_pdf.js";
import { mostrarErroLLM } from "./llm.js";

// Chamadas para o modelo baixar os arquivos

ui.on_message("baixar_pdf", async () => {
    let dados = null;
    const resposta = await fetch("/dashboard_dados");

    if (!resposta.ok) {
        console.error("Erro ao carregar dados do banco:", `(HTTP ${resposta.status})`);
        return;
    }

    dados = await resposta.json();
    exportarDadosPDF(dados, mostrarErroLLM)
});

ui.on_message("baixar_csv", async () => {
    let dados = null;
    const resposta = await fetch("/dashboard_dados");

    if (!resposta.ok) {
        console.error("Erro ao carregar dados do banco:", `(HTTP ${resposta.status})`);
        return;
    }

    dados = await resposta.json();
    exportarDadosCSV(dados, mostrarErroLLM);
});