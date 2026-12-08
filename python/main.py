from arduino.app_utils import App
from visao import detector
from visao import camera
from visao import homografia
from web import seguranca
from web import servidor
from sistema import banco
from sistema import telemetria
from sistema import pendrive
import config


# Calibrar o ambiente 3D
homografia.carregar_calibracao()

# Mapeia os sensores de temperatura da CPU
telemetria.mapear_sensores_cpu()

App.run()