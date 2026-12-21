import { createBrowserRouter, Navigate } from 'react-router';
import { ErroRota } from './portal/ErroRota.tsx';
import { Inicio } from './site/Inicio.tsx';

// Cada tela do portal é carregada sob demanda: o site e o login não pagam pelo ECharts.
const carregando = <div aria-busy="true" className="min-h-dvh bg-grafite" />;
const tela = (carregar: () => Promise<Record<string, React.ComponentType>>, nome: string) => async () => ({ Component: (await carregar())[nome]! });

export const roteador = createBrowserRouter([
  { path: '/', element: <Inicio /> },
  { path: '/app/entrar', hydrateFallbackElement: carregando, lazy: tela(() => import('./portal/Entrar.tsx'), 'Entrar') },
  {
    path: '/app',
    hydrateFallbackElement: carregando,
    lazy: tela(() => import('./portal/Layout.tsx'), 'Layout'),
    errorElement: <ErroRota />,
    children: [
      { index: true, lazy: tela(() => import('./portal/VisaoGeral.tsx'), 'VisaoGeral') },
      { path: 'eventos', lazy: tela(() => import('./portal/Eventos.tsx'), 'Eventos') },
      { path: 'eventos/:id', lazy: tela(() => import('./portal/Evento.tsx'), 'Evento') },
      { path: 'incidentes', lazy: tela(() => import('./portal/Incidentes.tsx'), 'Incidentes') },
      { path: 'incidentes/:id', lazy: tela(() => import('./portal/Incidente.tsx'), 'Incidente') },
      { path: 'indicadores', lazy: tela(() => import('./portal/Indicadores.tsx'), 'Indicadores') },
      { path: 'relatorios', lazy: tela(() => import('./portal/Relatorios.tsx'), 'Relatorios') },
      { path: 'auditoria', lazy: tela(() => import('./portal/Auditoria.tsx'), 'Auditoria') },
      { path: '*', element: <Navigate to="/app" replace /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
