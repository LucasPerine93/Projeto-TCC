import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './estilo.css';

// Página técnica provisória da Fase 1: nenhuma tela é desenhada antes da aprovação do DESIGN.md.
function Fundacao() {
  const [saude, setSaude] = useState('verificando…');
  useEffect(() => {
    fetch('/api/v1/health')
      .then((r) => r.json())
      .then((s: { status: string; database: string }) => setSaude(`API ${s.status}, banco ${s.database}`))
      .catch(() => setSaude('API indisponível'));
  }, []);
  return (
    <main className="p-8">
      <h1>Plataforma SST Edge: fundação</h1>
      <p role="status">{saude}</p>
    </main>
  );
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><Fundacao /></StrictMode>);
