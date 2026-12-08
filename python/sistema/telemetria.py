import psutil

from sistema import pendrive
import config

BYTES_POR_GB = 1024 ** 3
SENSORES_CPU = ("cpuss0_thermal", "cpuss1_thermal")

psutil.cpu_percent(interval=None) # Chama a primeira vez para limpar dados com ruido

def obter_uso_cpu():
    uso_cpu = psutil.cpu_percent(interval=None)
    return round(uso_cpu, 1)

def obter_temp_cpu():
    temp_cpu = []

    try:
        temp_sensores = psutil.sensors_temperatures()
        for nome_sensor in SENSORES_CPU:
            lista_sensor = temp_sensores.get(nome_sensor)
            if lista_sensor:
                temp_cpu.append(lista_sensor[0].current)

        if not temp_cpu:
            return None

        return round(max(temp_cpu), 1)

    except (OSError, AttributeError):
        print("[ERRO]: Não foi possivel pegar os dados de temperatura da CPU")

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