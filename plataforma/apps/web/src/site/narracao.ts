import { useEffect, useRef, useState, type RefObject } from 'react';
import { LEGENDAS } from './narrativa.ts';

/**
 * Voz do "Assistir": um arquivo por legenda, `public/voz/1.mp3` a `7.mp3`, na ordem de LEGENDAS.
 * Para trocar a voz, basta trocar os arquivos: cada um precisa caber no tempo da sua legenda.
 * A voz de agora é do ElevenLabs, plano grátis: só para uso não comercial, e o crédito "elevenlabs.io" é obrigatório.
 * Quando a voz for de uma pessoa, mude NARRACAO_IA para false e o aviso do fim do filme some.
 */
export const NARRACAO_IA = true;
const arquivo = (n: number) => `/voz/${n + 1}.mp3`;

/** Vale para a visita: quem desligou a voz não a ouve de novo ao rever. */
let semVoz = false;

type Opcoes = { n: number; tempo: RefObject<number>; rodando: boolean; /** Muda a cada pulo de parte. */ salto: number };

export function useNarracao({ n, tempo, rodando, salto }: Opcoes) {
  const [mudo, setMudo] = useState(semVoz);
  const som = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Um elemento só: no iPhone, o som liberado pelo toque em "Assistir" vale apenas para ele.
    const el = (som.current ??= new Audio());
    if (!rodando || mudo) return;
    const ja = tempo.current - LEGENDAS[n]!.de;
    el.src = arquivo(n);
    if (ja > 0.3) el.currentTime = ja;
    // Se o navegador barrar o som ou o arquivo faltar, o filme segue com a legenda.
    el.play().catch(() => {});
    return () => el.pause();
  }, [n, rodando, mudo, salto, tempo]);

  // Deixa a próxima frase pronta, para ela não atrasar.
  useEffect(() => {
    if (!mudo && n + 1 < LEGENDAS.length) fetch(arquivo(n + 1)).catch(() => {});
  }, [n, mudo]);

  const alternar = () => {
    semVoz = !mudo;
    setMudo(semVoz);
  };
  return [mudo, alternar] as const;
}
