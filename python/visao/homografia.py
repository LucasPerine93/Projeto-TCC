from collections.abc import Callable
import numpy as np
import json
import os
import threading

class Homografia:
    def __init__(self, caminho_pendrive: str, verificar_pendrive: Callable[[str], bool]):

        self._caminho_pendrive = caminho_pendrive
        self._verificar_pendrive = verificar_pendrive

        self._matriz_atual = None
        self._largura_atual = None
        self._comprimento_atual = None
        self._pontos_foto_atual = None

        self._CAMINHO_PASTA = os.path.join(self._caminho_pendrive, "confere")
        self._CAMINHO_ARQUIVO = os.path.join(self._caminho_pendrive, "confere", "dados.json")

        self._lock = threading.Lock()

    def _calibrar(self, cordenadas_foto, cordenadas_chao):
        """Essa função cria a 'lente' para corrigir a perspectiva do chão para o Three.js """

        if len(cordenadas_foto) < 4 or len(cordenadas_chao) < 4:
            return None
        
        A = []

        for (x_cf, y_cf), (x_cc, y_cc) in zip(cordenadas_foto, cordenadas_chao):
            A.append([x_cf, y_cf, 1, 0, 0, 0, -(x_cc * x_cf), -(x_cc * y_cf), -x_cc])
            A.append([0, 0, 0, x_cf, y_cf, 1, -(y_cc * x_cf), -(y_cc * y_cf), -y_cc])

        A = np.array(A, dtype=np.float64)

        try:
            _, _, Vt = np.linalg.svd(A)
            H = Vt[-1].reshape((3, 3))

        except np.linalg.LinAlgError as e:
            print(e)
            return None
        
        if abs(H[2, 2]) > 1e-9:
            return H / H[2, 2]
        else:
            return None

    def pixel_para_metro(self, base_operario):
        """ Traduz as cordenadas da base do operario para a posição no plano da imagem
            multiplicando pela matriz com a 'lente de correção' obtemos as cordenadas do
            operario no plano """

        with self._lock:
            if self._matriz_atual is None:
                return None

            bx, by = base_operario
            resultado = self._matriz_atual @ np.array([bx, by, 1.0])
            x, z, fator_escala = resultado

        if abs(fator_escala) < 1e-9:
            return None
        
        else:
            # Depois de multiplicar as matrizes temos a posição do operario em metros
            return (float(x / fator_escala), float(z / fator_escala))

    def salvar_calibracao(self, pontos_foto, largura, comprimento) -> bool:
        cordenadas_chao = ((0, 0), (largura, 0), (largura, comprimento), (0, comprimento))

        matriz_calibrada = self._calibrar(pontos_foto, cordenadas_chao)
        if matriz_calibrada is None:
            print("[ERRO]: Matriz vazia")
            return False

        if self._verificar_pendrive(self._caminho_pendrive):
            try:
                os.makedirs(self._CAMINHO_PASTA, exist_ok=True)
            except OSError:
                print("[ERRO]: Não foi possivel criar a pasta para salvar a calibração 3d")
                return False

            with self._lock:
                self._matriz_atual = matriz_calibrada
                self._largura_atual = largura
                self._comprimento_atual = comprimento
                self._pontos_foto_atual = pontos_foto

            dados = {
                "pontos_foto": pontos_foto,
                "largura": largura,
                "comprimento": comprimento
            }
            try:
                with open(self._CAMINHO_ARQUIVO, "w") as arquivo:
                    json.dump(dados, arquivo)
                    print("[SUCESSO]: Arquivo salvo")

            except OSError as e:
                print("[ERRO]: Erro no arquivo: ", e)
                return False
            
            return True
        
        print("[ERRO]: Falha ao montar o pendrive")
        return False

    def carregar_calibracao(self):
        dados = None

        if os.path.isfile(self._CAMINHO_ARQUIVO):

            try:
                with open(self._CAMINHO_ARQUIVO, "r") as arquivo:
                    dados = json.load(arquivo)

                    pontos_foto = tuple(dados["pontos_foto"])
                    largura = dados["largura"]
                    comprimento = dados["comprimento"]

                    print("[SUCESSO]: Arquivo JSON carregado")

            except (OSError, json.JSONDecodeError, KeyError):
                print("[ERRO]: Erro ao carregar o arquivo JSON")
                return False
            
            cordenadas_chao = ((0, 0), (largura, 0), (largura, comprimento), (0, comprimento))
            matriz_calibrada = self._calibrar(pontos_foto, cordenadas_chao)
            if matriz_calibrada is None:
                print("[ERRO]: Matriz vazia")
                return False

            with self._lock:
                self._matriz_atual = matriz_calibrada
                self._largura_atual = largura
                self._comprimento_atual = comprimento
                self._pontos_foto_atual = pontos_foto

            return True

        print("[ERRO]: Arquivo não encontrado")
        return False

    def obter_calibracao(self) -> dict | None:
        with self._lock:
            if self._largura_atual is not None and self._comprimento_atual is not None and self._pontos_foto_atual is not None:
                return {
                    "pontos_foto": self._pontos_foto_atual, 
                    "largura": self._largura_atual, 
                    "comprimento": self._comprimento_atual
                }
        return None