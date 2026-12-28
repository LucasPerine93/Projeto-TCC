/**
 * O trabalhador da marca, com o "v" do logo no peito. Desenho oficial da identidade do Confere: não redesenhar.
 * Uso combinado com a dupla: só em casos especiais. No site, aparece no começo do "Assistir" e escondido no ponto final do rodapé (PontoFinal.tsx).
 */
export const TRABALHADOR = {
  /** Do topo do capacete à sola, nas unidades do desenho. */
  altura: 201.5,
  larguraTotal: 152,
  /** Distância da borda esquerda ao eixo do corpo. */
  eixo: 73,
  /** Do topo do desenho (a mão levantada) ao topo do capacete. */
  sobra: 28.5,
};

export function Trabalhador({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="-26 -8 152 232" className={className}>
      <path d="M8 60H84L80 130H14Z" fill="#3F474B" />
      <path d="M28.3 60H64.1L46.7 83.6Z" fill="#23282B" />
      <path d="M13.3 115H80.9L80.4 123H13.7Z" fill="#8E9599" />
      <path d="M8 63.5L-23 101.5L4.5 126L9.5 113.5L-3 102L9.5 86.5Z" fill="#5A6468" />
      <path d="M14 133H45.5L35 206H13ZM48.5 133H80L81 206H59Z" fill="#4A5459" />
      <path d="M35 209V222H0Q0 211 13 209ZM59 209V222H94Q94 211 81 209Z" fill="#6B7377" />
      <path d="M101.5 14.5L108 5.5V-1Q108 -4 111 -4Q114 -4 114 -1V0H119Q123 0 123 4V8Q123 14.5 116.5 14.5Z" fill="#8E9599" />
      <rect x="41.7" y="20.5" width="10" height="9" rx="2" fill="#F2A900" />
      <rect x="24.2" y="36.5" width="45" height="5" rx="2.5" fill="#F2A900" />
      <path d="M8 60H28.3L46.7 83.6L95.2 18H115.1L47 110Z" fill="#ECEAE4" />
      <circle cx="46.7" cy="40" r="15.5" fill="#F2A900" />
    </svg>
  );
}
