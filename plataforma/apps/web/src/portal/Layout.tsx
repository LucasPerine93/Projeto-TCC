import { ROTULO_PAPEL } from '@sst/contracts';
import { cn } from 'cn';
import { Box, ChartColumn, ClipboardList, FileDown, Gauge, Inbox, LogOut, Menu, Rows3, ScrollText, Shapes, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useDispositivos, useSair, useSessao } from '@/api/consultas.ts';
import { useCanalTempoReal, useTempoReal } from '@/api/tempo-real.ts';
import { Button } from '@/ui/button.tsx';
import { IndicadorCanal, SeloOrigem } from '@/ui/marcas.tsx';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/ui/sheet.tsx';
import { ehAdmin, podeTratar } from './permissoes.ts';
import { Marca } from '@/ui/Marca.tsx';

type Item = { para: string; rotulo: string; Icone: LucideIcon; fim?: boolean };

function Navegacao({ itens, aoNavegar }: { itens: Item[]; aoNavegar?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {itens.map(({ para, rotulo, Icone, fim }) => (
        <li key={para}>
          <NavLink
            to={para}
            end={fim}
            onClick={aoNavegar}
            className={({ isActive }) =>
              cn(
                'flex h-9 items-center gap-3 rounded-sm px-3 text-sm transition-colors duration-150',
                isActive ? 'bg-elevada font-medium text-texto' : 'text-texto-secundario hover:bg-elevada/60 hover:text-texto',
              )
            }
          >
            <Icone aria-hidden className="size-4" strokeWidth={1.5} />
            {rotulo}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export function Layout() {
  const { data: usuario, isPending } = useSessao();
  const local = useLocation();
  const navegar = useNavigate();
  const sair = useSair();
  const [menuAberto, setMenuAberto] = useState(false);
  useCanalTempoReal(!!usuario);
  const canal = useTempoReal((s) => s.canal);
  const { data: dispositivos } = useDispositivos();

  if (isPending) return <div aria-busy="true" className="min-h-dvh bg-grafite" />;
  if (!usuario) return <Navigate to={`/app/entrar?para=${encodeURIComponent(local.pathname + local.search)}`} replace />;

  const itens: Item[] = [
    { para: '/app', rotulo: 'Visão geral', Icone: Gauge, fim: true },
    { para: '/app/gemeo', rotulo: 'Gêmeo digital', Icone: Box },
    { para: '/app/eventos', rotulo: 'Linha do tempo', Icone: Rows3 },
    ...(podeTratar(usuario) ? [{ para: '/app/incidentes', rotulo: 'Incidentes', Icone: ClipboardList }] : []),
    { para: '/app/indicadores', rotulo: 'Indicadores', Icone: ChartColumn },
    ...(podeTratar(usuario) ? [{ para: '/app/zonas', rotulo: 'Zonas', Icone: Shapes }] : []),
    ...(podeTratar(usuario) ? [{ para: '/app/relatorios', rotulo: 'Relatórios', Icone: FileDown }] : []),
    ...(ehAdmin(usuario) ? [{ para: '/app/auditoria', rotulo: 'Auditoria', Icone: ScrollText }] : []),
    ...(ehAdmin(usuario) ? [{ para: '/app/interessados', rotulo: 'Interessados', Icone: Inbox }] : []),
  ];
  // Os contatos de Interessados vêm de pessoas reais pelo formulário do site: ali o selo não vale.
  const telaDeContatosReais = /^\/app\/interessados(\/|$)/.test(local.pathname);
  const simulado = !telaDeContatosReais && (dispositivos?.some((d) => d.simulado) ?? false);
  const encerrar = () => sair.mutate(undefined, { onSettled: () => navegar('/app/entrar', { replace: true }) });

  const rodape = (
    <div className="border-t border-linha px-3 pt-4">
      <p className="text-sm leading-snug font-medium text-balance break-words">{usuario.name}</p>
      <p className="text-xs text-texto-secundario">{ROTULO_PAPEL[usuario.role]}</p>
      <Button variant="ghost" size="sm" className="mt-3 -ml-3" onClick={encerrar} aria-busy={sair.isPending}>
        <LogOut aria-hidden strokeWidth={1.5} /> Sair
      </Button>
    </div>
  );

  return (
    <div className="min-h-dvh min-[900px]:grid min-[900px]:grid-cols-[220px_minmax(0,1fr)]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-texto focus:px-3 focus:py-2 focus:text-grafite">
        Pular para o conteúdo
      </a>
      <div className="hidden border-r border-linha bg-superficie min-[900px]:block">
      <aside className="sticky top-0 flex h-dvh flex-col py-4">
        <NavLink to="/app" className="mb-6 flex items-center gap-2.5 px-6 text-[0.9375rem] font-semibold">
          <Marca />
        </NavLink>
        <nav aria-label="Portal" className="flex-1 px-3">
          <Navegacao itens={itens} />
        </nav>
        <div className="px-3">{rodape}</div>
      </aside>
      </div>

      <div className="min-w-0">
        <div className="sticky top-0 z-20 flex h-12 items-center gap-3 border-b border-linha bg-grafite/95 px-4 min-[900px]:px-8">
          <Sheet open={menuAberto} onOpenChange={setMenuAberto}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="min-[900px]:hidden" aria-label="Abrir menu">
                <Menu strokeWidth={1.5} />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[260px] border-linha bg-superficie p-0">
              <SheetTitle className="flex items-center gap-2.5 px-6 pt-5 text-[0.9375rem] font-semibold">
                <Marca />
              </SheetTitle>
              <SheetDescription className="sr-only">Seções do portal</SheetDescription>
              <nav aria-label="Portal" className="mt-4 flex-1 px-3">
                <Navegacao itens={itens} aoNavegar={() => setMenuAberto(false)} />
              </nav>
              <div className="px-3 pb-5">{rodape}</div>
            </SheetContent>
          </Sheet>
          <span className="flex items-center gap-2 text-sm font-semibold min-[900px]:hidden">
            <Marca />
          </span>
          <div className="ml-auto flex items-center gap-2">
            <IndicadorCanal canal={canal} />
            {simulado && <SeloOrigem />}
          </div>
        </div>
        <main id="conteudo" tabIndex={-1} className="px-4 py-6 min-[900px]:px-8 min-[900px]:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
