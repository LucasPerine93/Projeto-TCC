import { BarChart, LineChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';

// Importação modular: só os módulos usados entram no pacote.
echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, LegendComponent, AriaComponent, CanvasRenderer]);

export type OpcaoGrafico = echarts.EChartsCoreOption;

/** Base visual dos gráficos: tokens do DESIGN.md, linhas de 1 px, sem animação de entrada. */
export const BASE_GRAFICO = {
  animation: false,
  textStyle: { fontFamily: 'Hanken Grotesk Variable, system-ui, sans-serif', color: '#9BA1A3', fontSize: 12 },
  grid: { left: 8, right: 8, top: 36, bottom: 8, containLabel: true },
  tooltip: {
    trigger: 'axis',
    backgroundColor: '#1E2225',
    borderColor: '#6B7377',
    borderWidth: 1,
    textStyle: { color: '#ECEAE4', fontSize: 12 },
    axisPointer: { type: 'line', lineStyle: { color: '#6B7377' } },
  },
  legend: { top: 0, left: 0, icon: 'rect', itemWidth: 12, itemHeight: 2, textStyle: { color: '#9BA1A3' } },
};

export function Grafico({ opcao, rotulo, altura = 260 }: { opcao: OpcaoGrafico; rotulo: string; altura?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const grafico = useRef<echarts.ECharts | null>(null);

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
    grafico.current?.setOption({ ...BASE_GRAFICO, aria: { enabled: true, label: { description: rotulo } }, ...opcao }, true);
  }, [opcao, rotulo]);

  return <div ref={ref} role="img" aria-label={rotulo} style={{ height: altura }} className="w-full" />;
}
