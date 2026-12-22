from dataclasses import dataclass
from collections.abc import Callable
import threading
import base64
import math
import time
import cv2

@dataclass
class Operario:
    id: int | None = None

    box_xyxy_operario: tuple | None = None
    box_xyxy_capacete: tuple | None = None
    box_xyxy_colete: tuple | None = None

    tem_colete: bool = False
    tem_capacete: bool = False
    risco_detectado: bool = False

    # Começa None mas depois vai receber um float por isso -> float | None
    conf_pessoa: float | None = None
    conf_capacete: float | None = None
    conf_colete: float | None = None

class Deteccao:
    def __init__(
            self, 
            regiao_cabeca: tuple,
            regiao_tronco: tuple,
            regiao_testa_operario: float,
            regiao_peito: float,

            camera,
            modelo_deteccao,
            homografia,
            banco,
            log: Callable[[str], None],
            enviar_operarios_3d: Callable[[list], None],
            obter_area_risco: Callable[[], tuple[bool, list | None]],
            enviar_frame: Callable[[dict], None],
            enviar_caixas: Callable[[dict], None]
            ):

        self._regiao_cabeca = regiao_cabeca
        self._regiao_tronco = regiao_tronco
        self._regiao_testa_operario = regiao_testa_operario
        self._regiao_peito = regiao_peito

        self._camera = camera
        self._modelo_deteccao = modelo_deteccao
        self._homografia = homografia
        self._banco = banco
        self._log = log
        self._enviar_operarios_3d = enviar_operarios_3d
        self._obter_area_risco = obter_area_risco
        self._enviar_frame = enviar_frame
        self._enviar_caixas = enviar_caixas

        self._TEMPO_ESPERA = 5
        self._DISTANCIA_MAXIMA = 120

        self._frame_atual = None

        self._dados_operario = {}
        self._proximo_id = 0
        self._tempo_passado = 0

        self._lock = threading.Lock()
        
    def _organizar_dado(self, specs_frame: dict, box_area_risco: tuple, area_risco_ativa: bool, frame):
        lista_operarios = []

        pessoas_detectadas = specs_frame.get("person", [])
        if pessoas_detectadas == []:
            return []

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
                if self._verificar_epi(box_capacete, operario.box_xyxy_operario, self._regiao_cabeca):
                    # Posiciona o centro na testa do operario
                    centro_cabeca_operario, centro_capacete = self._calcular_centro_com_regiao(operario.box_xyxy_operario, box_capacete, self._regiao_testa_operario)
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
                if self._verificar_epi(box_colete, operario.box_xyxy_operario, self._regiao_tronco):
                    # Posiciona o centro no tronco do operario
                    centro_tronco_operario, centro_colete = self._calcular_centro_com_regiao(operario.box_xyxy_operario, box_colete, self._regiao_peito)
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
                if self._verificar_area_risco(box_area_risco, operario.box_xyxy_operario):
                    operario.risco_detectado = True

        self._analisar_seguranca(lista_operarios)
        self._rastrear_operarios(lista_operarios, frame)
        self._enviar_dados_3d(lista_operarios)

        return self._montar_dados_frame(lista_operarios)

    def _analisar_seguranca(self, lista_de_operarios):
        tempo_atual = time.time()
        if abs(self._tempo_passado - tempo_atual) > self._TEMPO_ESPERA:
            for operario in lista_de_operarios:
                if operario.tem_colete is True and operario.tem_capacete is True and operario.risco_detectado is False:
                    mensagem = "[OK]: Operario com todos os EPIs e seguro!"
                    print(mensagem)
                    self._log(mensagem)

                if operario.tem_colete is False:
                    mensagem = f"[ALERTA]: Operario na posição {operario.box_xyxy_operario} identificado sem colete!"
                    print(mensagem)
                    self._log(mensagem)

                if operario.tem_capacete is False:
                    mensagem = f"[ALERTA]: Operario na posição {operario.box_xyxy_operario} identificado sem capacete!"
                    print(mensagem)
                    self._log(mensagem)

                if operario.risco_detectado is True:
                    mensagem = f"[ALERTA]: Operario na posição {operario.box_xyxy_operario} está em área de risco!"
                    print(mensagem)
                    self._log(mensagem)

            self._tempo_passado = tempo_atual

    def _classificar_operario(self, operario) -> str:
        if operario.risco_detectado == True:
            return "Operario na area de risco"
        
        if operario.tem_colete == False and operario.tem_capacete == True:
            return "Sem colete"

        if operario.tem_colete == True and operario.tem_capacete == False:
            return "Sem capacete"

        if operario.tem_colete == False and operario.tem_capacete == False:
            return "Sem capacete e colete"
        
        return "Operario seguro"

    def _montar_dados_frame(self, lista_operarios, operario=None) -> dict:
        lista_frame = []
        for op in lista_operarios:
            dados_frame = {
                "box_pessoa": list(op.box_xyxy_operario),
                "box_capacete": list(op.box_xyxy_capacete) if op.box_xyxy_capacete else None,
                "box_colete": list(op.box_xyxy_colete) if op.box_xyxy_colete else None,
                "conf_pessoa": op.conf_pessoa,
                "conf_capacete": op.conf_capacete,
                "conf_colete": op.conf_colete,
                "tipo_infracao": self._classificar_operario(op),
                "id": op.id,
                "principal": (op is operario) # Retorna True ou False
            }
            lista_frame.append(dados_frame)
        return lista_frame

    def _filtrar_salvamento(self, operario, lista_operarios, frame_bgr):
        status_operario = self._classificar_operario(operario)
        if status_operario == "Operario seguro":
            return False

        lista_frame = self._montar_dados_frame(lista_operarios, operario)

        sucesso, buffer = cv2.imencode('.jpg', frame_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
        if not sucesso:
            return False

        frame = buffer.tobytes()

        dados_deteccao = (
            operario.box_xyxy_operario,
            operario.conf_pessoa,
            operario.conf_capacete,
            operario.conf_colete,
            lista_frame,
            frame
        )

        return self._banco.salvar_ocorrencias(status_operario, dados_deteccao)

    def _rastrear_operarios(self, lista_operarios, frame):

        ids_ja_usados_neste_frame = set()
        tempo_atual = time.time()

        ids_para_remover = []
        for id_cadastrado, dado_operario in self._dados_operario.items():
            if abs(dado_operario["visto_por_ultimo"] - tempo_atual) > 20:
                ids_para_remover.append(id_cadastrado)
        
        for id_remover in ids_para_remover:
            del self._dados_operario[id_remover]

        for operario in lista_operarios:
            x1, y1, x2, y2 = operario.box_xyxy_operario
            centro_op_detectado = ((x1 + x2) / 2, (y1 + y2) / 2)
            id_encontrado = None

            for id_cadastrado, dado_operario in self._dados_operario.items():
                if id_cadastrado in ids_ja_usados_neste_frame:
                    continue

                distancia = math.dist(dado_operario["centro"], centro_op_detectado)
                if distancia < self._DISTANCIA_MAXIMA:
                    id_encontrado = id_cadastrado
                    break

            if id_encontrado is not None:
                operario.id = id_encontrado
                self._dados_operario[id_encontrado]["centro"] = centro_op_detectado
                self._dados_operario[id_encontrado]["visto_por_ultimo"] = tempo_atual

            else:
                operario.id = self._proximo_id
                self._dados_operario[self._proximo_id] = {
                    "centro": centro_op_detectado,
                    "visto_por_ultimo": tempo_atual,
                    "ultimo_salvamento": 0
                }
                self._proximo_id += 1

            ids_ja_usados_neste_frame.add(operario.id)

            if self._dados_operario[operario.id]["ultimo_salvamento"] == 0:
                if self._filtrar_salvamento(operario, lista_operarios, frame):
                    self._dados_operario[operario.id]["ultimo_salvamento"] = tempo_atual
                    print(self._dados_operario)

            elif abs(self._dados_operario[operario.id]["ultimo_salvamento"] - tempo_atual) > 20:
                if self._filtrar_salvamento(operario, lista_operarios, frame):
                    self._dados_operario[operario.id]["ultimo_salvamento"] = tempo_atual
                    print(self._dados_operario)

    def _enviar_dados_3d(self, lista_operarios):
        
        dados_3d = []

        for operario in lista_operarios:
            x1, y1, x2, y2 = operario.box_xyxy_operario

            base_operario = ((x1 + x2) / 2, y2)
            pixel_para_metro = self._homografia.pixel_para_metro(base_operario)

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

        if not dados_3d:
            return
        
        self._enviar_operarios_3d(dados_3d)

    def _verificar_area_risco(self, box_risco, box_pessoa) -> bool:
        if not box_risco or not box_pessoa:
            return False

        px1, py1, px2, py2 = box_pessoa
        rx1, ry1, rx2, ry2 = box_risco
        centro_x = (px1 + px2) / 2
        centro_y = (py1 + py2) / 2
        return rx1 <= centro_x <= rx2 and ry1 <= centro_y <= ry2


    def _verificar_epi(self, box_epi, box_operario, local_corpo) -> bool:
        ox1, oy1, ox2, oy2 = box_operario
        ex1, ey1, ex2, ey2 = box_epi
        altura = abs(oy1 - oy2)
        centro_x_epi = (ex1 + ex2) / 2
        centro_y_epi = (ey1 + ey2) / 2
        zona_topo = oy1 + local_corpo[0] * altura
        zona_base = oy1 + local_corpo[1] * altura
        return ox1 <= centro_x_epi <= ox2 and zona_topo <= centro_y_epi <= zona_base
        

    def _calcular_centro_com_regiao(self, box_operario, box_epi, regiao) -> tuple:
        ox1, oy1, ox2, oy2 = box_operario
        ex1, ey1, ex2, ey2 = box_epi
        altura = abs(oy2 - oy1)
        y_epi = oy1 + altura * regiao
        centro_operario = ((ox1 + ox2) / 2, y_epi)
        centro_epi = ((ex1 + ex2) / 2, (ey1 + ey2) / 2)
        return centro_operario, centro_epi

    def capturar_imagem(self):
        with self._lock:
            imagem = self._frame_atual
            
        if imagem is not None:
            sucesso, imagemJpeg = cv2.imencode('.jpeg', imagem, [int(cv2.IMWRITE_JPEG_QUALITY), 85])

            if not sucesso:
                return None
            
            if imagemJpeg is not None:
                imagemBytes = imagemJpeg.tobytes()

                return imagemBytes
        
        return None
    
    def _operario_detectado(self, specs_frame, frame=None):
        if frame is None:
            return []

        if self._camera.pausada: 
            return []

        risco, box_risco = self._obter_area_risco()
        lista_operarios = self._organizar_dado(specs_frame, box_risco, risco, frame)
        return lista_operarios

    def iniciar_camera(self):
        while True:
            try:
                frame = self._camera.capture()
                if frame is None:
                    with self._lock:
                        self._frame_atual = None
                    continue

                with self._lock:
                    self._frame_atual = frame

                sucesso, buffer = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 55])
                if sucesso:
                    frame_b64 = base64.b64encode(buffer).decode('utf-8')
                    self._enviar_frame({"frame": frame_b64})
            except Exception as erro:
                with self._lock:
                    self._frame_atual = None
                    time.sleep(1)
                    
                print("[ERRO]: Falha na captura do frame")
                print("[DETALHES]: ", erro)

    def iniciar_deteccao(self):
        ultimo_frame_processado = None
        while True:
            with self._lock:
                frame = self._frame_atual
                
            if frame is None or frame is ultimo_frame_processado:
                time.sleep(0.01)
                continue
                
            try:
                resultado = self._modelo_deteccao.inferir(frame)
    
                lista_operarios = self._operario_detectado(resultado, frame)

                ultimo_frame_processado = frame
    
                self._enviar_caixas({"operarios": lista_operarios})

            except Exception as erro:
                print("[ERRO DETECCAO]:", erro)