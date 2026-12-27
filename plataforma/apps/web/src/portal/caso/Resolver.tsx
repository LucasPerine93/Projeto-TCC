import { acoesSugeridas, horaLocal, ROTULO_MOTIVO, somarDias, type CasoDetalhe, type MotivoRevisao, type PedidoResolverCaso } from '@sst/contracts';
import { cn } from 'cn';
import { useState, type FormEvent } from 'react';
import { useAjustes, useUsuarios } from '@/api/consultas.ts';
import { prazoDoDia } from '@/lib/formato.ts';
import { CONTROLE } from '../painel/Filtros.tsx';

const CAMPO = cn(CONTROLE, 'mt-1 block w-full cursor-auto px-2.5 min-[900px]:min-h-[38px]');
const BOTAO = cn(CONTROLE, 'flex-1 bg-transparent px-3 min-[900px]:min-h-[38px]');
const PRINCIPAL = 'min-h-11 cursor-pointer rounded-sm bg-texto px-3 font-semibold text-superficie disabled:cursor-default disabled:opacity-60 min-[900px]:min-h-[42px]';
const MOTIVOS = Object.keys(ROTULO_MOTIVO) as MotivoRevisao[];

export function Resolver({ c, enviando, aoResolver }: { c: CasoDetalhe; enviando: boolean; aoResolver: (p: PedidoResolverCaso) => void }) {
  const sugestoes = acoesSugeridas(c);
  const { data: usuarios } = useUsuarios();
  const { data: ajustes } = useAjustes();
  const [acao, setAcao] = useState(0);
  const [outra, setOutra] = useState('');
  const [dono, setDono] = useState('');
  const [prazo, setPrazo] = useState<string | null>(null);
  const [errada, setErrada] = useState(false);
  const [motivo, setMotivo] = useState<MotivoRevisao | ''>('');
  const [nota, setNota] = useState('');
  const hoje = horaLocal(new Date()).dia;
  const padrao = ajustes?.prazoTratativaDias.valor;
  const valorPrazo = prazo ?? (padrao == null ? '' : somarDias(hoje, padrao));
  const eventIds = c.registrosLista.map((r) => r.eventId);

  const tratar = (e: FormEvent) => {
    e.preventDefault();
    const s = sugestoes[acao] ?? { kind: 'OTHER' as const, descricao: outra.trim() };
    aoResolver({ desfecho: 'TRATATIVA', eventIds, acao: { kind: s.kind, description: s.descricao, ownerId: dono, dueAt: prazoDoDia(valorPrazo) } });
  };
  const marcar = (e: FormEvent) => {
    e.preventDefault();
    if (motivo) aoResolver({ desfecho: 'DETECCAO_ERRADA', eventIds, reason: motivo, ...(nota.trim() && { note: nota.trim() }) });
  };

  if (errada) {
    return (
      <form onSubmit={marcar} className="flex flex-col gap-3 p-3.5">
        <label className="text-texto-secundario">Motivo
          <select autoFocus required value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoRevisao)} className={CAMPO}>
            <option value="">Escolher</option>
            {MOTIVOS.map((m) => <option key={m} value={m}>{ROTULO_MOTIVO[m]}</option>)}
          </select>
        </label>
        <label className="text-texto-secundario">Observação (opcional)
          <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} rows={2} className={cn(CAMPO, 'py-2')} />
        </label>
        <p className="text-[13px] text-texto-secundario">Marcar não muda o tempo em risco. Não escreva nome de pessoas.</p>
        <button type="submit" disabled={enviando} className={PRINCIPAL}>Marcar detecção errada</button>
        <button type="button" onClick={() => setErrada(false)} className={cn(BOTAO, 'flex-none')}>Cancelar</button>
      </form>
    );
  }
  return (
    <form onSubmit={tratar} className="flex flex-col gap-3 p-3.5">
      <fieldset className="flex flex-col min-[900px]:gap-[9px]">
        <legend className="pb-[7px] text-texto-secundario">Ação</legend>
        {[...sugestoes.map((s) => s.descricao), 'Outra ação'].map((texto, i) => (
          <label key={texto} className="flex min-h-11 cursor-pointer items-center gap-[9px] min-[900px]:min-h-[26px]">
            <input type="radio" name="acao" checked={acao === i} onChange={() => setAcao(i)} className="size-4" />{texto}
          </label>
        ))}
        {acao === sugestoes.length && (
          <label className="text-texto-secundario">Qual ação
            <input autoFocus required minLength={3} maxLength={500} value={outra} onChange={(e) => setOutra(e.target.value)} className={CAMPO} />
          </label>
        )}
      </fieldset>
      <label className="text-texto-secundario">Responsável
        <select required value={dono} onChange={(e) => setDono(e.target.value)} className={CAMPO}>
          <option value="">Escolher</option>
          {usuarios?.filter((u) => u.role !== 'OPERADOR').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </label>
      <label className="text-texto-secundario">Prazo
        <input type="date" required min={hoje} value={valorPrazo} onChange={(e) => setPrazo(e.target.value)} className={CAMPO} />
      </label>
      <button type="submit" disabled={enviando} aria-busy={enviando} className={PRINCIPAL}>Abrir tratativa</button>
      <div className="flex gap-2">
        <button type="button" disabled={enviando} className={BOTAO} onClick={() => aoResolver({ desfecho: 'REGISTRO', eventIds })}>Só registrar</button>
        <button type="button" disabled={enviando} className={BOTAO} onClick={() => setErrada(true)}>Detecção errada</button>
      </div>
    </form>
  );
}
