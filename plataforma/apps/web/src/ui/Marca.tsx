/** Marca: uma célula do piso com o ponto dos pés. "Do pixel ao piso." */
export function Marca({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 8.5 12 4l9 4.5-9 4.5z" />
      <path d="M7.5 6.25 16.5 10.75M16.5 6.25 7.5 10.75" strokeOpacity="0.45" />
      <path d="M12 13v7" />
      <circle cx="12" cy="20" r="1.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

