// Aviso curto no rodapé, igual em todas as telas.
const aviso = document.getElementById("aviso");
let timer = null;

export function avisar(mensagem) {
  clearTimeout(timer);
  aviso.textContent = mensagem;
  aviso.hidden = false;
  timer = setTimeout(() => (aviso.hidden = true), 3500);
}
