from collections.abc import Callable

class ChatLLM:
    def __init__(
            self, 
            llm, 
            enviar_resposta: Callable[[str, str], None],
            novo_campo: Callable[[], None],
            log: Callable[[str], None]
            ):
        
        self._llm = llm
        self._enviar_resposta = enviar_resposta
        self._novo_campo = novo_campo
        self._log = log

    def executar_inferencia(self, cliente, data):
        try:
            prompt = data.get("prompt", "").strip()
            self._novo_campo(cliente)
                
            for step in self._llm.chat_stream(prompt):
                self._enviar_resposta(step, cliente)

        except Exception as erro:
            mensagem = "[ERRO]: Falha na inferencia do modelo"
            self._log(mensagem)
            print(mensagem)
            print("[DETALHES]: ", erro)

    def executar_comando(self, _, data):
        try:
            comando = data.get("comando")
            if comando == "limpar":
                self._llm.stop_stream()
                self._llm.clear_memory()

            elif comando == "parar":
                self._llm.stop_stream()

        except Exception as erro:
            mensagem = "[ERRO]: Falha ao executar o comando"
            self._log(mensagem)
            print(mensagem)
            print("[DETALHES]: ", erro)