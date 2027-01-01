from collections.abc import Callable
import threading
import time

class CameraPausavel:
    def __init__(self, camera, log: Callable[[str], None]):

        self._pausada = False
        self._camera = camera
        self._log = log
        self._lock = threading.Lock()

    def start(self):
        self._camera.start()

    def stop(self):
        self._camera.stop()

    @property
    def resolution(self):
        return self._camera.resolution

    def capture(self):
        if self._pausada:
            time.sleep(0.3)
            return None
        else:

            with self._lock:
                if self._pausada:
                    return None
                return self._camera.capture()
            
    def alternar_pausa(self) -> bool | None:
        with self._lock:
            try:
                if not self._pausada:
                    self._camera.stop()
                    self._pausada = True

                else:
                    self._camera.start()
                    self._pausada = False

            except Exception:
                mensagem = "[ERRO]: Falha ao alternar o estado da camera"
                print(mensagem)
                self._log(mensagem)
                return None
                
        return self._pausada

    def retornar_estado_pausa(self) -> bool:
        return self._pausada