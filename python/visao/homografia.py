import numpy as np
import json
import os

import config
from sistema import pendrive

matriz_atual = None
largura_atual = None
comprimento_atual = None
pontos_foto_atual = None

CAMINHO_ARQUIVO = os.path.join(config.CAMINHO_PENDRIVE, "dados.json")

def calibrar(cordenadas_foto, cordenadas_chao):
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

def pixel_para_metro(matriz, base_operario):
    """ Traduz as cordenadas da base do operario para a posição no plano da imagem
        multiplicando pela matriz com a 'lente de correção' obtemos as cordenadas do
        operario no plano """

    if matriz is None:
        return None
    
    bx, by = base_operario
    resultado = matriz @ np.array([bx, by, 1.0])
    x, z, fator_escala = resultado

    if abs(fator_escala) < 1e-9:
        return None
    
    else:
        # Depois de multiplicar as matrizes temos a posição do operario em metros
        return (float(x / fator_escala), float(z / fator_escala))

def salvar_calibracao(pontos_foto, largura, comprimento) -> bool:
    global matriz_atual, largura_atual, comprimento_atual, pontos_foto_atual

    cordenadas_chao = ((0, 0), (largura, 0), (largura, comprimento), (0, comprimento))

    matriz_calibrada = calibrar(pontos_foto, cordenadas_chao)
    if matriz_calibrada is None:
        print("[ERRO]: Matriz vazia")
        return False

    if pendrive.verificar_pendrive(config.CAMINHO_PENDRIVE):

        matriz_atual = matriz_calibrada
        largura_atual = largura
        comprimento_atual = comprimento
        pontos_foto_atual = pontos_foto

        dados = {
            "pontos_foto": pontos_foto,
            "largura": largura,
            "comprimento": comprimento
        }
        try:
            with open(CAMINHO_ARQUIVO, "w") as arquivo:
                json.dump(dados, arquivo)
                print("[SUCESSO]: Arquivo salvo")

        except OSError as e:
            print("[ERRO]: Erro no arquivo: ", e)
            return False
        
        return True
    
    print("[ERRO]: Falha ao montar o pendrive")
    return False

def carregar_calibracao():
    global matriz_atual, largura_atual, comprimento_atual, pontos_foto_atual
    dados = None

    if os.path.isfile(CAMINHO_ARQUIVO):

        try:
            with open(CAMINHO_ARQUIVO, "r") as arquivo:
                dados = json.load(arquivo)

                pontos_foto = tuple(dados["pontos_foto"])
                largura = dados["largura"]
                comprimento = dados["comprimento"]

                print("[SUCESSO]: Arquivo JSON carregado")

        except (OSError, json.JSONDecodeError, KeyError):
            print("[ERRO]: Erro ao carregar o arquivo JSON")
            return False
        
        cordenadas_chao = ((0, 0), (largura, 0), (largura, comprimento), (0, comprimento))
        matriz_calibrada = calibrar(pontos_foto, cordenadas_chao)
        if matriz_calibrada is None:
            print("[ERRO]: Matriz vazia")
            return False

        matriz_atual = matriz_calibrada
        largura_atual = largura
        comprimento_atual = comprimento
        pontos_foto_atual = pontos_foto

        return True

    print("[ERRO]: Arquivo não encontrado")
    return False