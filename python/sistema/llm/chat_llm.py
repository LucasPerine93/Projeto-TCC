from collections.abc import Callable

class ChatLLM:
    def __init__(
            self, 
            llm, 
            enviar_resposta: Callable[[str, str], None],
            novo_campo: Callable[[str], None],
            estado_pausa_camera: Callable[[], bool],
            enviar_estado_inferencia: Callable[[bool], None],
            erro_llm: Callable[[str, str], None]
            ):
        
        self._llm = llm
        self._enviar_resposta = enviar_resposta
        self._novo_campo = novo_campo
        self._estado_camera = estado_pausa_camera
        self._enviar_estado_inferencia = enviar_estado_inferencia
        self._erro_llm = erro_llm
        self._cliente_atual = None

        self.__inferencia_rodando = False

    def executar_inferencia(self, cliente, data):
        # Se a camera está sendo executada
        if not self._estado_camera():
            mensagem = "A câmera ainda está ligada, desligue para utilizar o chat"
            self._erro_llm(mensagem, cliente)
            return

        if not self.__inferencia_rodando:
            try:
                self._cliente_atual = cliente
                self.__inferencia_rodando = True
                self._enviar_estado_inferencia(self.__inferencia_rodando)

                prompt = data.get("prompt", "").strip()
                self._novo_campo(cliente)
                    
                for step in self._llm.chat_stream(prompt):
                    self._enviar_resposta(step, cliente)
                    
                # Se não estiver pausada
                if not self._estado_camera():
                    mensagem = "A inferencia foi interrompida, a camera está ligada"
                    self._erro_llm(mensagem, cliente)
                    return


            except Exception as erro:

                mensagem = "Falha na inferencia do modelo"

                print("[ERRO]", mensagem)
                print("[DETALHES]: ", erro)
                self._erro_llm(mensagem, cliente)

            finally:
                self._cliente_atual = None
                self.__inferencia_rodando = False
                self._enviar_estado_inferencia(self.__inferencia_rodando)

        else:
            mensagem = "Uma resposta ja está sendo gerada, aguarde"
            self._erro_llm(mensagem, cliente)

    def executar_comando(self, cliente, data):
        try:
            comando = data.get("comando")
            if comando == "limpar":
                self._llm.stop_stream()
                self._llm.clear_memory()

            elif comando == "parar":
                self._llm.stop_stream()

        except Exception as erro:
            mensagem = "Falha ao executar o comando no chat"
            print("[ERRO]: ", mensagem)
            print("[DETALHES]: ", erro)

            self._erro_llm(mensagem, cliente)

    def interromper_inferencia(self):
        self._llm.stop_stream()

    def cliente_atual(self):
        return self._cliente_atual