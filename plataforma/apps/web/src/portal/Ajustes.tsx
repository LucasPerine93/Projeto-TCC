import { BLOCOS_PAINEL, ROTULO_PAPEL, type BlocoPainel } from '@sst/contracts';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { usePreferencias, useSair, useSalvarPreferencias, useSessao } from '@/api/consultas.ts';
import { Button } from '@/ui/button.tsx';
import { Aviso, LinhasCarregando } from '@/ui/marcas.tsx';
import { CabecalhoAjustes, CamposGerais, useRascunho } from './ajustes/Gerais.tsx';
import { Bloco } from './painel/base.tsx';
import { ehAdmin, podeTratar } from './permissoes.ts';

const NOME: Record<BlocoPainel, string> = { casos: 'Casos para revisar', mapa: 'Tempo em risco no piso', hora: 'Minutos em risco por hora', zonas: 'Por zona', tratativas: 'Tratativas' };
const LINHA = 'flex min-h-[52px] min-[900px]:min-h-11 items-center gap-[11px] border-b border-linha px-3.5 last:border-b-0';
const CAIXA = 'size-[17px] shrink-0';

function MeuPainel() {
  const { data: usuario } = useSessao();
  const { data: preferencias, isPending, error } = usePreferencias();
  const salvar = useSalvarPreferencias();
  // A lista responde na hora; dois cliques seguidos partem sempre do que está na tela, não do que já foi gravado.
  const [escolhidos, setEscolhidos] = useState<BlocoPainel[] | null>(null);
  if (isPending) return <LinhasCarregando />;
  if (error) return <div className="p-3.5"><Aviso tom="erro">{mensagemErro(error)}</Aviso></div>;
  const visiveis = escolhidos ?? preferencias.blocos;
  const gravar = (blocos: BlocoPainel[]) => {
    setEscolhidos(blocos);
    salvar.mutate({ blocos }, { onError: () => setEscolhidos(null) });
  };
  // Quem não trata ocorrências não tem esse bloco: some da lista, sem mexer no que está gravado.
  const mostrar = (b: BlocoPainel) => b !== 'tratativas' || podeTratar(usuario);
  const ordem = [...visiveis, ...BLOCOS_PAINEL.filter((b) => !visiveis.includes(b))].filter(mostrar);
  const naTela = visiveis.filter(mostrar);
  const mover = (b: BlocoPainel, passo: 1 | -1) => {
    const vizinho = naTela[naTela.indexOf(b) + passo]!;
    gravar(visiveis.map((x) => (x === b ? vizinho : x === vizinho ? b : x)));
  };
  return (
    <>
      <ol>
        <li className={LINHA}>
          <input id="bloco-numeros" type="checkbox" checked disabled className={CAIXA} />
          <label htmlFor="bloco-numeros">Números do período <span className="text-texto-secundario">(sempre visível)</span></label>
        </li>
        {ordem.map((b) => {
          const i = naTela.indexOf(b);
          return (
            <li key={b} className={LINHA}>
              <input id={`bloco-${b}`} type="checkbox" checked={i >= 0} className={CAIXA} onChange={(e) => gravar(e.target.checked ? [...visiveis, b] : visiveis.filter((x) => x !== b))} />
              <label htmlFor={`bloco-${b}`} className="flex min-h-11 flex-1 items-center">{NOME[b]}</label>
              {i >= 0 && (
                <span className="flex gap-2">
                  <Button variant="outline" size="icon-sm" className="border-linha max-[899px]:size-11" disabled={i === 0} aria-label={`Subir ${NOME[b]}`} onClick={() => mover(b, -1)}><ArrowUp aria-hidden strokeWidth={1.5} /></Button>
                  <Button variant="outline" size="icon-sm" className="border-linha max-[899px]:size-11" disabled={i === naTela.length - 1} aria-label={`Descer ${NOME[b]}`} onClick={() => mover(b, 1)}><ArrowDown aria-hidden strokeWidth={1.5} /></Button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="border-t border-linha px-3.5 py-[9px] text-[13px] text-texto-secundario">Tempo sem verificação, falha da placa e o selo de dados simulados não podem ser escondidos.</p>
      {salvar.isError && <div className="border-t border-linha p-3.5"><Aviso tom="erro">{mensagemErro(salvar.error)}</Aviso></div>}
    </>
  );
}

/** Ajustes gerais, que valem para todos, e o que é só de cada pessoa. */
export function Ajustes() {
  const { data: usuario } = useSessao();
  const rascunho = useRascunho();
  const sair = useSair();
  const navegar = useNavigate();
  const telas: [string, string, ReactNode][] = [
    ['/app/ajustes/calculos', 'Como calculamos', 'o que cada número conta e o que fica de fora'],
    ['/app/ajustes/placa', 'Placa e câmera', 'contato, temperatura, modelo e registros esperando a rede'],
    ...(podeTratar(usuario) ? [['/app/ajustes/zonas', 'Zonas', 'desenho no piso, EPI exigido e zona de risco'] as [string, string, ReactNode]] : []),
    ...(ehAdmin(usuario) ? [
      ['/app/ajustes/auditoria', 'Auditoria', 'quem fez o quê e quando'],
      ['/app/ajustes/interessados', 'Interessados', 'contatos do formulário do site'],
    ] as [string, string, ReactNode][] : []),
  ];
  return (
    <>
      <CabecalhoAjustes r={rascunho} />
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-[8_1_600px] flex-col gap-3 max-[899px]:flex-[1_1_100%]">
          <CamposGerais r={rascunho} />
          <Bloco id="aj-telas" titulo="Sistema">
            <ul>
              {telas.map(([para, nome, oque]) => (
                <li key={para} className="border-b border-linha last:border-b-0">
                  <Link to={para} className="flex min-h-11 flex-wrap items-center gap-x-3 px-3.5 py-2 hover:bg-elevada">
                    <span className="font-semibold underline min-[900px]:w-[180px]">{nome}</span>
                    <span className="text-[13px] text-texto-secundario">{oque}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Bloco>
          <Bloco id="aj-conta" titulo="Conta">
            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
              <p>{usuario?.name}<span className="block text-[13px] text-texto-secundario">{usuario && ROTULO_PAPEL[usuario.role]}</span></p>
              <Button variant="outline" className="font-normal max-[899px]:h-11" aria-busy={sair.isPending} onClick={() => sair.mutate(undefined, { onSettled: () => navegar('/app/entrar', { replace: true }) })}>Sair</Button>
            </div>
          </Bloco>
        </div>
        <div className="min-w-0 flex-[4_1_330px]">
          <Bloco id="aj-painel" titulo="Meu painel" acoes={<span className="text-texto-secundario">Só para você</span>}><MeuPainel /></Bloco>
        </div>
      </div>
    </>
  );
}
