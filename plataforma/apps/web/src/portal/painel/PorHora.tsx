import { ROTULO_TURNO, turnoDaHora, TURNOS, horaLocal, type Painel, type Turno } from '@sst/contracts';
import { useState } from 'react';
import { numero, tempo } from '@/lib/formato.ts';
import { Bloco, BotaoTabela, nomeComparacao, nomePeriodo, tempoOuNada, useLargura } from './base.tsx';

/** Passo do eixo, em minutos: até três linhas acima do zero. */
function passoDoEixo(maximo: number) {
  for (let b = 1; ; b *= 10) for (const m of [1, 2, 5]) if (b * m * 3 >= maximo) return b * m;
}

export function BlocoPorHora({ p, turno, style }: { p: Painel; turno: Turno | undefined; style?: React.CSSProperties }) {
  const [tabela, setTabela] = useState(false);
  const [ref, largura] = useLargura<HTMLDivElement>(820);
  const antesDe = nomeComparacao(p);
  const de = nomePeriodo(p);

  // As horas dos turnos aparecem sempre; as de fora, só quando tiveram tempo em risco. Assim nada some sem aviso.
  const dados = new Map(p.porHora.map((h) => [h.hora, h]));
  const horas = Array.from({ length: 24 }, (_, hora) => dados.get(hora) ?? { hora, riscoS: null, antesS: null })
    .filter((h) => (!turno || turnoDaHora(h.hora) === turno) && (turnoDaHora(h.hora) !== 'fora' || !!h.riscoS || !!h.antesS));
  const futura = (hora: number) => p.periodo.tipo === 'hoje' && hora > horaLocal(new Date(p.agora)).hora;
  const comparar = p.comparacao.valida;

  const H = largura < 600 ? 190 : 226;
  const [x0, topo, base] = [34, 32, H - 24];
  const maximo = Math.max(1, ...horas.flatMap((h) => [h.riscoS ?? 0, comparar ? h.antesS ?? 0 : 0])) / 60;
  const passo = passoDoEixo(maximo);
  const teto = Math.max(passo, Math.ceil(maximo / passo) * passo);
  const y = (s: number) => base - (s / 60 / teto) * (base - topo);
  const coluna = (largura - x0) / Math.max(1, horas.length);
  const barra = Math.min(48, coluna * 0.62);
  const traco = Math.min(barra + 10, coluna * 0.78);
  const cx = (i: number) => x0 + coluna * (i + 0.5);

  const totais = [...TURNOS.map((t) => t.id), 'fora' as const].flatMap((t) => {
    const i = horas.findIndex((h) => turnoDaHora(h.hora) === t);
    const total = p.porTurno.find((x) => x.turno === t);
    return i < 0 || !total ? [] : [{ t, i, texto: `${ROTULO_TURNO[t]}: ${tempoOuNada(total.riscoS)}` }];
  });
  const maior = horas.reduce((a, b) => ((b.riscoS ?? 0) > (a.riscoS ?? 0) ? b : a), horas[0]!);
  const resumo = `Tempo em risco por hora, ${de}${comparar ? `, comparado com ${antesDe}` : ''}. ${totais.map((t) => t.texto).join('. ')}.${maior?.riscoS ? ` Maior hora: ${maior.hora}h, com ${tempo(maior.riscoS)}.` : ''}`;

  return (
    <Bloco id="b-hora" titulo="Minutos em risco por hora" style={style}
      acoes={<>
        <span aria-hidden className="flex items-center gap-1.5 text-texto-secundario"><span className="size-[11px] bg-barra" />{de}</span>
        <span className="flex items-center gap-1.5 text-texto-secundario">{comparar ? <><span aria-hidden className="h-[3px] w-4 bg-texto" />{antesDe}</> : 'sem comparação'}</span>
        <BotaoTabela aberta={tabela} aoMudar={setTabela} de="minutos em risco por hora" />
      </>}>
      <div className="px-3.5 pt-3 pb-2.5">
        <div ref={ref} className="min-w-0 overflow-x-auto">
          {tabela ? (
            <table className="grade">
              <thead><tr><th scope="col">Hora</th><th scope="col">Turno</th><th scope="col" className="direita">Tempo em risco</th>{comparar && <th scope="col" className="direita">{antesDe}</th>}</tr></thead>
              <tbody>
                {horas.map((h) => (
                  <tr key={h.hora}><td>{h.hora}h</td><td>{ROTULO_TURNO[turnoDaHora(h.hora)]}</td><td className="direita">{futura(h.hora) ? '' : tempoOuNada(h.riscoS)}</td>{comparar && <td className="direita">{futura(h.hora) ? '' : tempoOuNada(h.antesS)}</td>}</tr>
                ))}
              </tbody>
            </table>
          ) : (
            <svg role="img" aria-label={resumo} width={largura} height={H} className="num block">
              <defs>
                <pattern id="sem-dado" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="var(--color-fraca)" /></pattern>
              </defs>
              {Array.from({ length: Math.round(teto / passo) + 1 }, (_, i) => i * passo).map((v) => (
                <g key={v}>
                  <line x1={x0} x2={largura} y1={y(v * 60)} y2={y(v * 60)} stroke={v ? 'var(--color-linha)' : 'var(--color-borda-controle)'} />
                  <text x={x0 - 8} y={y(v * 60) + 4} textAnchor="end" fontSize="12" fill="var(--color-texto-secundario)">{numero(v)}</text>
                </g>
              ))}
              {totais.map(({ t, i, texto }, n) => (
                <g key={t}>
                  {n > 0 && i > 0 && <line x1={x0 + coluna * i} x2={x0 + coluna * i} y1={6} y2={base} stroke="var(--color-borda-controle)" strokeDasharray="3 3" />}
                  <text x={x0 + coluna * i + 6} y={16} fontSize="13" fill="var(--color-texto-secundario)">{texto}</text>
                </g>
              ))}
              {horas.map((h, i) => (
                <g key={h.hora}>
                  {h.riscoS === null
                    ? !futura(h.hora) && <rect x={cx(i) - barra / 2} y={topo} width={barra} height={base - topo} fill="url(#sem-dado)"><title>{`${h.hora}h: sem dado`}</title></rect>
                    : <rect x={cx(i) - barra / 2} y={y(h.riscoS)} width={barra} height={base - y(h.riscoS)} fill="var(--color-barra)"><title>{`${h.hora}h: ${tempo(h.riscoS)}`}</title></rect>}
                  {comparar && h.antesS !== null && (
                    <g>
                      <title>{`${h.hora}h, ${antesDe}: ${tempo(h.antesS)}`}</title>
                      {/* O contorno separa o traço da barra no tema escuro, em que as duas cores são claras. */}
                      <line x1={cx(i) - traco / 2} x2={cx(i) + traco / 2} y1={y(h.antesS)} y2={y(h.antesS)} stroke="var(--color-superficie)" strokeWidth="5.5" />
                      <line x1={cx(i) - traco / 2} x2={cx(i) + traco / 2} y1={y(h.antesS)} y2={y(h.antesS)} stroke="var(--color-texto)" strokeWidth="2.5" />
                    </g>
                  )}
                  <text x={cx(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--color-texto-secundario)">{h.hora}h</text>
                </g>
              ))}
            </svg>
          )}
        </div>
      </div>
    </Bloco>
  );
}
