from arduino.app_utils import App
from arduino.app_bricks.video_objectdetection import VideoObjectDetection
from arduino.app_peripherals.camera import Camera

from visao.camera import CameraPausavel
from visao.detector import Deteccao
from visao.homografia import Homografia
from web.seguranca import Seguranca
from web.servidor import Servidor
from sistema.banco import Banco
from sistema.telemetria import Telemetria
from sistema import pendrive
import config

# ----- INICIA O MOTOR DE SEGURANÇA ------ #
seguranca = Seguranca(salt_salvo=config.SALT_SALVO, hash_salvo=config.HASH_SALVO)

# ----- INICIA O MOTOR DE TELEMETRIA ------ #
telemetria = Telemetria(caminho_pendrive=config.CAMINHO_PENDRIVE, verificar_pendrive=pendrive.verificar_pendrive)

# Mapeia os sensores de temperatura da CPU
telemetria.mapear_sensores_cpu()

# ----- INICIA O SERVIDOR DO SISTEMA ------ #
servidor = Servidor()

# ----- INICIA A CAMERA DE DETECÇÃO ------ #
camera = Camera(source=0, resolution=(640, 480), fps=10)
"""
    Essa linha: camera.first_connection_max_retries = 1 
    garante que a camera ira tentar se reconectar a placa
    apenas 1 vez, eliminando tempo necessario para executar
    as 10 tentativas padrão e cair no except e a clase
    CameraPausavel retornar None. Esse atributo é da 
    biblioteca base_camera que é importada dentro de 
    arduino.app_peripherals.camera
"""
camera.first_connection_max_retries = 1
camera_deteccao = CameraPausavel(camera=camera, log=servidor.enviar_log)

# ------ INSTANCIA O MOTOR DE HOMOGRAFIA ------ #
homografia = Homografia(
    caminho_pendrive=config.CAMINHO_PENDRIVE,
    verificar_pendrive=pendrive.verificar_pendrive
    )

# ------ INSTANCIA O BANCO DE OCORRÊNCIAS ------ #
banco = Banco(
    caminho_pendrive=config.CAMINHO_PENDRIVE,
    log=servidor.enviar_log,
    verificar_pendrive=pendrive.verificar_pendrive,
    )

# ------ INSTANCIA O MODELO DE DETCÇÃO (YOLO) ------ #
modelo_yolo = VideoObjectDetection(
    camera=camera_deteccao,
    debounce_sec=0,
    confidence=0.5,
    camera_preview=True,
)

# ------ INSTANCIA O MOTOR DE DETECÇÃO ------ #
deteccao = Deteccao(
    regiao_cabeca=config.CABECA,
    regiao_tronco=config.TRONCO,
    regiao_testa_operario=config.TESTA_OPERARIO,
    regiao_peito=config.PEITO,

    camera=camera_deteccao,
    modelo_deteccao=modelo_yolo,
    homografia=homografia,
    banco=banco,
    log=servidor.enviar_log,
    enviar_operarios_3d=servidor.enviar_operarios_3d,
    obter_area_risco=servidor.obter_area_risco
)


# Calibrar o ambiente 3D
homografia.carregar_calibracao()

# Conecta os objetos e rotas do sistema ao servidor
servidor.conectar_rotas(
    telemetria=telemetria, 
    homografia=homografia, 
    seguranca=seguranca, 
    detector=deteccao, 
    camera=camera_deteccao, 
    banco=banco)

App.run()