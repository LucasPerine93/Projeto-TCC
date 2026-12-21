import { ROTULO_PAPEL, ROTULO_TIPO, type EventoResumo } from '@sst/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { mensagemErro } from '@/api/cliente.ts';
import { useCriarIncidente, useUsuarios } from '@/api/consultas.ts';
import { prazoDoDia } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, Instante, TipoEvento } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/ui/sheet.tsx';

const NINGUEM = 'ninguem';

function sugerirTitulo(eventos: EventoResumo[]) {
  const e = eventos[0];
  if (!e) return '';
  return `${ROTULO_TIPO[e.eventType]}${e.zone ? ` em ${e.zone.name}` : ''}`;
}

/** Painel lateral para abrir um incidente a partir de eventos selecionados. */
export function AbrirIncidente({ eventos, aberto, aoFechar }: { eventos: EventoResumo[]; aberto: boolean; aoFechar: (criado?: boolean) => void }) {
  const navegar = useNavigate();
  const criar = useCriarIncidente();
  const { data: usuarios } = useUsuarios(aberto);
  const [titulo, setTitulo] = useState('');
  const [responsavel, setResponsavel] = useState(NINGUEM);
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
      { title: titulo.trim(), eventIds: eventos.map((e) => e.eventId), assignedToId: responsavel === NINGUEM ? null : responsavel, dueAt: prazoDoDia(prazo) },
      {
        onSuccess: ({ id }) => {
          toast.success('Incidente aberto.');
          aoFechar(true);
          navegar(`/app/incidentes/${id}`);
        },
      },
    );
  };

  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent side="right" className="w-full gap-0 border-linha bg-superficie p-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-linha p-6">
          <SheetTitle className="font-serif text-[1.75rem] font-normal">Abrir incidente</SheetTitle>
          <SheetDescription className="text-texto-secundario">
            {eventos.length === 1 ? 'Um evento será vinculado.' : `${eventos.length} eventos serão vinculados.`} O incidente reúne a tratativa: responsável, prazo e ações corretivas.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={enviar} className="flex flex-1 flex-col overflow-y-auto">
          <div className="space-y-5 p-6">
            <div className="space-y-1.5">
              <Label htmlFor="inc-titulo">Título</Label>
              <Input id="inc-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} required minLength={3} />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="inc-resp">Responsável</Label>
                <Select value={responsavel} onValueChange={setResponsavel}>
                  <SelectTrigger id="inc-resp" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NINGUEM}>Definir depois</SelectItem>
                    {usuarios?.filter((u) => u.role !== 'OPERADOR').map((u) => (
                      <SelectItem key={u.id} value={u.id}>{u.name} · {ROTULO_PAPEL[u.role]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inc-prazo">Prazo</Label>
                <Input id="inc-prazo" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Eventos</p>
              <ul className="divide-y divide-linha rounded-sm border border-linha text-[0.8125rem]">
                {eventos.map((e) => (
                  <li key={e.eventId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                    <TipoEvento tipo={e.eventType} />
                    <span className="flex items-center gap-3 text-texto-secundario">
                      {e.zone && <span className="dado">{e.zone.id}</span>}
                      <Instante iso={e.capturedAt} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div aria-live="polite">{criar.isError && <Aviso tom="erro">{mensagemErro(criar.error)}</Aviso>}</div>
          </div>
          <div className="mt-auto flex justify-end gap-2 border-t border-linha p-6">
            <Button type="button" variant="outline" onClick={() => aoFechar()}>Cancelar</Button>
            <Button type="submit" disabled={titulo.trim().length < 3 || criar.isPending} aria-busy={criar.isPending}>
              {criar.isPending ? 'Abrindo…' : 'Abrir incidente'}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
