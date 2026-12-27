import { rotuloDoTipo, type EventoResumo } from '@sst/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { mensagemErro } from '@/api/cliente.ts';
import { useCriarIncidente, useUsuarios } from '@/api/consultas.ts';
import { prazoDoDia } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Aviso, Instante, TipoEvento } from '@/ui/marcas.tsx';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/ui/sheet.tsx';
import { quantosRegistros } from './painel/Casos.tsx';
import { CAMPO } from './painel/Filtros.tsx';

function sugerirTitulo(eventos: EventoResumo[]) {
  const e = eventos[0];
  if (!e) return '';
  return `${rotuloDoTipo(e.eventType, e.ppe)}${e.zone ? `, ${e.zone.name}` : ''}`;
}

/** Painel lateral para abrir uma tratativa com os registros marcados. */
export function AbrirIncidente({ eventos, aberto, aoFechar }: { eventos: EventoResumo[]; aberto: boolean; aoFechar: (criado?: boolean) => void }) {
  const navegar = useNavigate();
  const criar = useCriarIncidente();
  const { data: usuarios } = useUsuarios(aberto);
  const [titulo, setTitulo] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [prazo, setPrazo] = useState('');

  useEffect(() => {
    if (aberto) {
      setTitulo(sugerirTitulo(eventos));
      criar.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    criar.mutate(
      { title: titulo.trim(), eventIds: eventos.map((e) => e.eventId), assignedToId: responsavel || null, dueAt: prazoDoDia(prazo) },
      {
        onSuccess: ({ id }) => {
          toast.success('Tratativa aberta.');
          aoFechar(true);
          navegar(`/app/tratativas/${id}`);
        },
      },
    );
  };

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent side="right" className="w-full gap-0 border-linha bg-superficie p-0 text-sm sm:max-w-[440px]">
        <SheetHeader className="border-b border-linha px-3.5 py-3">
          <SheetTitle className="text-lg leading-snug font-semibold">Abrir tratativa</SheetTitle>
          <SheetDescription className="text-texto-secundario">Com {quantosRegistros(eventos.length)}.</SheetDescription>
        </SheetHeader>
        <form onSubmit={enviar} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5">
            <label className="text-texto-secundario">Título
              <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} required minLength={3} className={CAMPO} />
            </label>
            <label className="text-texto-secundario">Responsável
              <select value={responsavel} onChange={(e) => setResponsavel(e.target.value)} className={CAMPO}>
                <option value="">Definir depois</option>
                {usuarios?.filter((u) => u.role !== 'OPERADOR').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label>
            <label className="text-texto-secundario">Prazo
              <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className={CAMPO} />
            </label>
            <div>
              <p className="mb-1 text-texto-secundario">Registros</p>
              <ul className="divide-y divide-linha border border-linha">
                {eventos.map((e) => (
                  <li key={e.eventId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-3 py-2">
                    <TipoEvento tipo={e.eventType} ppe={e.ppe} />
                    <span className="text-texto-secundario">{e.zone ? `${e.zone.name}, ` : ''}<Instante iso={e.capturedAt} /></span>
                  </li>
                ))}
              </ul>
            </div>
            <div aria-live="polite">{criar.isError && <Aviso tom="erro">{mensagemErro(criar.error)}</Aviso>}</div>
          </div>
          <div className="flex justify-end gap-2 border-t border-linha p-3.5">
            <Button type="button" variant="outline" onClick={() => aoFechar()}>Cancelar</Button>
            <Button type="submit" disabled={titulo.trim().length < 3 || criar.isPending} aria-busy={criar.isPending}>{criar.isPending ? 'Abrindo' : 'Abrir tratativa'}</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
