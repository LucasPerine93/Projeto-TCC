import secrets
import asyncio
from http.cookies import SimpleCookie
import inspect
import threading

from arduino.app_bricks.web_ui import WebUI
from fastapi import Cookie, Depends, HTTPException, Body
from fastapi.responses import Response, FileResponse

class Servidor:
    def __init__(self):
        
        self._box_risco = None

        self._ui = WebUI(use_tls=True)
        
        self._telemetria = None
        self._homografia = None
        self._seguranca = None
        self._detector = None
        self._camera = None
        self._banco = None
        self._chat_llm = None

        self._SALA_AUTENTICADOS = f"auth_{secrets.token_urlsafe(24)}"
        self._sessoes_ws: dict[str, str] = {}

        self._lock_ws = threading.Lock()

    def _calcular_area(self, _, data):
        self._box_risco = [data["x1"], data["y1"], data["x2"], data["y2"]]

    def _limpar_box_risco(self, *args):
        self._box_risco = None

    def obter_area_risco(self):
        return self._box_risco

    def enviar_frame_camera(self, frame: dict):
        self._ui.send_message("frame_camera", frame, room=self._SALA_AUTENTICADOS)

    def enviar_caixas(self, dados: dict):
        self._ui.send_message("caixas_inferencia", dados, room=self._SALA_AUTENTICADOS)

    def enviar_log(self, mensagem):
        self._ui.send_message("log_deteccao", mensagem, room=self._SALA_AUTENTICADOS)

    def _enviar_imagem_jpeg(self, nome_foto: str):
        caminho_imagem = self._banco.pegar_foto(nome_foto)
        if caminho_imagem is not None:
            return FileResponse(caminho_imagem, media_type="image/jpeg") # Envia a foto
        
        return "Foto não encontrada"

    def _alternar_pausa(self, cliente, data):
        senha = data.get("senha")

        aprovar = self._seguranca.validar_senha(senha)

        if aprovar:
            troca_estado = self._camera.alternar_pausa()
            if troca_estado is None:
                self._ui.send_message("estado_camera_erro", {}, room=cliente)
                return

            self._chat_llm.interromper_inferencia()
            self._ui.send_message("estado_camera_aprovado", {"estado": troca_estado}, room=self._SALA_AUTENTICADOS)
            
        else:
            self._ui.send_message("estado_camera_negada", {}, room=cliente)
            return

        estado = self._camera.retornar_estado_pausa()
        if estado:
            self.enviar_log("[SUCESSO]: Camera pausada")
        else:
            self.enviar_log("[SUCESSO]: Camera retomada")

    def _retornar_estado_camera(self, *args):
        self._ui.send_message("estado_camera", {"estado": self._camera.retornar_estado_pausa()}, self._SALA_AUTENTICADOS)

    def _salvar_calibracao(self, cliente, data):
        pontos_foto = data.get("pontos_foto")
        largura = data.get("largura")
        comprimento = data.get("comprimento")

        sucesso = None

        if self._homografia.salvar_calibracao(pontos_foto, largura, comprimento):
            self.enviar_log("[SUCESSO]: Pontos de configuração do 3D salvos")
            sucesso = True
        else:
            self.enviar_log("[ERRO]: Falha ao salvar pontos de configuração do 3D")
            sucesso = False
        self._ui.send_message("dados_salvos", {"sucesso": sucesso}, room=cliente)

    def _retornar_calibracao(self, cliente, _):
        calibracao = self._homografia.obter_calibracao()

        if calibracao is None:
            self.enviar_log("[AVISO]: Sem configurações salvas para o 3D")
            return

        self._ui.send_message("calibracao_3d", calibracao, room=cliente)


    def _pegar_imagem_bytes(self):
        imagemBytes = self._detector.capturar_imagem()
        if imagemBytes is None:
            return Response(status_code=503)

        return Response(content=imagemBytes, media_type="image/jpeg")

    def enviar_operarios_3d(self, lista_3d):
        self._ui.send_message("operarios_3d", lista_3d, room=self._SALA_AUTENTICADOS)

    def enviar_resposta_llm(self, resposta, cliente):
        self._ui.send_message("resposta", resposta, room=cliente)

    def criar_novo_campo_llm(self, cliente):
        self._ui.send_message("criar_novo_campo", {}, room=cliente)

    def enviar_erro_llm(self, erro_llm, cliente):
        self._ui.send_message("erro", erro_llm, room=cliente)

    def enviar_estado_inferencia(self, estado):
        self._ui.send_message("estado_inferencia", estado, room=self._SALA_AUTENTICADOS)

    def baixar_pdf(self):
        cliente_atual = self._chat_llm.cliente_atual()
        self._ui.send_message("baixar_pdf", {}, room=cliente_atual)

    def baixar_csv(self):
        cliente_atual = self._chat_llm.cliente_atual()
        self._ui.send_message("baixar_csv", {}, room=cliente_atual)

    def _executar_acao_sio(self, corrotina) -> None:
        loop = self._ui._server_loop
        if inspect.isawaitable(corrotina):
            if loop is not None and loop.is_running():
                agendar = asyncio.run_coroutine_threadsafe(corrotina, loop)
                agendar.result(timeout=2.0)

    def _ler_cookie(self, sid: str, nome_cookie: str) -> str | None:
        """
            O metodo 'get_environ' e outros metodos do python-socketio 
            são expostos no código do brick web_iu em self._ui.app
            somente assim podemos acessar por completo os 
            metodos da biblioteca
        """

        environ = self._ui.app.sio.get_environ(sid)
        if not environ:
            return None

        texto_cookies = environ.get("HTTP_COOKIE", "")
        if not texto_cookies:
            return None

        cookie_parser = SimpleCookie()
        cookie_parser.load(texto_cookies)
        item = cookie_parser.get(nome_cookie)

        return item.value if item else None

    def _ao_conectar(self, sid: str):
        token = self._ler_cookie(sid, "token_sessao")

        if not self._seguranca.validar_sessao(token):
            self._executar_acao_sio(self._ui.app.sio.disconnect(sid))
            return

        with self._lock_ws:
            self._sessoes_ws[sid] = token

        self._executar_acao_sio(self._ui.app.sio.enter_room(sid, self._SALA_AUTENTICADOS))

    def _ao_desconectar(self, sid: str) -> None:
        with self._lock_ws:
            self._sessoes_ws.pop(sid, None)

    def _conexao_valida(self, sid: str) -> bool:
        with self._lock_ws:
            token = self._sessoes_ws.get(sid)
            
            if self._seguranca.validar_sessao(token):
                return True

            self._sessoes_ws.pop(sid, None)

        self._executar_acao_sio(self._ui.app.sio.disconnect(sid))
        return False

    def _registrar_websocket_protegido(self, evento: str, funcao):
        def proteger(sid, dados):
            if not self._conexao_valida(sid):
                return
            return funcao(sid, dados)

        self._ui.on_message(evento, proteger)

    def _exigir_login(self, token_sessao: str | None = Cookie(default=None)):
        if not self._seguranca.validar_sessao(token_sessao):
            raise HTTPException(status_code=401, detail="Não autorizado")

    def _rota_verificar_sessao(self):
        return { "ok": True }

    def _rota_login(self, response: Response, dados: dict = Body(...)):
        if self._seguranca.validar_senha(dados.get("senha")):
            token = self._seguranca.criar_sessao()
            response.set_cookie(
                key="token_sessao",
                value=token,
                httponly=True,
                samesite="strict",
                secure=True
            )
            return { "ok": True }
        raise HTTPException(status_code=401, detail="Senha incorreta")

    def _rota_logout(self, response: Response, token_sessao: str | None = Cookie(default=None)):
        self._seguranca.encerrar_sessao(token_sessao)
        with self._lock_ws:
            sids_desta_secao = [
                sid for sid, tok in list(self._sessoes_ws.items())
                if tok == token_sessao
            ]

            for sid in sids_desta_secao:
                self._sessoes_ws.pop(sid, None)

        for sid in sids_desta_secao:
            self._executar_acao_sio(self._ui.app.sio.disconnect(sid))

        response.delete_cookie("token_sessao")
        return { "ok": True }

    def conectar_rotas(self, telemetria, homografia, seguranca, detector, camera, banco, chat_llm):
        self._telemetria = telemetria
        self._homografia = homografia
        self._seguranca = seguranca
        self._detector = detector
        self._camera = camera
        self._banco = banco
        self._chat_llm = chat_llm

        self._registrar_websockets()
        self._registrar_rotas_http()

    def _registrar_websockets(self):
        self._ui.on_connect(self._ao_conectar)
        self._ui.on_disconnect(self._ao_desconectar)

        self._registrar_websocket_protegido("area_marcada", self._calcular_area)
        self._registrar_websocket_protegido("limpar_box_risco", self._limpar_box_risco)
        self._registrar_websocket_protegido("dados_calibracao", self._salvar_calibracao)
        self._registrar_websocket_protegido("retornar_calibracao", self._retornar_calibracao)
        self._registrar_websocket_protegido("alternar_estado_camera", self._alternar_pausa)
        self._registrar_websocket_protegido("retornar_estado_camera", self._retornar_estado_camera)
        self._registrar_websocket_protegido("rodar_inferencia_llm", self._chat_llm.executar_inferencia)
        self._registrar_websocket_protegido("executar_comando_llm", self._chat_llm.executar_comando)

        self._registrar_websocket_protegido(
            "retornar_box_risco", lambda cliente, _ : 
            self._ui.send_message("box_risco", self._box_risco, room=cliente)
        )

    def _registrar_rotas_http(self):
        self._ui.app.add_api_route("/login", self._rota_login, methods=["POST"])
        self._ui.app.add_api_route("/logout", self._rota_logout, methods=["POST"])

        self._ui.app.add_api_route(
            "/verificar_login",
            self._rota_verificar_sessao,
            methods=["GET"],
            dependencies=[Depends(self._exigir_login)],
        )

        # O FastAPI entende que {nome_foto} recebe o nome do arquivo da foto
        self._ui.app.add_api_route(
            "/foto/{nome_foto}",
            self._enviar_imagem_jpeg,
            methods=["GET"],
            dependencies=[Depends(self._exigir_login)],
        )
        self._ui.app.add_api_route(
            "/listar_ocorrencias",
            self._banco.dados_ocorrencias,
            methods=["GET"],
            dependencies=[Depends(self._exigir_login)],
        )
        self._ui.app.add_api_route(
            "/foto_calibrar",
            self._pegar_imagem_bytes,
            methods=["GET"],
            dependencies=[Depends(self._exigir_login)],
        )
        self._ui.app.add_api_route(
            "/dashboard_dados",
            self._banco.calcular_dados_dashboard,
            methods=["GET"],
            dependencies=[Depends(self._exigir_login)],
        )
        self._ui.app.add_api_route(
            "/telemetria_placa",
            self._telemetria.coletar_telemetria,
            methods=["GET"],
            dependencies=[Depends(self._exigir_login)],
        )
        self._ui.app.add_api_route(
            "/excluir_ocorrencias",
            self._banco.excluir_ocorrencias,
            methods=["DELETE"],
            dependencies=[Depends(self._exigir_login)],
        )