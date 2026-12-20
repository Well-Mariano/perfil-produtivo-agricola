import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { formatNumber } from '../../utils/formatters';

export interface RankingDatum {
  label: string;
  value: number;
}

interface RankingBarChartProps {
  title: string;
  subtitle?: string;
  data: RankingDatum[];
  color?: string;
  unit?: string;
  height?: number;
  fillHeight?: boolean;
  cardBackgroundColor?: string;
  titleColor?: string;
  titleSize?: number;
}

export const RankingBarChart: React.FC<RankingBarChartProps> = ({
  title,
  subtitle,
  data,
  color = '#9A8C38',
  unit = '',
  height = 220,
  fillHeight = false,
  cardBackgroundColor = '#FFFFFF',
  titleColor = '#0F172A',
  titleSize = 15,
}) => {
  const chartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;
    const chart = echarts.init(chartRef.current, undefined, {
      renderer: 'svg',
    });

    const sorted = [...data].reverse();

    chart.setOption({
      textStyle: {
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        valueFormatter: (val: unknown) => `${formatNumber(Number(val ?? 0))}${unit ? ` ${unit}` : ''}`,
      },
      grid: {
        top: sorted.length > 6 ? 12 : 10,
        right: 52,
        bottom: sorted.length > 6 ? 12 : 10,
        left: 4,
        containLabel: true,
      },
      xAxis: {
        type: 'value',
        show: false,
      },
      yAxis: {
        type: 'category',
        data: sorted.map((d) => d.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          interval: 0,
          color: '#1E293B',
          fontSize: sorted.length > 6 ? 10.5 : 11,
          width: 96,
          overflow: 'break',
          lineHeight: 12.5,
        },
      },
      series: [
        {
          type: 'bar',
          data: sorted.map((d) => d.value),
          itemStyle: { color, borderRadius: [0, 2, 2, 0] },
          barMaxWidth: sorted.length > 6 ? 20 : 34,
          barCategoryGap: sorted.length > 6 ? '28%' : '32%',
          label: {
            show: true,
            position: 'right',
            formatter: (params: { value: unknown }) => formatNumber(Number(params.value ?? 0)),
            fontSize: 10.5,
            color: '#1E293B',
            fontWeight: 600,
          },
        },
      ],
    });

    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(chartRef.current);

    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [data, color, unit]);

  return (
    <div className={`flex flex-col ${fillHeight ? 'flex-1 min-h-0' : ''}`}>
      <div className="mb-2.5 px-0.5 shrink-0">
        <h3
          className="font-bold leading-tight"
          style={{ color: titleColor, fontSize: `${titleSize}px` }}
        >
          {title}
        </h3>
        {subtitle && <p className="text-[12.5px] italic text-slate-700 mt-2">{subtitle}</p>}
      </div>
      <div
        className="rounded-xl border border-slate-200/80 shadow-sm p-3.5 flex-1 min-h-0 flex flex-col"
        style={{ backgroundColor: cardBackgroundColor }}
      >
        {data.length === 0 ? (
          <div className="flex-1 min-h-[140px] flex items-center justify-center text-xs text-slate-400">
            Sem registros para o recorte selecionado.
          </div>
        ) : (
          <div
            ref={chartRef}
            style={fillHeight ? undefined : { height }}
            className={`w-full ${
              fillHeight
                ? data.length > 6
                  ? 'flex-1 min-h-[340px] xl:min-h-0'
                  : 'flex-1 min-h-[210px] xl:min-h-0'
                : ''
            }`}
          />
        )}
      </div>
    </div>
  );
};
