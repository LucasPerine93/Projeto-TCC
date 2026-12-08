import glob
import os

import psutil

from sistema import pendrive
import config

BYTES_POR_GB = 1024 ** 3
SENSORES_CPU = ("cpuss0-thermal", "cpuss1-thermal")
CAMINHO_SENSORES = []

psutil.cpu_percent(interval=None) # Chama a primeira vez para limpar dados com ruido

def mapear_sensores_cpu():
    """ Essa função tem o propósito de descobrir o 
        caminho dos arquivos para leitura da temperatura na CPU
        de uma forma mais rápida acessando o arquivo 'type' encontra-se
        o nome do sensor e acessando o arquivo 'temp' 
        encontramos a temperatura

        /sys/class/thermal/thermal_zone* é a pasta onde ficam
        essas informações
    """
    CAMINHO_SENSORES.clear()

    for pasta in glob.glob("/sys/class/thermal/thermal_zone*"):
        caminho = os.path.join(pasta, "type")

        try:
            if os.path.exists(caminho):
                with open(caminho, "r") as r:
                    nome_sensor = r.read().strip()

                if nome_sensor in SENSORES_CPU:
                    caminho_temp = os.path.join(pasta, "temp")
                    CAMINHO_SENSORES.append(caminho_temp)

        except OSError:
            print("[ERRO]: Não foi possivel ler os arquivos do sistema")

def obter_uso_cpu():
    uso_cpu = psutil.cpu_percent(interval=None)
    return round(uso_cpu, 1)

def obter_temp_cpu():
    if not CAMINHO_SENSORES:
        return None

    temp_sensores = []
    for caminho in CAMINHO_SENSORES:
        try:
            with open(caminho, "r") as r:
                temp = float(r.read().strip()) / 1000.0
                temp_sensores.append(temp)
        except (OSError, ValueError):
            print("[ERRO]: Não foi possivel ler a temperatura")

    if not temp_sensores:
        return None
    
    return round(max(temp_sensores), 1)

def obter_ram():
    dados_ram = psutil.virtual_memory()
    ram_usada = dados_ram.used
    ram_total = dados_ram.total
    return (round((ram_usada / BYTES_POR_GB), 2), round((ram_total / BYTES_POR_GB), 2))

def obter_pendrive_livre():
    if not pendrive.verificar_pendrive(config.CAMINHO_PENDRIVE):
        return None

    try:
        armazenamento_pendrive = psutil.disk_usage(config.CAMINHO_PENDRIVE)
        armazenamento_livre = round((armazenamento_pendrive.free / BYTES_POR_GB), 2)
        armazenamento_total = round((armazenamento_pendrive.total / BYTES_POR_GB), 2)

        return (armazenamento_livre, armazenamento_total, True)

    except OSError:
        print("[ERRO]: Não foi possivel pegar os dados de armazenamento do pendrive")

def coletar_telemetria():
    uso_cpu = obter_uso_cpu()
    temp_cpu = obter_temp_cpu()
    ram_usada, ram_total = obter_ram()
    pendrive_usado = obter_pendrive_livre()

    pendrive_montado = False

    if pendrive_usado is None:
        livre = total = None
    else:
        livre, total, pendrive_montado = pendrive_usado

    return {
        "uso_cpu": uso_cpu,
        "temp_cpu": temp_cpu,
        "ram_usada": ram_usada,
        "ram_total": ram_total,
        "pendrive_montado": pendrive_montado,
        "pendrive_livre": livre,
        "pendrive_total": total
    }