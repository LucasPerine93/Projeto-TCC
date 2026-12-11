from arduino.app_peripherals.camera import Camera

from web import servidor
import threading
import time

"""
    Essa linha: camera.first_connection_max_retries = 1 
    garante que a camera ira tentar se reconectar a placa
    apenas 1 vez, eliminando tempo necessario para executar
    as 10 tentativas padrão e cair no except e a clase
    CameraPausavel retornar None. Esse atributo é da 
    biblioteca base_camera que é importada dentro de 
    arduino.app_peripherals.camera
"""

camera = Camera(source=0, resolution=(640, 480), fps=10)
camera.first_connection_max_retries = 1

class CameraPausavel:
    def __init__(self, camera):

        self._camera = camera
        self.pausada = False
        self._lock = threading.Lock()

    def start(self):
        self._camera.start()

    def stop(self):
        self._camera.stop()

    @property
    def resolution(self):
        return self._camera.resolution

    def capture(self):
        if self.pausada:
            time.sleep(0.2)
            return None
        else:

            with self._lock:
                if self.pausada:
                    return None
                return self._camera.capture()
            
    def alternar_pausa(self) -> bool | None:
        with self._lock:
            try:
                if not self.pausada:
                    self._camera.stop()
                    self.pausada = True

                else:
                    self._camera.start()
                    self.pausada = False

            except Exception:
                mensagem = "[ERRO]: Falha ao alternar o estado da camera"
                print(mensagem)
                servidor.enviar_log(mensagem)
                return None
                
        return self.pausada

camera_deteccao = CameraPausavel(camera)