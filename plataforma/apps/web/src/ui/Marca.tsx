/**
 * Logo oficial do Confere: símbolo (o visto com a cabeça âmbar) e o nome em curvas.
 * O arquivo é cópia byte a byte de C:\dev\marca-confere\confere-horizontal-cor-fundo-escuro.svg (e o par para fundo claro); não redesenhar,
 * não recolorir e não trocar por texto. Na proporção do arquivo (496,6 × 140), 22 px de altura dão 78 px de largura.
 */
export function Marca({ className = 'h-[22px] w-auto', fundo = 'escuro' }: { className?: string; fundo?: 'claro' | 'escuro' }) {
  return <img src={`/marca/confere-horizontal-cor-fundo-${fundo}.svg`} alt="Confere" width={78} height={22} className={className} />;
}
