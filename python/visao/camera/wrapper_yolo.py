import cv2
import numpy as np
import ncnn


class ModeloYoloNCNN:
    def __init__(
        self,
        caminho_bin: str,
        caminho_param: str,
        classes: tuple[str, ...],
        tamanho_entrada: int = 320,
        confianca: float = 0.5,
        limiar_nms: float = 0.45,
        num_threads: int = 3
    ):
        self._caminho_bin = caminho_bin
        self._caminho_param = caminho_param
        self._confianca = confianca
        self._classes = classes
        self._tamanho_entrada = tamanho_entrada
        self._limiar_nms = limiar_nms
        self._num_threads = num_threads

        self._modelo = ncnn.Net()
        self._modelo.opt.num_threads = self._num_threads
        self._modelo.opt.lightmode = True
        self._modelo.opt.openmp_blocktime = 0

        self._MEAN_VALS = (0.0, 0.0, 0.0)
        self._NORM_VALS = (1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0)

        if self._modelo.load_param(self._caminho_param) != 0:
            raise RuntimeError(f"Falha ao carregar .param: {self._caminho_param}")
        if self._modelo.load_model(self._caminho_bin) != 0:
            raise RuntimeError(f"Falha ao carregar .bin: {self._caminho_bin}")

    def _preprocessar(self, frame_bgr: np.ndarray) -> tuple[ncnn.Mat, float, int, int]:
        altura_orig, largura_orig = frame_bgr.shape[:2]
        escala = min(
            self._tamanho_entrada / largura_orig,
            self._tamanho_entrada / altura_orig,
        )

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
            pad_topo,
            pad_base,
            pad_esq,
            pad_dir,
            cv2.BORDER_CONSTANT,
            value=(114, 114, 114),
        )
        frame_com_borda = np.ascontiguousarray(frame_com_borda)

        # Converte BGR->RGB, HWC->CHW (3, 320, 320) e normaliza [0..1] direto em C++!
        mat_entrada = ncnn.Mat.from_pixels(
            frame_com_borda,
            ncnn.Mat.PixelType.PIXEL_BGR2RGB,
            self._tamanho_entrada,
            self._tamanho_entrada,
        )
        mat_entrada.substract_mean_normalize(self._MEAN_VALS, self._NORM_VALS)

        return (mat_entrada, escala, pad_esq, pad_topo)

    def _nms_numpy(self, caixas: np.ndarray, scores: np.ndarray) -> list[int]:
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

    def inferir(self, frame_bgr: np.ndarray) -> dict:
        altura_orig, largura_orig = frame_bgr.shape[:2]
        mat_entrada, escala, pad_esq, pad_topo = self._preprocessar(frame_bgr)

        with self._modelo.create_extractor() as extrator:
            ret_in = extrator.input("in0", mat_entrada)
            if ret_in != 0:
                raise RuntimeError(f"Falha ao alimentar 'in0' no NCNN (cod {ret_in})")

            ret_out, out0 = extrator.extract("out0")
            if ret_out != 0 or out0.empty():
                raise RuntimeError(
                    f"Falha ao extrair 'out0' no NCNN (cod {ret_out}). "
                    "Se persistir na placa, atualize o pacote com: pip install -U ncnn"
                )

            # out0 sai com dims=2 -> shape (7, 2100); .copy() garante memoria segura fora do 'with'
            saida = out0.numpy().copy()

        if saida.ndim == 3:
            saida = saida[0]
        if saida.shape[0] == 4 + len(self._classes):
            saida = saida.T  # -> (2100, 7)

        resultado = {classe: [] for classe in self._classes}

        # Pre-filtro rapido: ignora as ~2090 ancoras vazias antes de converter coordenadas
        scores_classes = saida[:, 4:]
        mascara_global = np.max(scores_classes, axis=1) >= self._confianca
        if not np.any(mascara_global):
            return resultado

        saida_filtrada = saida[mascara_global]
        scores_classes = saida_filtrada[:, 4:]

        # YOLOv11 NCNN ja entrega [cx, cy, w, h] na escala de pixels [0..320]
        cx = saida_filtrada[:, 0]
        cy = saida_filtrada[:, 1]
        larg = saida_filtrada[:, 2]
        alt = saida_filtrada[:, 3]

        meia_larg = larg * 0.5
        meia_alt = alt * 0.5

        caixas_xyxy = np.empty((saida_filtrada.shape[0], 4), dtype=np.float32)
        caixas_xyxy[:, 0] = (cx - meia_larg - pad_esq) / escala
        caixas_xyxy[:, 1] = (cy - meia_alt - pad_topo) / escala
        caixas_xyxy[:, 2] = (cx + meia_larg - pad_esq) / escala
        caixas_xyxy[:, 3] = (cy + meia_alt - pad_topo) / escala

        caixas_xyxy[:, [0, 2]] = np.clip(caixas_xyxy[:, [0, 2]], 0, largura_orig)
        caixas_xyxy[:, [1, 3]] = np.clip(caixas_xyxy[:, [1, 3]], 0, altura_orig)

        for idx_classe, nome_classe in enumerate(self._classes):
            scores = scores_classes[:, idx_classe]
            mascara = scores >= self._confianca

            if not np.any(mascara):
                continue

            caixas_classe = caixas_xyxy[mascara]
            scores_classe = scores[mascara]

            aprovados = self._nms_numpy(caixas_classe, scores_classe)

            for i in aprovados:
                x1, y1, x2, y2 = caixas_classe[i]
                resultado[nome_classe].append({
                    "bounding_box_xyxy": (int(round(x1)), int(round(y1)), int(round(x2)), int(round(y2))),
                    "confidence": round(float(scores_classe[i]), 2),
                })

        return resultado