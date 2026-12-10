from arduino.app_bricks.video_objectdetection import VideoObjectDetection
from arduino.app_utils.image import compress_to_jpeg

from dataclasses import dataclass
import math
import time

from web import servidor
from sistema import banco
from visao import homografia
from visao import camera
import config

deteccao = VideoObjectDetection(
    camera=camera.camera_deteccao,
    debounce_sec=0,
    confidence=0.5,
    camera_preview=True,
)

@dataclass
class Operario:
    box_xyxy_operario: tuple | None = None
    box_xyxy_capacete: tuple | None = None
    box_xyxy_colete: tuple | None = None

    id: int | None = None

    tem_colete: bool = False
    tem_capacete: bool = False
    risco_detectado: bool = False

    # Começa None mas depois vai receber um float por isso -> float | None
    conf_pessoa: float | None = None
    conf_capacete: float | None = None
    conf_colete: float | None = None

def organizar_dado(specs_frame: dict, box_area_risco: tuple, area_risco_ativa: bool, frame):
    lista_operarios = []

    pessoas_detectadas = specs_frame.get("person", [])
    if pessoas_detectadas == []:
        return

    for dados_pessoa in pessoas_detectadas:
        novo_operario = Operario(
            box_xyxy_operario=dados_pessoa["bounding_box_xyxy"],
            conf_pessoa=dados_pessoa["confidence"]
        )
        lista_operarios.append(novo_operario)

    capacetes_detectados = specs_frame.get("helmet", [])
    for dados_capacete in capacetes_detectados:
        melhor_operario = None
        menor_distancia = float("inf")
        box_capacete = dados_capacete["bounding_box_xyxy"]

        for operario in lista_operarios:
            # Região do topo a 35% do corpo fica o capacete.
            if verificar_epi(box_capacete, operario.box_xyxy_operario, config.CABECA):
                # Posiciona o centro na testa do operario
                centro_cabeca_operario, centro_capacete = calcular_centro_com_regiao(operario.box_xyxy_operario, box_capacete, config.TESTA_OPERARIO)
                dist = math.dist(centro_capacete, centro_cabeca_operario)
                if dist < menor_distancia:
                    menor_distancia = dist
                    melhor_operario = operario

        if melhor_operario is not None:
            melhor_operario.tem_capacete = True
            melhor_operario.conf_capacete = dados_capacete["confidence"]
            melhor_operario.box_xyxy_capacete = box_capacete

    coletes_detectados = specs_frame.get("vest", [])
    for dados_colete in coletes_detectados:
        melhor_operario = None
        menor_distancia = float("inf")
        box_colete = dados_colete["bounding_box_xyxy"]

        for operario in lista_operarios:
            # Região de 36% a 80% do corpo fica o colete.
            if verificar_epi(box_colete, operario.box_xyxy_operario, config.TRONCO):
                # Posiciona o centro no tronco do operario
                centro_tronco_operario, centro_colete = calcular_centro_com_regiao(operario.box_xyxy_operario, box_colete, config.PEITO)
                dist = math.dist(centro_colete, centro_tronco_operario)
                if dist < menor_distancia:
                    menor_distancia = dist
                    melhor_operario = operario

        if melhor_operario is not None:
            melhor_operario.tem_colete = True
            melhor_operario.conf_colete = dados_colete["confidence"]
            melhor_operario.box_xyxy_colete = box_colete

    if area_risco_ativa == True:
        for operario in lista_operarios:
            if verificar_area_risco(box_area_risco, operario.box_xyxy_operario):
                operario.risco_detectado = True

    analisar_seguranca(lista_operarios)
    rastrear_operarios(lista_operarios, frame)
    enviar_dados_3d(lista_operarios)

TEMPO_ESPERA = 5
tempo_passado = 0
def analisar_seguranca(lista_de_operarios):
    global tempo_passado

    tempo_atual = time.time()
    if abs(tempo_passado - tempo_atual) > TEMPO_ESPERA:
        for operario in lista_de_operarios:
            if operario.tem_colete is True and operario.tem_capacete is True and operario.risco_detectado is False:
                mensagem = "[OK]: Operario com todos os EPIs e seguro!"
                print(mensagem)
                servidor.enviar_log(mensagem)

            if operario.tem_colete is False:
                mensagem = f"[ALERTA]: Operario na posição {operario.box_xyxy_operario} identificado sem colete!"
                print(mensagem)
                servidor.enviar_log(mensagem)

            if operario.tem_capacete is False:
                mensagem = f"[ALERTA]: Operario na posição {operario.box_xyxy_operario} identificado sem capacete!"
                print(mensagem)
                servidor.enviar_log(mensagem)

            if operario.risco_detectado is True:
                mensagem = f"[ALERTA]: Operario na posição {operario.box_xyxy_operario} está em área de risco!"
                print(mensagem)
                servidor.enviar_log(mensagem)

        tempo_passado = tempo_atual

def classificar_operario(operario) -> str:
    if operario.risco_detectado == True:
        return "Operario na area de risco"
    
    if operario.tem_colete == False and operario.tem_capacete == True:
        return "Sem colete"

    if operario.tem_colete == True and operario.tem_capacete == False:
        return "Sem capacete"

    if operario.tem_colete == False and operario.tem_capacete == False:
        return "Sem capacete e colete"
    
    return "Operario seguro"

def filtrar_salvamento(operario, lista_operarios, frame):
    status_operario = classificar_operario(operario)
    if status_operario == "Operario seguro":
        return False
    
    lista_frame = []
    for op in lista_operarios:
        dados_frame = {
            "box_pessoa": list(op.box_xyxy_operario),
            "box_capacete": list(op.box_xyxy_capacete) if op.box_xyxy_capacete else None,
            "box_colete": list(op.box_xyxy_colete) if op.box_xyxy_colete else None,
            "conf_pessoa": op.conf_pessoa,
            "conf_capacete": op.conf_capacete,
            "conf_colete": op.conf_colete,
            "tipo_infracao": classificar_operario(op),
            "principal": (op is operario) # Retorna True ou False
        }
        lista_frame.append(dados_frame)

    dados_deteccao = (
        operario.box_xyxy_operario,
        operario.conf_pessoa,
        operario.conf_capacete,
        operario.conf_colete,
        lista_frame,
        frame
    )

    banco.salvar_ocorrencias(status_operario, dados_deteccao)
    return True

dados_operarios = {}
DISTANCIA_MAXIMA = 110
proximo_id = 0
def rastrear_operarios(lista_operarios, frame):
    global dados_operarios, proximo_id

    ids_ja_usados_neste_frame = set()
    tempo_atual = time.time()

    ids_para_remover = []
    for id_cadastrado, dado_operario in dados_operarios.items():
        if abs(dado_operario["visto_por_ultimo"] - tempo_atual) > 20:
            ids_para_remover.append(id_cadastrado)
    
    for id_remover in ids_para_remover:
        del dados_operarios[id_remover]

    for operario in lista_operarios:
        x1, y1, x2, y2 = operario.box_xyxy_operario
        centro_op_detectado = ((x1 + x2) / 2, (y1 + y2) / 2)
        id_encontrado = None

        for id_cadastrado, dado_operario in dados_operarios.items():
            if id_cadastrado in ids_ja_usados_neste_frame:
                continue

            distancia = math.dist(dado_operario["centro"], centro_op_detectado)
            if distancia < DISTANCIA_MAXIMA:
                id_encontrado = id_cadastrado
                break

        if id_encontrado is not None:
            operario.id = id_encontrado
            dados_operarios[id_encontrado]["centro"] = centro_op_detectado
            dados_operarios[id_encontrado]["visto_por_ultimo"] = tempo_atual

        else:
            operario.id = proximo_id
            dados_operarios[proximo_id] = {
                "centro": centro_op_detectado,
                "visto_por_ultimo": tempo_atual,
                "ultimo_salvamento": 0
            }
            proximo_id += 1

        ids_ja_usados_neste_frame.add(operario.id)

        if dados_operarios[operario.id]["ultimo_salvamento"] == 0:
            if filtrar_salvamento(operario, lista_operarios, frame):
                dados_operarios[operario.id]["ultimo_salvamento"] = tempo_atual
                print(dados_operarios)

        elif abs(dados_operarios[operario.id]["ultimo_salvamento"] - tempo_atual) > 20:
            if filtrar_salvamento(operario, lista_operarios, frame):
                dados_operarios[operario.id]["ultimo_salvamento"] = tempo_atual
                print(dados_operarios)

def enviar_dados_3d(lista_operarios):
    if homografia.matriz_atual is None:
        return
    
    dados_3d = []

    for operario in lista_operarios:
        x1, y1, x2, y2 = operario.box_xyxy_operario

        base_operario = ((x1 + x2) / 2, y2)
        pixel_para_metro = homografia.pixel_para_metro(homografia.matriz_atual, base_operario)

        if pixel_para_metro is None:
            continue
        
        x, z = pixel_para_metro

        dados_3d.append({
            "id": operario.id,
            "x": round(x, 2),
            "z": round(z, 2),
            "tem_capacete": operario.tem_capacete,
            "tem_colete": operario.tem_colete,
            "risco": operario.risco_detectado
        })

    servidor.enviar_operarios_3d(dados_3d)

def verificar_area_risco(box_risco, box_pessoa) -> bool:
    if not box_risco or not box_pessoa:
        return False

    px1, py1, px2, py2 = box_pessoa
    rx1, ry1, rx2, ry2 = box_risco
    centro_x = (px1 + px2) / 2
    centro_y = (py1 + py2) / 2
    return rx1 <= centro_x <= rx2 and ry1 <= centro_y <= ry2


def verificar_epi(box_epi, box_operario, local_corpo) -> bool:
    ox1, oy1, ox2, oy2 = box_operario
    ex1, ey1, ex2, ey2 = box_epi
    altura = abs(oy1 - oy2)
    centro_x_epi = (ex1 + ex2) / 2
    centro_y_epi = (ey1 + ey2) / 2
    zona_topo = oy1 + local_corpo[0] * altura
    zona_base = oy1 + local_corpo[1] * altura
    return ox1 <= centro_x_epi <= ox2 and zona_topo <= centro_y_epi <= zona_base
    

def calcular_centro_com_regiao(box_operario, box_epi, regiao) -> tuple:
    ox1, oy1, ox2, oy2 = box_operario
    ex1, ey1, ex2, ey2 = box_epi
    altura = abs(oy2 - oy1)
    y_epi = oy1 + altura * regiao
    centro_operario = ((ox1 + ox2) / 2, y_epi)
    centro_epi = ((ex1 + ex2) / 2, (ey1 + ey2) / 2)
    return centro_operario, centro_epi


def operario_detectado(specs_frame, frame=None):
    if frame == None:
        return

    if camera.camera_deteccao.pausada: 
        return

    risco = servidor.risco
    box_risco = servidor.box_risco
    organizar_dado(specs_frame, box_risco, risco, frame)

def capturar_imagem():
    imagem = camera.camera_deteccao.capture()
    if imagem is not None:
        imagemJpeg = compress_to_jpeg(frame=imagem, quality=85)
        
        if imagemJpeg is not None:
            imagemBytes = imagemJpeg.tobytes()

            return imagemBytes
    
    return None

deteccao.on_detect_all(operario_detectado)