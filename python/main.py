from arduino.app_utils import App
import detector
import camera
import config
import seguranca
import homografia
import servidor
import banco
import telemetria

# Calibrar o ambiente 3D
homografia.carregar_calibracao()

App.run()