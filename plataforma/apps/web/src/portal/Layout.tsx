import { ROTULO_PAPEL, type DispositivoSaude, type Tema, type Usuario } from '@sst/contracts';
import { cn } from 'cn';
import { Box, ChartColumn, ClipboardList, FileDown, LayoutDashboard, Menu, SlidersHorizontal, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useDispositivos, usePreferencias, useSair, useSalvarPreferencias, useSessao } from '@/api/consultas.ts';
import { useCanalTempoReal, useTempoReal } from '@/api/tempo-real.ts';
import { diaMes, horaMin } from '@/lib/formato.ts';
import { useTema, useTemaDoPortal } from '@/lib/tema.ts';
import { Button } from '@/ui/button.tsx';
import { Marca } from '@/ui/Marca.tsx';
import { SeloOrigem } from '@/ui/marcas.tsx';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/ui/sheet.tsx';
import { podeTratar } from './permissoes.ts';

type Item = { para: string; rotulo: string; Icone: LucideIcon; fim?: boolean };

const itensDoMenu = (u: Usuario): Item[] => [
  { para: '/app', rotulo: 'Painel', Icone: LayoutDashboard, fim: true },
  { para: '/app/ocorrencias', rotulo: 'Ocorrências', Icone: TriangleAlert },
  { para: '/app/analise', rotulo: 'Análise', Icone: ChartColumn },
  { para: '/app/piso', rotulo: 'Piso 3D', Icone: Box },
  ...(podeTratar(u) ? [{ para: '/app/tratativas', rotulo: 'Tratativas', Icone: ClipboardList }, { para: '/app/relatorios', rotulo: 'Relatórios', Icone: FileDown }] : []),
  { para: '/app/ajustes', rotulo: 'Ajustes', Icone: SlidersHorizontal },
];
/** No celular, os três primeiros ficam na barra de baixo; o resto abre em "Mais". */
const NA_BARRA = 3;

const quando = (iso: string) => (new Date(iso).toDateString() === new Date().toDateString() ? horaMin(iso) : `${diaMes(iso)} às ${horaMin(iso)}`);

function EstadoPlaca({ dispositivos }: { dispositivos: DispositivoSaude[] | undefined }) {
  const canal = useTempoReal((s) => s.canal);
  if (!dispositivos?.length) return null;
  const parados = dispositivos.filter((d) => !d.online);
  const d = parados[0] ?? dispositivos[0]!;
  const texto = canal === 'reconectando' ? 'reconectando ao servidor'
    : parados.length ? `${d.id} sem contato`
      : `${dispositivos.length === 1 ? d.id : `${dispositivos.length} placas`} recebendo${d.lastSeenAt ? `, ${horaMin(d.lastSeenAt)}` : ''}`;
  const bom = canal !== 'reconectando' && !parados.length;
  return (
    <span className="hidden items-center gap-[7px] text-[13px] text-menu min-[900px]:flex">
      <span aria-hidden className={cn('size-[7px] rounded-full', bom ? 'bg-conforme' : 'border border-risco-texto')} />
      {texto}
    </span>
  );
}

/** Falha da placa ocupa uma linha própria em qualquer tela do portal: ninguém consegue esconder. */
function FaixaSemContato({ dispositivos }: { dispositivos: DispositivoSaude[] | undefined }) {
  const parados = dispositivos?.filter((d) => !d.online) ?? [];
  return (
    <div role="status">
      {parados.length > 0 && (
        <p className="border-b border-linha bg-superficie px-3 py-2 text-risco-texto min-[900px]:px-5">
          {parados.map((d) => (d.lastSeenAt ? `${d.id} sem contato desde ${quando(d.lastSeenAt)}` : `${d.id} nunca se conectou`)).join('. ')}
        </p>
      )}
    </div>
  );
}

function BotaoTema({ tema, aoTrocar, className }: { tema: Tema; aoTrocar: (t: Tema) => void; className?: string }) {
  return (
    <button type="button" onClick={() => aoTrocar(tema === 'claro' ? 'escuro' : 'claro')}
      className={cn('min-h-8 cursor-pointer rounded-sm border border-fraca px-2.5 text-[13px] text-texto hover:border-texto', className)}>
      {tema === 'claro' ? 'Tema escuro' : 'Tema claro'}
    </button>
  );
}

export function Layout() {
  const { data: usuario, isPending } = useSessao();
  const local = useLocation();
  const navegar = useNavigate();
  const sair = useSair();
  const [maisAberto, setMaisAberto] = useState(false);
  useCanalTempoReal(!!usuario);
  const { data: dispositivos } = useDispositivos();

  const tema = useTemaDoPortal();
  const definirTema = useTema((s) => s.definir);
  const { data: preferencias } = usePreferencias(!!usuario);
  const salvar = useSalvarPreferencias();
  const gravado = preferencias?.tema;
  useEffect(() => {
    if (gravado) definirTema(gravado);
  }, [gravado, definirTema]);
  const trocarTema = (t: Tema) => {
    definirTema(t);
    salvar.mutate({ tema: t });
  };

  if (isPending) return <div aria-busy="true" className="min-h-dvh bg-grafite" />;
  if (!usuario) return <Navigate to={`/app/entrar?para=${encodeURIComponent(local.pathname + local.search)}`} replace />;

  const itens = itensDoMenu(usuario);
  const barra = itens.slice(0, NA_BARRA);
  const mais = itens.slice(NA_BARRA);
  const emMais = mais.some((i) => local.pathname.startsWith(i.para));
  // Os contatos de Interessados vêm de pessoas reais pelo formulário do site: ali o selo não vale.
  const telaDeContatosReais = /^\/app\/ajustes\/interessados(\/|$)/.test(local.pathname);
  const simulado = !telaDeContatosReais && (dispositivos?.some((d) => d.simulado) ?? false);
  const encerrar = () => sair.mutate(undefined, { onSettled: () => navegar('/app/entrar', { replace: true }) });

  return (
    <div className="min-h-dvh text-sm leading-[1.4]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-texto focus:px-3 focus:py-2 focus:text-superficie">
        Pular para o conteúdo
      </a>
      {/* Cabeçalho e barra de baixo são escuros nos dois temas. */}
      <header data-tema="escuro" className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-[22px] bg-superficie px-3.5 min-[900px]:min-h-12 min-[900px]:justify-start min-[900px]:px-5">
        <Link to="/app" className="flex min-h-12 items-center"><Marca className="h-[27px] w-auto" /></Link>
        <nav aria-label="Portal" className="hidden flex-auto flex-wrap min-[900px]:flex">
          {itens.map(({ para, rotulo, fim }) => (
            <NavLink key={para} to={para} end={fim ?? false}
              className={({ isActive }) => cn('flex min-h-12 items-center border-y-[3px] border-transparent px-[13px]', isActive ? 'border-b-texto text-white' : 'text-menu hover:text-white')}>
              {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-[22px] min-[900px]:min-h-12">
          <EstadoPlaca dispositivos={dispositivos} />
          {simulado && <SeloOrigem className="h-auto rounded-none px-[7px] py-0.5 font-sans text-[13px]" />}
          <BotaoTema tema={tema} aoTrocar={trocarTema} className="hidden min-[900px]:block" />
        </div>
      </header>
      <FaixaSemContato dispositivos={dispositivos} />

      <main id="conteudo" tabIndex={-1} className="px-3 pt-3 pb-[84px] outline-none min-[900px]:px-5 min-[900px]:pt-3.5 min-[900px]:pb-6">
        <Outlet />
      </main>

      <nav aria-label="Portal" data-tema="escuro" className="fixed inset-x-0 bottom-0 z-30 flex bg-superficie pb-[env(safe-area-inset-bottom)] min-[900px]:hidden">
        {barra.map(({ para, rotulo, Icone, fim }) => (
          <NavLink key={para} to={para} end={fim ?? false} className={({ isActive }) => classeBarra(isActive)}>
            <Icone aria-hidden className="size-5" strokeWidth={1.7} />
            {rotulo}
          </NavLink>
        ))}
        <Sheet open={maisAberto} onOpenChange={setMaisAberto}>
          <SheetTrigger className={classeBarra(emMais)}>
            <Menu aria-hidden className="size-5" strokeWidth={1.7} />
            Mais
          </SheetTrigger>
          <SheetContent side="bottom" className="gap-0 border-linha bg-superficie pb-[calc(12px+env(safe-area-inset-bottom))] text-sm">
            <SheetTitle className="border-b border-linha px-3.5 py-3 text-[15px] font-semibold">Mais</SheetTitle>
            <SheetDescription className="sr-only">Outras telas do portal e a sua conta</SheetDescription>
            <ul>
              {mais.map(({ para, rotulo, Icone }) => (
                <li key={para} className="border-b border-linha">
                  <NavLink to={para} onClick={() => setMaisAberto(false)} className={({ isActive }) => cn('flex min-h-12 items-center gap-3 px-3.5', isActive && 'font-semibold')}>
                    <Icone aria-hidden className="size-5" strokeWidth={1.7} />
                    {rotulo}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2 px-3.5 pt-3">
              <p className="min-w-0 flex-1 basis-full pb-1">
                {usuario.name}
                <span className="block text-[13px] text-texto-secundario">{ROTULO_PAPEL[usuario.role]}</span>
              </p>
              <BotaoTema tema={tema} aoTrocar={trocarTema} className="min-h-11 flex-1 border-borda-controle text-sm" />
              <Button variant="outline" className="h-11 flex-1 font-normal" onClick={encerrar} aria-busy={sair.isPending}>Sair</Button>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </div>
  );
}

const classeBarra = (ativo: boolean) =>
  cn('flex min-h-[58px] flex-1 cursor-pointer flex-col items-center justify-center gap-[3px] border-t-[3px] pb-[3px] text-xs', ativo ? 'border-t-texto text-white' : 'border-t-transparent text-menu');
