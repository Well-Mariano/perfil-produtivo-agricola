import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { X } from 'lucide-react';
import { formatNumber } from '../../utils/formatters';

export interface RankingDatum {
  id?: string;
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
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onClearSelection?: () => void;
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
  selectedId = null,
  onSelect,
  onClearSelection,
}) => {
  const chartRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!chartRef.current) return;
    const chart = echarts.init(chartRef.current, undefined, {
      renderer: 'svg',
    });

    const sorted = [...data].reverse();
    const hasSelection = Boolean(selectedId && sorted.some((d) => d.id === selectedId));

    chart.setOption({
      textStyle: {
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { name?: string; value?: unknown; dataIndex?: number } | undefined;
          if (!first) return '';
          const val = formatNumber(Number(first.value ?? 0));
          const hint = onSelectRef.current
            ? '<br/><span style="font-size:10px;color:#64748B">Clique na barra para filtrar o painel</span>'
            : '';
          return `<b>${first.name ?? ''}</b><br/>${val}${unit ? ` ${unit}` : ''}${hint}`;
        },
      },
      grid: {
        top: sorted.length > 6 ? 12 : 10,
        right: 54,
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
          cursor: onSelectRef.current ? 'pointer' : 'default',
          data: sorted.map((d) => {
            const isSel = Boolean(selectedId && d.id === selectedId);
            return {
              value: d.value,
              itemStyle: {
                color,
                opacity: hasSelection && !isSel ? 0.35 : 1,
                borderColor: isSel ? '#0891B2' : 'transparent',
                borderWidth: isSel ? 2 : 0,
                borderRadius: [0, 2, 2, 0],
              },
            };
          }),
          barMaxWidth: sorted.length === 1 ? 48 : sorted.length > 6 ? 20 : 34,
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

    chart.on('click', (params: { dataIndex?: number }) => {
      if (!onSelectRef.current || typeof params.dataIndex !== 'number') return;
      const item = sorted[params.dataIndex];
      if (item?.id) {
        onSelectRef.current(item.id);
      }
    });

    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(chartRef.current);

    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [data, color, unit, selectedId]);

  const showClearBadge = Boolean(selectedId && onClearSelection && data.some((d) => d.id === selectedId));

  return (
    <div className={`flex flex-col ${fillHeight ? 'flex-1 min-h-0' : ''}`}>
      <div className="mb-2.5 px-0.5 shrink-0 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            className="font-bold leading-tight"
            style={{ color: titleColor, fontSize: `${titleSize}px` }}
          >
            {title}
          </h3>
          {subtitle && <p className="text-[12.5px] italic text-slate-700 mt-2">{subtitle}</p>}
        </div>
        {showClearBadge && (
          <button
            type="button"
            onClick={onClearSelection}
            title="Limpar seleção"
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 hover:bg-cyan-100 shrink-0 transition-colors"
          >
            <X className="w-3 h-3" />
            Limpar
          </button>
        )}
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
