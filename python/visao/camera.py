from arduino.app_peripherals.camera import Camera

from web import servidor
import threading
import time

camera = Camera(source=0, resolution=(640, 480), fps=10)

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
            
    def alternar_pausa(self) -> bool:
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
                
        return self.pausada

camera_deteccao = CameraPausavel(camera)