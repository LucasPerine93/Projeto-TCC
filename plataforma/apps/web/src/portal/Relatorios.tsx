import { ROTULO_TIPO, type EventType } from '@sst/contracts';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { consulta } from '@/api/cliente.ts';
import { usePlanta } from '@/api/consultas.ts';
import { deCampoLocal, paraCampoLocal } from '@/lib/formato.ts';
import { buttonVariants } from '@/ui/button.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { CabecalhoPagina, Painel } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';

const TODOS = 'todos';
const TIPOS: EventType[] = ['PPE_MISSING', 'ZONE_INTRUSION', 'INDETERMINATE', 'EVENT_RESOLVED'];

export function Relatorios() {
  const { data: planta } = usePlanta();
  const [busca] = useSearchParams();
  // O botão Exportar do Painel manda o período por aqui.
  const inicial = (k: string) => (Number.isNaN(Date.parse(busca.get(k) ?? '')) ? null : busca.get(k));
  const [de, setDe] = useState(() => inicial('de') ?? new Date(Date.now() - 7 * 86_400_000).toISOString());
  const [ate, setAte] = useState(() => inicial('ate') ?? new Date().toISOString());
  const [zona, setZona] = useState(TODOS);
  const [tipo, setTipo] = useState(TODOS);
  const valido = de < ate && new Date(ate).getTime() - new Date(de).getTime() <= 92 * 86_400_000;

  const csv = `/api/v1/portal/relatorios/eventos.csv${consulta({ de, ate, zona: zona === TODOS ? undefined : zona, tipo: tipo === TODOS ? undefined : tipo })}`;
  const pdf = `/api/v1/portal/relatorios/periodo.pdf${consulta({ de, ate })}`;

  return (
    <>
      <CabecalhoPagina titulo="Relatórios" descricao="Arquivos gerados no servidor a partir dos dados gravados. Cada exportação fica registrada na auditoria." />
      <Painel titulo="Período" id="periodo" className="mb-6">
        <div className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-1.5">
            <Label htmlFor="rel-de">De</Label>
            <Input id="rel-de" type="datetime-local" className="w-auto" value={paraCampoLocal(de)} onChange={(e) => e.target.value && setDe(deCampoLocal(e.target.value)!)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rel-ate">Até</Label>
            <Input id="rel-ate" type="datetime-local" className="w-auto" value={paraCampoLocal(ate)} onChange={(e) => e.target.value && setAte(deCampoLocal(e.target.value)!)} />
          </div>
          {!valido && <p role="alert" className="pb-2 text-sm text-risco-texto">O início precisa ser anterior ao fim, em no máximo 92 dias.</p>}
        </div>
      </Painel>

      <div className="grid gap-6 min-[1100px]:grid-cols-2">
        <Painel titulo="Relatório do período (PDF)" id="pdf">
          <div className="space-y-4 p-4 text-sm">
            <p className="text-texto-secundario">Indicadores com a base de cada número, distribuição por tipo de ocorrência, resultado por zona e incidentes abertos no período. Inclui o aviso de dados simulados quando houver.</p>
            <a href={valido ? pdf : undefined} aria-disabled={!valido} download className={buttonVariants({ variant: 'outline', className: !valido ? 'pointer-events-none opacity-45' : '' })}>
              <FileText aria-hidden strokeWidth={1.5} /> Baixar PDF
            </a>
          </div>
        </Painel>

        <Painel titulo="Eventos (CSV)" id="csv">
          <div className="space-y-4 p-4 text-sm">
            <p className="text-texto-secundario">Uma linha por evento, separador ponto e vírgula e vírgula decimal, para abrir direto no Excel em português. Inclui o resumo SHA-256 da evidência, nunca a imagem.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rel-zona">Zona</Label>
                <Select value={zona} onValueChange={setZona}>
                  <SelectTrigger id="rel-zona" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todas</SelectItem>
                    {planta?.zonas.map((z) => <SelectItem key={z.id} value={z.id}>{z.id} · {z.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rel-tipo">Tipo</Label>
                <Select value={tipo} onValueChange={setTipo}>
                  <SelectTrigger id="rel-tipo" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TODOS}>Todos</SelectItem>
                    {TIPOS.map((t) => <SelectItem key={t} value={t}>{ROTULO_TIPO[t]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <a href={valido ? csv : undefined} aria-disabled={!valido} download className={buttonVariants({ variant: 'outline', className: !valido ? 'pointer-events-none opacity-45' : '' })}>
              <FileSpreadsheet aria-hidden strokeWidth={1.5} /> Baixar CSV
            </a>
          </div>
        </Painel>
      </div>
    </>
  );
}
