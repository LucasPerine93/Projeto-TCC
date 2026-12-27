import { ROTULO_TIPO, type EventType } from '@sst/contracts';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { consulta } from '@/api/cliente.ts';
import { usePlanta, useSessao } from '@/api/consultas.ts';
import { deCampoLocal, paraCampoLocal } from '@/lib/formato.ts';
import { buttonVariants } from '@/ui/button.tsx';
import { CabecalhoPagina, SemPermissao } from '@/ui/marcas.tsx';
import { Bloco } from './painel/base.tsx';
import { CAMPO } from './painel/Filtros.tsx';
import { podeTratar } from './permissoes.ts';

const TIPOS: EventType[] = ['ZONE_INTRUSION', 'PPE_MISSING', 'INDETERMINATE', 'EVENT_RESOLVED'];

function Baixar({ endereco, valido, children }: { endereco: string; valido: boolean; children: ReactNode }) {
  return <a href={valido ? endereco : undefined} aria-disabled={!valido} download className={buttonVariants({ variant: 'outline', className: !valido ? 'pointer-events-none self-start opacity-45' : 'self-start' })}>{children}</a>;
}

export function Relatorios() {
  const { data: usuario } = useSessao();
  if (!podeTratar(usuario)) return <SemPermissao titulo="Relatórios">Só o técnico de segurança do trabalho e a administração baixam relatórios.</SemPermissao>;
  return <Arquivos />;
}

function Arquivos() {
  const { data: planta } = usePlanta();
  const [busca] = useSearchParams();
  // O botão Exportar do Painel e da Análise manda o período por aqui.
  const inicial = (k: string) => (Number.isNaN(Date.parse(busca.get(k) ?? '')) ? null : busca.get(k));
  const [de, setDe] = useState(() => inicial('de') ?? new Date(Date.now() - 7 * 86_400_000).toISOString());
  const [ate, setAte] = useState(() => inicial('ate') ?? new Date().toISOString());
  const [zona, setZona] = useState('');
  const [tipo, setTipo] = useState('');
  const valido = de < ate && new Date(ate).getTime() - new Date(de).getTime() <= 92 * 86_400_000;

  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Relatórios" />
      <Bloco id="periodo" titulo="Período">
        <div className="flex flex-wrap gap-3 p-3.5">
          <label className="text-texto-secundario max-[899px]:w-full">De
            <input type="datetime-local" className={CAMPO} value={paraCampoLocal(de)} onChange={(e) => e.target.value && setDe(deCampoLocal(e.target.value)!)} />
          </label>
          <label className="text-texto-secundario max-[899px]:w-full">Até
            <input type="datetime-local" className={CAMPO} value={paraCampoLocal(ate)} onChange={(e) => e.target.value && setAte(deCampoLocal(e.target.value)!)} />
          </label>
          {!valido && <p role="alert" className="self-end pb-2 text-risco-texto">O início precisa vir antes do fim, em no máximo 92 dias.</p>}
        </div>
      </Bloco>

      <div className="grid items-start gap-3 min-[900px]:grid-cols-2">
        <Bloco id="pdf" titulo="Relatório do período (PDF)">
          <div className="flex flex-col gap-3 p-3.5">
            <p className="text-texto-secundario">Os números e gráficos da Análise, com todas as zonas e turnos, a taxa de conformidade com a definição e as tratativas abertas no período.</p>
            <Baixar valido={valido} endereco={`/api/v1/portal/relatorios/periodo.pdf${consulta({ de, ate })}`}><FileText aria-hidden strokeWidth={1.5} /> Baixar PDF</Baixar>
          </div>
        </Bloco>
        <Bloco id="csv" titulo="Registros em planilha (CSV)">
          <div className="flex flex-col gap-3 p-3.5">
            <p className="text-texto-secundario">Um registro por linha, pronto para abrir no Excel. Leva o resumo SHA-256 da evidência, nunca a foto.</p>
            <div className="grid gap-3 min-[600px]:grid-cols-2">
              <label className="text-texto-secundario">Zona
                <select value={zona} onChange={(e) => setZona(e.target.value)} className={CAMPO}>
                  <option value="">Todas</option>
                  {planta?.zonas.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                </select>
              </label>
              <label className="text-texto-secundario">Tipo
                <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={CAMPO}>
                  <option value="">Todos</option>
                  {TIPOS.map((t) => <option key={t} value={t}>{ROTULO_TIPO[t]}</option>)}
                </select>
              </label>
            </div>
            <Baixar valido={valido} endereco={`/api/v1/portal/relatorios/eventos.csv${consulta({ de, ate, zona, tipo })}`}><FileSpreadsheet aria-hidden strokeWidth={1.5} /> Baixar CSV</Baixar>
          </div>
        </Bloco>
      </div>
      <p className="text-[13px] text-texto-secundario">Cada arquivo baixado vai para a auditoria.</p>
    </div>
  );
}
