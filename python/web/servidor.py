from arduino.app_bricks.web_ui import WebUI
from fastapi.responses import Response, FileResponse

from sistema import banco
from sistema import telemetria
from web import seguranca
from visao import camera
from visao import detector
from visao import homografia

box_risco = None
risco = False

ui = WebUI()

def calcular_area(_, data):
    global box_risco, risco
    box_risco = [data["x1"], data["y1"], data["x2"], data["y2"]]
    risco = True

def limpar_box_risco(*args):
    global box_risco, risco
    box_risco = None
    risco = False

def verificar_senha(cliente, data):
    senha = data.get("senha")

    """ room=cliente direciona a ação apenas
        para o cliente que a executou, evitando
        que outro usuario na tela de login tenha
        a interface desbloqueada """
    acesso = seguranca.validar_senha(senha)
    
    if acesso == True: 
        ui.send_message("liberado", {}, room=cliente)

    else:
        ui.send_message("rejeitado", {}, room=cliente)

def enviar_log(mensagem):
    ui.send_message("log_deteccao", mensagem)

def enviar_imagem_jpeg():
    caminho_imagem = retornar_caminho_imagem()
    if caminho_imagem is not None:
        return FileResponse(caminho_imagem, media_type="image/jpeg") # Envia a foto
    
    return "Foto não encontrada"

def alternar_pausa(cliente, data):
    senha = data.get("senha")

    aprovar = seguranca.validar_senha(senha)

    if aprovar:
        troca_estado = camera.camera_deteccao.alternar_pausa()
        if troca_estado is None:
            ui.send_message("estado_camera_erro", {}, room=cliente)
            return
        
        ui.send_message("estado_camera_aprovado", {"estado": troca_estado})
        
    else:
        ui.send_message("estado_camera_negada", {}, room=cliente)
        return

    estado = camera.camera_deteccao.pausada
    if estado:
        enviar_log("[SUCESSO]: Camera pausada")
    else:
        enviar_log("[SUCESSO]: Camera retomada")

def retornar_estado_camera(*args):
    ui.send_message("estado_camera", {"estado": camera.camera_deteccao.pausada})

def salvar_calibracao(cliente, data):
    pontos_foto = data.get("pontos_foto")
    largura = data.get("largura")
    comprimento = data.get("comprimento")

    sucesso = None

    if homografia.salvar_calibracao(pontos_foto, largura, comprimento):
        enviar_log("[SUCESSO]: Pontos de configuração do 3D salvos")
        sucesso = True
    else:
        enviar_log("[ERRO]: Falha ao salvar pontos de configuração do 3D")
        sucesso = False
    ui.send_message("dados_salvos", {"sucesso": sucesso}, room=cliente)

def retornar_calibracao(*args):
    calibracao = obter_calibracao()

    if calibracao is None:
        enviar_log("[AVISO]: Sem configurações salvas para o 3D")
        return

    ui.send_message("calibracao_3d", calibracao)


def pegar_imagem_bytes():
    imagemBytes = detector.capturar_imagem()
    if imagemBytes is None:
        return Response(status_code=503)

    return Response(content=imagemBytes, media_type="image/jpeg")

def enviar_operarios_3d(lista_3d):
    ui.send_message("operarios_3d", lista_3d)

ui.on_message("senha", verificar_senha)
ui.on_message("area_marcada", calcular_area)
ui.on_message("limpar_box_risco", limpar_box_risco)
ui.on_message("retornar_box_risco", lambda *args : ui.send_message("box_risco", box_risco))
ui.on_message("dados_calibracao", salvar_calibracao)
ui.on_message("retornar_calibracao", retornar_calibracao)
ui.on_message("alternar_estado_camera", alternar_pausa)
ui.on_message("retornar_estado_camera", retornar_estado_camera)

# O FastAPI entende que {nome_foto} recebe o nome do arquivo da foto
ui.expose_api("GET", "/foto/{nome_foto}", banco.pegar_foto)
ui.expose_api("GET", "/listar_ocorrencias", banco.dados_ocorrencias)
ui.expose_api("GET", "/foto_calibrar", pegar_imagem_bytes)
ui.expose_api("GET", "/dashboard_dados", banco.calcular_dados_dashboard)
ui.expose_api("GET", "/telemetria_placa", telemetria.coletar_telemetria)
ui.expose_api("DELETE", "/excluir_ocorrencias", banco.excluir_ocorrencias)