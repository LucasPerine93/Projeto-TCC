import { CAMPO_ARMADILHA, LIMITES_INTERESSE, PedidoInteresse } from '@sst/contracts';
import { cn } from 'cn';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, ErroApi } from '@/api/cliente.ts';
import { EmailDoProjeto } from './EmailDoProjeto.tsx';

type Campo = 'mensagem' | 'nome' | 'email' | 'autorizacao';
type Valores = { mensagem: string; nome: string; email: string; autorizacao: boolean };
type Erros = Partial<Record<Campo, string>>;
type Envio = { estado: 'parado' } | { estado: 'enviando' } | { estado: 'enviado' } | { estado: 'falhou'; mensagem: string };

const VAZIO: Valores = { mensagem: '', nome: '', email: '', autorizacao: false };
/** Na ordem da tela: o foco vai para o primeiro campo com erro. */
const ORDEM: Campo[] = ['mensagem', 'nome', 'email', 'autorizacao'];
const MAX = LIMITES_INTERESSE.mensagem;
const CONTROLE = 'w-full min-h-12 rounded-sm border border-borda-controle bg-campo px-3 text-base font-normal hover:border-texto-secundario aria-invalid:border-risco-texto';
const MOTIVOS = [
  { nome: 'Ver funcionando', texto: 'Quero ver o Confere funcionando. Posso em: ' },
  { nome: 'Tirar uma dúvida', texto: 'Tenho uma dúvida sobre ' },
  { nome: 'Dar uma opinião', texto: 'Vi o site e achei que ' },
];

const ERRO_ENVIO = {
  limite: 'Muitos envios a partir desta rede. Tente de novo mais tarde. Seu texto continua aqui.',
  rede: 'Não foi possível enviar agora. Seu texto continua aqui; tente de novo em instantes.',
  recusa: 'Alguns campos não passaram na conferência. Revise os campos marcados.',
};

function mensagemDoCampo(campo: Campo, v: Valores): string {
  if (campo === 'nome') return 'Informe seu nome.';
  if (campo === 'email') return 'Informe um e-mail válido, como nome@exemplo.com.';
  if (campo === 'autorizacao') return 'Marque a autorização para enviar.';
  const sobra = v.mensagem.trim().length - MAX;
  return sobra > 0 ? `A mensagem passou de 2.000 caracteres (${sobra.toLocaleString('pt-BR')} a mais).` : 'Escreva uma mensagem.';
}

/** Mesmas regras da API (contrato compartilhado), com as mensagens do site. */
function conferir(v: Valores): Erros {
  const r = PedidoInteresse.safeParse(v);
  if (r.success) return {};
  const erros: Erros = {};
  for (const i of r.error.issues) {
    const campo = i.path[0] as Campo;
    if (ORDEM.includes(campo) && !erros[campo]) erros[campo] = mensagemDoCampo(campo, v);
  }
  return erros;
}

export function FormularioContato() {
  const [valores, setValores] = useState<Valores>(VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [tentou, setTentou] = useState(false);
  const [envio, setEnvio] = useState<Envio>({ estado: 'parado' });
  const formulario = useRef<HTMLFormElement>(null);
  const campoMensagem = useRef<HTMLTextAreaElement>(null);
  const armadilha = useRef<HTMLInputElement>(null);
  const sucesso = useRef<HTMLDivElement>(null);
  const id = useId();

  // Leva o foco para a confirmação depois que ela existe no DOM: o leitor de tela anuncia e o teclado continua dali.
  useEffect(() => {
    if (envio.estado === 'enviado') sucesso.current?.focus();
  }, [envio.estado]);

  const mudar = <K extends keyof Valores>(campo: K, valor: Valores[K]) => {
    const novos = { ...valores, [campo]: valor };
    setValores(novos);
    // Depois da primeira tentativa, o erro some assim que o campo fica certo.
    if (tentou) setErros(conferir(novos));
    if (envio.estado === 'falhou') setEnvio({ estado: 'parado' });
  };

  const comecar = (texto: string) => {
    // Só troca o começo pronto; o que a pessoa escreveu nunca é apagado.
    if (!valores.mensagem.trim() || MOTIVOS.some((m) => m.texto === valores.mensagem)) mudar('mensagem', texto);
    requestAnimationFrame(() => {
      campoMensagem.current?.focus();
      campoMensagem.current?.setSelectionRange(99_999, 99_999);
    });
  };

  const focarPrimeiro = (e: Erros) => {
    const primeiro = ORDEM.find((c) => e[c]);
    if (primeiro) formulario.current?.querySelector<HTMLElement>(`[name="${primeiro}"]`)?.focus();
  };

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (envio.estado === 'enviando') return;
    setTentou(true);
    const encontrados = conferir(valores);
    setErros(encontrados);
    if (Object.keys(encontrados).length) return focarPrimeiro(encontrados);

    setEnvio({ estado: 'enviando' });
    try {
      await api('/interesse', { method: 'POST', json: { ...valores, [CAMPO_ARMADILHA]: armadilha.current?.value || undefined } });
      setValores(VAZIO);
      setTentou(false);
      setEnvio({ estado: 'enviado' });
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'RATE_LIMITED') return setEnvio({ estado: 'falhou', mensagem: ERRO_ENVIO.limite });
      if (e instanceof ErroApi && e.codigo === 'SCHEMA_INVALID' && Array.isArray(e.detalhe)) {
        const doServidor: Erros = {};
        for (const d of e.detalhe as { path?: string }[]) {
          const campo = d.path?.split('.')[0] as Campo;
          if (ORDEM.includes(campo)) doServidor[campo] = mensagemDoCampo(campo, valores);
        }
        setErros(doServidor);
        setEnvio({ estado: 'falhou', mensagem: ERRO_ENVIO.recusa });
        return focarPrimeiro(doServidor);
      }
      setEnvio({ estado: 'falhou', mensagem: ERRO_ENVIO.rede });
    }
  }

  if (envio.estado === 'enviado')
    return (
      <div ref={sucesso} tabIndex={-1} role="status" className="border bg-superficie p-7">
        <p className="titulo text-xl">Recebido</p>
        <p className="mt-2 text-texto-secundario">Obrigado pelo interesse. A dupla vai ler sua mensagem e responder pelo e-mail informado.</p>
        <button type="button" onClick={() => setEnvio({ estado: 'parado' })} className="mt-5 min-h-11 rounded-sm border border-borda-controle px-4">Enviar outra mensagem</button>
      </div>
    );

  const enviando = envio.estado === 'enviando';
  const ligar = (campo: Campo) => ({
    id: `${id}-${campo}`, name: campo,
    ...(erros[campo] && { 'aria-invalid': true, 'aria-describedby': `${id}-${campo}-erro` }),
  });
  return (
    <form ref={formulario} noValidate onSubmit={enviar} aria-label="Fale com a gente" aria-busy={enviando} className="grid gap-5">
      <fieldset>
        <legend className="mb-2 font-semibold">O que você quer?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {MOTIVOS.map((m) => <button key={m.nome} type="button" aria-pressed={valores.mensagem.startsWith(m.texto)} onClick={() => comecar(m.texto)} className={cn('min-h-12 rounded-sm border px-3 font-semibold', valores.mensagem.startsWith(m.texto) ? 'border-texto bg-texto text-grafite' : 'border-borda-controle bg-campo hover:border-texto')}>{m.nome}</button>)}
        </div>
      </fieldset>
      <Rotulado id={`${id}-mensagem`} rotulo="Mensagem" erro={erros.mensagem}>
        <textarea {...ligar('mensagem')} ref={campoMensagem} rows={4} required value={valores.mensagem} onChange={(e) => mudar('mensagem', e.target.value)} className={cn(CONTROLE, 'resize-y py-2.5 leading-normal')} />
      </Rotulado>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Rotulado id={`${id}-nome`} rotulo="Seu nome" erro={erros.nome}>
          <input {...ligar('nome')} type="text" autoComplete="name" required maxLength={LIMITES_INTERESSE.nome} value={valores.nome} onChange={(e) => mudar('nome', e.target.value)} className={CONTROLE} />
        </Rotulado>
        <Rotulado id={`${id}-email`} rotulo="Seu e-mail" erro={erros.email}>
          <input {...ligar('email')} type="email" inputMode="email" autoComplete="email" spellCheck={false} required maxLength={LIMITES_INTERESSE.email} value={valores.email} onChange={(e) => mudar('email', e.target.value)} className={CONTROLE} />
        </Rotulado>
      </div>

      {/* Campo-armadilha: fora da tela e da ordem de tabulação. Pessoas não o veem; robôs costumam preencher. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-extra`}>Não preencha este campo</label>
        {/* Atributos para navegador e gerenciadores de senha (1Password, LastPass, Bitwarden, Dashlane) não preencherem. */}
        <input ref={armadilha} id={`${id}-extra`} name={CAMPO_ARMADILHA} type="text" tabIndex={-1} autoComplete="off" data-1p-ignore="" data-lpignore="true" data-bwignore="" data-form-type="other" defaultValue="" />
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-3"><input {...ligar('autorizacao')} type="checkbox" required checked={valores.autorizacao} onChange={(e) => mudar('autorizacao', e.target.checked)} className="mt-0.5 size-6 shrink-0" />Autorizo o uso destes dados para responderem ao meu contato.</label>
        {erros.autorizacao && <Erro id={`${id}-autorizacao-erro`}>{erros.autorizacao}</Erro>}
        {/* Mudou o texto do aviso? Suba VERSAO_AVISO_INTERESSE em packages/contracts/src/interesse.ts. */}
        <details className="text-[0.9375rem]">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center underline">Como usamos seus dados</summary>
          <p className="text-texto-secundario">
            Usamos seu nome, e-mail e mensagem só para responder. Apenas Lucas e Victor veem. Os dados ficam no banco do servidor que hospeda este site. Não vendemos, não compartilhamos e não usamos para propaganda. Guardamos por até 12 meses e depois apagamos. Para apagar antes, escreva para <EmailDoProjeto />. Seu endereço IP é usado por até 1 hora, para limitar envios repetidos, e não fica guardado com a mensagem.
          </p>
        </details>
      </div>

      {envio.estado === 'falhou' && <p role="alert" className="border border-risco-texto px-4 py-3">{envio.mensagem}</p>}
      <button type="submit" disabled={enviando} className="inline-flex min-h-12 w-fit items-center gap-2 rounded-sm bg-texto px-8 font-semibold text-grafite hover:opacity-90 disabled:cursor-wait">
        {enviando && <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
        {enviando ? 'Enviando…' : 'Enviar'}
      </button>
      <span role="status" className="sr-only">{enviando ? 'Enviando…' : ''}</span>
    </form>
  );
}

function Rotulado({ id, rotulo, erro, children }: { id: string; rotulo: string; erro?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">{rotulo}</label>
      {children}
      {erro && <Erro id={`${id}-erro`}>{erro}</Erro>}
    </div>
  );
}
const Erro = ({ id, children }: { id: string; children: string }) => <p id={id} className="text-[0.9375rem] text-risco-texto">{children}</p>;
