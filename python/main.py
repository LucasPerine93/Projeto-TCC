from arduino.app_utils import App
from arduino.app_peripherals.camera import Camera

from visao.camera import CameraPausavel
from visao import detector
from visao.homografia import Homografia
from web import seguranca
from web import servidor
from sistema.banco import Banco
from sistema import telemetria
from sistema import pendrive
import config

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




# Calibrar o ambiente 3D
homografia.carregar_calibracao()

# Mapeia os sensores de temperatura da CPU
telemetria.mapear_sensores_cpu()

App.run()