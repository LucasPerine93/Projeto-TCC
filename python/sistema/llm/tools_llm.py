from collections.abc import Callable
from datetime import datetime
from arduino.app_bricks.llm import tool

class ToolsLLM:
    def __init__(
            self, 
            pegar_kpis: Callable[[], dict],
            baixar_pdf: Callable[[], None],
            baixar_csv: Callable[[], None]
        ):
        self._pegar_kpis = pegar_kpis
        self._baixar_pdf = baixar_pdf
        self._baixar_csv = baixar_csv

    def criar_tools(self):

        @tool
        def consultar_estatisticas() -> str:
            """Consulta quantidades, porcentagens e última ocorrência 
               para responder dúvidas em texto sobre o banco de dados. 
               NÃO use para baixar arquivos, PDF ou CSV."""

            dados_banco = self._pegar_kpis()

            if dados_banco.get("total_observacoes") == 0:
                return "Nenhum registro encontrado no banco de dados."
            
            total_observacoes = dados_banco.get("total_observacoes")
            tipos_observacoes = dados_banco.get("resumo_conformidade", {})
            percentual_infracoes = dados_banco.get("taxa_conformidade")

            eventos_recentes = dados_banco.get("eventos_recentes", [])
            ultimo_evento = eventos_recentes[0]
            data_ultimo_evento = ultimo_evento["timestamp"]

            return (
                f"Total de registros: {total_observacoes}\n"
                f"Contagem por tipo: {tipos_observacoes}\n"
                f"Porcentagens: {percentual_infracoes}\n"
                f"Último evento: {ultimo_evento["tipo_infracao"]} em {datetime.fromisoformat(data_ultimo_evento).strftime("%d/%m/%Y às %H:%M:%S")}"
            )

        @tool
        def baixar_pdf() -> str:
            """Inicia o download do relatório em arquivo PDF no navegador do usuário.
            Use quando pedirem para baixar, exportar, gerar ou salvar em PDF."""

            self._baixar_pdf()
            return "Download do PDF iniciado automaticamente no navegador."

        @tool
        def baixar_csv() -> str:
            """Inicia o download da planilha em arquivo CSV no navegador do usuário.
            Use quando pedirem para baixar, exportar, gerar ou salvar em CSV."""
            self._baixar_csv()
            return "Download do CSV iniciado automaticamente no navegador."
            

        return [consultar_estatisticas, baixar_pdf, baixar_csv]