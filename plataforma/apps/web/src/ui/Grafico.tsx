import { BarChart, LineChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { useTema } from '@/lib/tema.ts';

// Importação modular: só os módulos usados entram no pacote.
echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, AriaComponent, CanvasRenderer]);

export type OpcaoGrafico = echarts.EChartsCoreOption;

export type Cores = Record<'texto' | 'texto-secundario' | 'linha' | 'borda-controle' | 'elevada' | 'barra', string>;
/** O canvas não lê variável CSS: as cores saem do tema em uso na hora de desenhar. */
function lerCores(el: Element): Cores {
  const s = getComputedStyle(el);
  return Object.fromEntries((['texto', 'texto-secundario', 'linha', 'borda-controle', 'elevada', 'barra'] as const).map((n) => [n, s.getPropertyValue(`--color-${n}`).trim()])) as Cores;
}

/** Base visual dos gráficos: tokens do DESIGN.md, linhas de 1 px, sem animação de entrada. */
const baseGrafico = (cor: Cores) => ({
  animation: false,
  textStyle: { fontFamily: 'Hanken Grotesk Variable, system-ui, sans-serif', color: cor['texto-secundario'], fontSize: 12 },
  grid: { left: 8, right: 8, top: 36, bottom: 8, containLabel: true },
  tooltip: {
    trigger: 'axis',
    backgroundColor: cor.elevada,
    borderColor: cor['borda-controle'],
    borderWidth: 1,
    textStyle: { color: cor.texto, fontSize: 12 },
    axisPointer: { type: 'line', lineStyle: { color: cor['borda-controle'] } },
  },
  legend: { top: 0, left: 0, icon: 'rect', itemWidth: 12, itemHeight: 2, textStyle: { color: cor['texto-secundario'] } },
});

export function Grafico({ opcao, rotulo, altura = 260 }: { opcao: (cor: Cores) => OpcaoGrafico; rotulo: string; altura?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const grafico = useRef<echarts.ECharts | null>(null);
  const tema = useTema((s) => s.tema);

  useEffect(() => {
    const el = ref.current!;
    const g = echarts.init(el, undefined, { renderer: 'canvas' });
    grafico.current = g;
    const obs = new ResizeObserver(() => g.resize());
    obs.observe(el);
    return () => {
      obs.disconnect();
      g.dispose();
    };
  }, []);

  useEffect(() => {
    const cor = lerCores(ref.current!);
    grafico.current?.setOption({ ...baseGrafico(cor), aria: { enabled: true, label: { description: rotulo } }, ...opcao(cor) }, true);
    // `tema` entra aqui porque as cores são lidas da página depois que ele muda.
  }, [opcao, rotulo, tema]);

  return <div ref={ref} role="img" aria-label={rotulo} style={{ height: altura }} className="w-full" />;
}
