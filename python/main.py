import os
import time
import sys
import threading

from arduino.app_peripherals.camera.errors import CameraError
from arduino.app_utils import App
from arduino.app_peripherals.camera import Camera
from arduino.app_bricks.llm import LargeLanguageModel

from visao.camera.controle_camera import CameraPausavel
from visao.camera.wrapper_yolo import ModeloYoloNCNN
from visao.camera.detector import Deteccao
from visao.homografia import Homografia
from web.seguranca import Seguranca
from web.servidor import Servidor
from sistema.banco import Banco
from sistema.telemetria import Telemetria
from sistema.llm.chat_llm import ChatLLM
from sistema.llm.tools_llm import ToolsLLM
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
"""
    Essa linha: camera.first_connection_max_retries = 2 
    garante que a camera ira tentar se reconectar a placa
    apenas 2 vezes, eliminando tempo necessario para executar
    as 10 tentativas padrão e cair no except e a clase
    CameraPausavel retornar None. Esse atributo é da 
    biblioteca base_camera que é importada dentro de 
    arduino.app_peripherals.camera
"""

try:
    camera = Camera(source=0, resolution=(640, 480), fps=15)
    camera.first_connection_max_retries = 2
    camera_deteccao = CameraPausavel(camera=camera, log=servidor.enviar_log)
    
except CameraError as erro:
    print("[ERRO]: Não foi possivel acessar a câmera")
    print("[DETALHES]: ", erro)
    sys.exit(1)

"""
    Usar código 1 de saida em contêineres Docker deixa 
    explicito ao orquestrador que houve uma falha de 
    hardware, com isso o container é encerrado corretamente
"""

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
base_dir = os.path.dirname(os.path.abspath(__file__))
caminho_bin = os.path.join(base_dir, 'modelo_yolo', 'epis_yolo11s_320.ncnn.bin')
caminho_param = os.path.join(base_dir, 'modelo_yolo', 'epis_yolo11s_320.ncnn.param')

try:
    modelo_yolo = ModeloYoloNCNN(
        caminho_bin=caminho_bin,
        caminho_param=caminho_param,
        classes=("person", "helmet", "vest"),
        tamanho_entrada=320,
        confianca=0.62,
        limiar_nms=0.45,
        num_threads=3
    )
except RuntimeError as erro:
    print("[ERRO]: Não foi possivel carregar o modelo")
    print("[DETALHES]: ", erro)
    sys.exit(1)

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
    obter_area_risco=servidor.obter_area_risco,
    enviar_frame=servidor.enviar_frame_camera,
    enviar_caixas=servidor.enviar_caixas
)

# ------ INSTANCIA AS TOOLS DO CHAT LLM ------ #
tools_llm = ToolsLLM(
    pegar_kpis=banco.calcular_dados_dashboard,
    baixar_pdf=servidor.baixar_pdf,
    baixar_csv=servidor.baixar_csv
)
lista_tools = tools_llm.criar_tools()

# ------ INSTANCIA O MODELO LLM ------ #
PROMPT_BASE = """Você é um agente de um sistema de EPIs.
  SE O PEDIDO mencionar baixar, exportar, PDF ou CSV do banco de dados, VOCÊ
  CONSEGUE BAIXAR ESSES ARQUIVOS, SEMPRE chame a função 'baixar_pdf' (para PDF) ou
  'baixar_csv' (para CSV). Caso contrário, voce tem acesso ao banco de 
  dados e pode responder perguntas sobre ele, PARA PERGUNTAS sobre números e 
  infrações, chame a ferramenta 'consultar_estatisticas'. SEMPRE responda 
  com o minimo de palavras possiveis e SOMENTE o que o usuario perguntou
  e priorize a chamada das tools."""

llm = LargeLanguageModel(
    max_tokens=512, 
    system_prompt=PROMPT_BASE,
    temperature=0.1,
    tools=lista_tools
).with_memory(
    max_messages=6
)

# ------ INSTANCIA O CHAT DO MODELO LLM ------ #
chat_llm = ChatLLM(
    llm=llm, 
    enviar_resposta=servidor.enviar_resposta_llm,
    novo_campo=servidor.criar_novo_campo_llm,
    estado_pausa_camera=camera_deteccao.retornar_estado_pausa,
    enviar_estado_inferencia=servidor.enviar_estado_inferencia,
    erro_llm=servidor.enviar_erro_llm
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
    banco=banco,
    chat_llm=chat_llm
)

try:
    camera_deteccao.start()
except CameraError as erro:
    print("[ERRO]: Não foi possivel acessar a câmera")
    print("[DETALHES]: ", erro)
    sys.exit(1) # Encerra o container
    
# Inicia a captura de frames e detecção em threads separadas
threading.Thread(target=deteccao.iniciar_camera, daemon=True).start()
time.sleep(0.2)
threading.Thread(target=deteccao.iniciar_deteccao, daemon=True).start()

App.run()