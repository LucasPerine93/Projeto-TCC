import { createBrowserRouter, Navigate, useLocation, useParams } from 'react-router';
import { ErroRota } from './portal/ErroRota.tsx';
import { Site } from './site/Site.tsx';

// Cada tela do portal é carregada sob demanda: o site e o login não pagam pelo portal. As páginas do site também, menos a inicial.
const carregando = <div aria-busy="true" className="min-h-dvh bg-grafite" />;
const carregandoClaro = <div aria-busy="true" data-tema="claro" className="min-h-dvh bg-grafite" />;
const tela = (carregar: () => Promise<Record<string, React.ComponentType>>, nome: string) => async () => ({ Component: (await carregar())[nome]! });

/** Endereços do portal antigo (D-87): continuam valendo, com o resto do caminho e os filtros. */
const ANTIGAS: Record<string, string> = {
  incidentes: 'tratativas', indicadores: 'analise', gemeo: 'piso', zonas: 'ajustes/zonas', auditoria: 'ajustes/auditoria', interessados: 'ajustes/interessados',
};
function Redireciona() {
  const { pathname, search } = useLocation();
  const [antiga = '', ...resto] = pathname.replace(/^\/app\//, '').split('/');
  return <Navigate to={`/app/${[ANTIGAS[antiga] ?? '', ...resto].join('/')}${search}`} replace />;
}
/** Um registro de `/app/eventos` abre no endereço de hoje; a lista continua sendo a de registros (D-103). */
function RedirecionaEventos() {
  const { '*': resto } = useParams();
  return <Navigate to={`/app/ocorrencias/${resto || 'registros'}${useLocation().search}`} replace />;
}
const RedirecionaCasos = () => <Navigate to={`/app/ocorrencias${useLocation().search}`} replace />;

export const roteador = createBrowserRouter([
  { path: '/', element: <Site /> },
  { path: '/como-funciona', hydrateFallbackElement: carregandoClaro, lazy: tela(() => import('./site/Paginas.tsx'), 'ComoFunciona') },
  { path: '/privacidade', hydrateFallbackElement: carregandoClaro, lazy: tela(() => import('./site/Paginas.tsx'), 'Privacidade') },
  { path: '/contato', hydrateFallbackElement: carregandoClaro, lazy: tela(() => import('./site/Paginas.tsx'), 'PaginaContato') },
  { path: '/app/entrar', hydrateFallbackElement: carregando, lazy: tela(() => import('./portal/Entrar.tsx'), 'Entrar') },
  {
    path: '/app',
    hydrateFallbackElement: carregando,
    lazy: tela(() => import('./portal/Layout.tsx'), 'Layout'),
    errorElement: <ErroRota />,
    children: [
      { index: true, lazy: tela(() => import('./portal/painel/Painel.tsx'), 'Painel') },
      { path: 'ocorrencias', lazy: tela(() => import('./portal/Casos.tsx'), 'Casos') },
      { path: 'ocorrencias/registros', lazy: tela(() => import('./portal/Eventos.tsx'), 'Eventos') },
      { path: 'ocorrencias/casos', element: <RedirecionaCasos /> },
      { path: 'eventos/*', element: <RedirecionaEventos /> },
      { path: 'ocorrencias/:id', lazy: tela(() => import('./portal/caso/Caso.tsx'), 'Caso') },
      { path: 'ocorrencias/:id/registro', lazy: tela(() => import('./portal/Evento.tsx'), 'Evento') },
      { path: 'tratativas', lazy: tela(() => import('./portal/Incidentes.tsx'), 'Incidentes') },
      { path: 'tratativas/:id', lazy: tela(() => import('./portal/Incidente.tsx'), 'Incidente') },
      { path: 'analise', lazy: tela(() => import('./portal/analise/Analise.tsx'), 'Analise') },
      { path: 'relatorios', lazy: tela(() => import('./portal/Relatorios.tsx'), 'Relatorios') },
      { path: 'ajustes', lazy: tela(() => import('./portal/Ajustes.tsx'), 'Ajustes') },
      { path: 'ajustes/calculos', lazy: tela(() => import('./portal/ajustes/Calculos.tsx'), 'Calculos') },
      { path: 'ajustes/placa', lazy: tela(() => import('./portal/Placa.tsx'), 'Placa') },
      { path: 'ajustes/auditoria', lazy: tela(() => import('./portal/Auditoria.tsx'), 'Auditoria') },
      // Fase 5: as telas 3D ficam em pedaços próprios; three e R3F só carregam quando alguém abre o piso.
      { path: 'piso', lazy: tela(() => import('./portal/gemeo/AoVivo.tsx'), 'GemeoAoVivo') },
      { path: 'piso/calor', lazy: tela(() => import('./portal/gemeo/MapaCalor.tsx'), 'MapaCalor') },
      { path: 'piso/replay', lazy: tela(() => import('./portal/gemeo/Replay.tsx'), 'Replay') },
      { path: 'ajustes/zonas', lazy: tela(() => import('./portal/Zonas.tsx'), 'Zonas') },
      { path: 'ajustes/interessados', lazy: tela(() => import('./portal/Interessados.tsx'), 'Interessados') },
      { path: 'ajustes/interessados/:id', lazy: tela(() => import('./portal/Interessados.tsx'), 'Interessado') },
      ...Object.keys(ANTIGAS).map((path) => ({ path: `${path}/*`, element: <Redireciona /> })),
      { path: '*', element: <Navigate to="/app" replace /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
