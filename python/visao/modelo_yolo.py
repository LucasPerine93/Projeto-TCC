import cv2
import numpy as np
import ncnn

class ModeloYoloNCNN:
    def __init__(
            self, 
            caminho_param: str, 
            caminho_bin: str, 
            confianca: float = 0.5,
            limiar_nms: float = 0.45,
            num_threads: int = 4
            ):
        
        self._caminho_param = caminho_param
        self._caminho_bin = caminho_bin
        self._confianca = confianca
        self._limiar_nms = limiar_nms
        self._num_threads = num_threads

        self._tamanho_entrada = 320
        self._classes = ("helmet", "person", "vest")

        self._modelo = ncnn.Net()
        self._modelo.opt.num_threads = self._num_threads
        self._modelo.opt.lightmode = True
        self._modelo.opt.openmp_blocktime = 0
        self._modelo.load_param(self._caminho_param)
        self._modelo.load_model(self._caminho_bin)

    def _preprocessar(self, frame_bgr):
        altura_orig, largura_orig = frame_bgr.shape[:2]
        escala = min((self._tamanho_entrada / largura_orig), (self._tamanho_entrada / altura_orig))

        nova_largura = int(round(largura_orig * escala))
        nova_altura = int(round(altura_orig * escala))
        frame_ajustado = cv2.resize(frame_bgr, (nova_largura, nova_altura))

        sobra_larg = self._tamanho_entrada - nova_largura
        sobra_alt = self._tamanho_entrada - nova_altura

        pad_esq = sobra_larg // 2
        pad_dir = sobra_larg - pad_esq
        pad_topo = sobra_alt // 2
        pad_base = sobra_alt - pad_topo

        frame_com_borda = cv2.copyMakeBorder(
                                frame_ajustado, 
                                pad_topo, pad_base, 
                                pad_esq, pad_dir, 
                                cv2.BORDER_CONSTANT, value=(114, 114, 114)
                                )

        frame_rgb = cv2.cvtColor(frame_com_borda, cv2.COLOR_BGR2RGB)
        frame_normalizado = frame_rgb.astype(np.float32) / 255.0
        lote = np.expand_dims(frame_normalizado, axis=0)
        tensor_entrada = np.ascontiguousarray(lote, dtype=np.float32)

        return (tensor_entrada, escala, pad_esq, pad_topo)

    def _nms_numpy(self, caixas, scores) -> list[int]:
        ordem = np.argsort(scores)[::-1]
        x1, y1, x2, y2 = caixas[:, 0], caixas[:, 1], caixas[:, 2], caixas[:, 3]
        areas = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)

        manter = []
        while ordem.size > 0:
            i = int(ordem[0])
            manter.append(i)

            if ordem.size == 1:
                break

            resto = ordem[1:]

            xx1 = np.maximum(x1[i], x1[resto])
            yy1 = np.maximum(y1[i], y1[resto])
            xx2 = np.minimum(x2[i], x2[resto])
            yy2 = np.minimum(y2[i], y2[resto])

            inter = np.maximum(0.0, xx2 - xx1) * np.maximum(0.0, yy2 - yy1)

            uniao = areas[i] + areas[resto] - inter
            iou = np.where(uniao > 0, inter / uniao, 0.0)
            ordem = resto[iou <= self._limiar_nms]

        return manter

    def inferir(self, frame_bgr) -> dict:
        altura_orig, largura_orig = frame_bgr.shape[:2]
        tensor_entrada, escala, pad_esq, pad_topo = self._preprocessar(frame_bgr)

        with self._modelo.create_extractor() as extrator:
            extrator.input("in0", ncnn.Mat(tensor_entrada, batch_index=0).clone())
            _, out0 = extrator.extract("out0")
            saida = out0.numpy(batch_index=0)

        if saida.ndim == 3:
            saida = saida[0]

        if saida.shape[0] == 7:
            saida = saida.T

        caixas = saida[:, :4].copy()
        scores_classes = saida[:, 4:]
        caixas = caixas * self._tamanho_entrada
        caixas -= [pad_esq, pad_topo, pad_esq, pad_topo]
        caixas /= escala

        caixas[:, [0, 2]] = np.clip(caixas[:, [0, 2]], 0, largura_orig)
        caixas[:, [1, 3]] = np.clip(caixas[:, [1, 3]], 0, altura_orig)

        resultado = {"helmet": [], "person": [], "vest": []}
        for idx_classe, nome_classe in enumerate(self._classes):
            scores = scores_classes[:, idx_classe]
            mascara = scores >= self._confianca

            if not np.any(mascara):
                continue

            caixas_classe = caixas[mascara]
            scores_classe = scores[mascara]

            aprovados = self._nms_numpy(caixas_classe, scores_classe)

            for i in aprovados:
                x1, y1, x2, y2 = caixas_classe[i]
                resultado[nome_classe].append({
                    "bounding_box_xyxy": (int(round(x1)), int(round(y1)), int(round(x2)), int(round(y2))),
                    "confidence": round(float(scores_classe[i]), 2)
                })

        return resultado