import type { DispositivoSaude } from '@sst/contracts';
import { cn } from 'cn';
import type { ReactNode } from 'react';
import { mensagemErro } from '@/api/cliente.ts';
import { useDispositivos } from '@/api/consultas.ts';
import { dataHora, numero, relativo } from '@/lib/formato.ts';
import { CabecalhoPagina, Falha, LinhasCarregando, Painel, Vazio } from '@/ui/marcas.tsx';
import { Link } from 'react-router';
import { Bloco, LINK } from './painel/base.tsx';

function Medidas({ d }: { d: DispositivoSaude }) {
  const m = d.ultimaMetrica;
  const linhas: [string, ReactNode][] = [
    ['Contato', <span key="c" className={cn(!d.online && 'font-semibold text-risco-texto')}>{d.online ? 'recebendo' : 'sem contato'}{d.lastSeenAt ? `, último em ${dataHora(d.lastSeenAt)}` : ', nunca se conectou'}</span>],
    ['Registros esperando a rede', m ? numero(m.outboxPending) : 'sem dado'],
    ['Quadros por segundo', m?.fps != null ? numero(m.fps, 1) : 'sem dado'],
    ['Temperatura', m?.tempC != null ? `${numero(m.tempC, 1)} °C` : 'sem dado'],
    ['Uso do processador', m ? `${numero(m.cpuPct)}%` : 'sem dado'],
    ['Memória em uso', m?.ramUsedGiB != null ? `${numero(m.ramUsedGiB, 1)} GiB` : 'sem dado'],
    ['Espaço livre', m?.diskFreeGiB != null ? `${numero(m.diskFreeGiB, 1)} GiB` : 'sem dado'],
    ['Modelo de detecção', d.modelVersion ?? 'sem dado'],
    ['Programa da placa', d.firmwareVersion ?? 'sem dado'],
    ['Medidas feitas', m ? relativo(m.capturedAt) : 'sem dado'],
  ];
  return (
    <dl className="num">
      {linhas.map(([nome, valor]) => (
        <div key={nome} className="flex flex-wrap justify-between gap-x-4 border-b border-linha px-3.5 py-[9px] last:border-b-0 min-[900px]:justify-start">
          <dt className="text-texto-secundario min-[900px]:w-[220px]">{nome}</dt>
          <dd>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Placa() {
  const { data, isPending, error, refetch } = useDispositivos();
  return (
    <div className="flex max-w-[860px] flex-col gap-3">
      <CabecalhoPagina titulo="Placa e câmera"><Link to="/app/ajustes" className={LINK}>Voltar aos ajustes</Link></CabecalhoPagina>
      {isPending ? <Painel><LinhasCarregando /></Painel> : error ? <Falha solto mensagem={mensagemErro(error)} tentar={() => void refetch()} /> : data.length === 0 ? <Painel><Vazio titulo="Nenhuma placa cadastrada." /></Painel>
        : data.map((d) => <Bloco key={d.id} id={`placa-${d.id}`} titulo={d.name} acoes={<span className="text-texto-secundario">{d.id}</span>}><Medidas d={d} /></Bloco>)}
    </div>
  );
}
