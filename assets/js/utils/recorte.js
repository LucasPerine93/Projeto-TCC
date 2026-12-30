import { enderecoFoto } from "./enderecos.js";

/** Miniatura aproximada na pessoa da ocorrência: na foto inteira ela fica pequena demais para ver o que falta. */
export function recorte(registro) {
  const moldura = document.createElement("span");
  moldura.className = "recorte";
  const foto = document.createElement("img");
  foto.src = enderecoFoto(registro.caminho_foto);
  foto.alt = "";
  foto.loading = "lazy";
  moldura.append(foto);

  const box = registro.deteccoes_frame?.find?.((d) => d.principal)?.box_pessoa;
  if (box) {
    const [x1, y1, x2, y2] = box;
    // Janela 4:3 com folga em volta da pessoa, sem sair da foto de 640 x 480.
    const h = Math.min(480, Math.max((y2 - y1) * 1.35, (x2 - x1) * 1.35 * 0.75, 150));
    const w = (h * 4) / 3;
    const x = Math.min(640 - w, Math.max(0, (x1 + x2) / 2 - w / 2));
    const y = Math.min(480 - h, Math.max(0, (y1 + y2) / 2 - h / 2));
    foto.style.width = `${(640 / w) * 100}%`;
    foto.style.left = `${(-x / w) * 100}%`;
    foto.style.top = `${(-y / h) * 100}%`;
  }
  return moldura;
}
