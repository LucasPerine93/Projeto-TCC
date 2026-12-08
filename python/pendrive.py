import os

def verificar_pendrive(caminho_pendrive: str) -> bool:
    return os.path.ismount(caminho_pendrive)