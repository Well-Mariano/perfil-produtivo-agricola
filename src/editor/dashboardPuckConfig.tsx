import React from 'react';
import { DropZone, type Config } from '@measured/puck';
import {
  CultureDashboardCore,
  type DashboardByStateConfig,
  type DashboardChartsConfig,
  type DashboardCompareConfig,
  type DashboardDrawerConfig,
  type DashboardHeaderConfig,
  type DashboardKpisConfig,
  type DashboardLayoutConfig,
  type DashboardMapConfig,
  type DashboardTab,
} from '../components/dashboard/CultureDashboardCore';
import { MAP_COLOR_PALETTES, type MapColorPaletteId } from '../components/maps/CropProductionMap';
import {
  CLASSIFICATION_METHOD_LABELS,
  type ClassificationMethod,
} from '../utils/classification';
import { useSiteContent } from '../context/ContentContext';
import { useEditorPreviewState } from './editorPreviewStore';
import type { CropItem } from '../types/pam';
import { parseSimpleBold } from '../utils/formatters';
import {
  createColorField,
  createImageField,
  createMediaLayoutField,
  createSliderField,
  createTextAlignField,
  createToggleField,
  createVerticalAlignField,
  type MediaLayoutMode,
  type TextAlignValue,
  type VerticalAlignValue,
} from './customFields';

type ImageFit = 'cover' | 'contain';

export type DashboardPuckComponents = {
  DashboardCoreBlock: {
    // Legacy flat fields kept optional for backwards compatibility
    mapTitlePrefix?: string;
    productionChartTitle?: string;
    yieldChartTitle?: string;
    sourceFooter?: string;
    accentColor?: string;
    // Organized visual groups (all 3 tabs editable!)
    header: DashboardHeaderConfig;
    layout: DashboardLayoutConfig;
    kpis: DashboardKpisConfig;
    map: DashboardMapConfig;
    charts: DashboardChartsConfig;
    byState: DashboardByStateConfig;
    compare: DashboardCompareConfig;
    drawer: DashboardDrawerConfig;
  };
  CustomKpiRowBlock: {
    sectionTitle: string;
    titleColor?: string;
    accentColor?: string;
    backgroundColor?: string;
    cardBackgroundColor?: string;
    columns?: 2 | 3 | 4;
    paddingY?: number;
    items: Array<{
      label: string;
      value: string;
      caption: string;
    }>;
  };
  NoteSection: {
    heading: string;
    body: string;
    tone?: 'white' | 'olive';
    headingColor?: string;
    headingSize?: number;
    bodyColor?: string;
    bodySize?: number;
    textAlign?: TextAlignValue;
    backgroundColor?: string;
    backgroundImageUrl?: string;
    overlayOpacity?: number;
    paddingY?: number;
  };
  ExtraImageBlock: {
    imageUrl: string;
    caption: string;
    widthPct?: number;
    heightPx?: number;
    align?: TextAlignValue;
    imageFit?: ImageFit;
    borderRadius?: number;
    overlayText?: string;
    overlayTextColor?: string;
    overlayTextSize?: number;
    overlayOpacity?: number;
    overlayVerticalAlign?: VerticalAlignValue;
    overlayTextAlign?: TextAlignValue;
    backgroundColor?: string;
    paddingY?: number;
  };
  TextWithImageBlock: {
    heading: string;
    body: string;
    headingColor?: string;
    headingSize?: number;
    bodyColor?: string;
    bodySize?: number;
    textAlign?: TextAlignValue;
    verticalAlign?: VerticalAlignValue;
    imageUrl: string;
    imagePosition?: MediaLayoutMode;
    imageWidthPct?: number;
    imageHeightPx?: number;
    imageFit?: ImageFit;
    borderRadius?: number;
    overlayOpacity?: number;
    backgroundColor?: string;
    paddingY?: number;
  };
  ColumnsBlock: {
    columns: 2 | 3;
    gapPx: number;
    backgroundColor: string;
    paddingY: number;
  };
};

export const DEFAULT_DASHBOARD_CORE_PROPS: DashboardPuckComponents['DashboardCoreBlock'] = {
  header: {
    useCropColor: true,
    logoUrl: './logo-data-nordeste.png',
    logoLinkUrl: 'https://datanordeste.sudene.gov.br/',
    logoText: 'DATA NORDESTE',
    accentColor: '#9A8C38',
    headerHeightPx: 56,
    titleSize: 34,
    tabLabelOverview: 'Visão Geral',
    tabLabelByState: 'Por estado',
    tabLabelCompare: 'Comparativo',
    showTabOverview: true,
    showTabByState: true,
    showTabCompare: true,
  },
  layout: {
    columnOrder: 'kpis-map-charts',
    leftColWidthPct: 21.5,
    rightColWidthPct: 22.5,
    columnGapPx: 24,
    kpiGapPx: 20,
    paddingX: 28,
    paddingY: 20,
    pageBackgroundColor: '#F4F5F6',
    cardBackgroundColor: '#FFFFFF',
  },
  kpis: {
    prodLabel: 'Produção (t)',
    yieldLabel: '',
    valueLabel: 'Valor da Produção',
    shareLabel: 'Representatividade Nacional do valor',
    useCropColor: true,
    valueColor: '#9A8C38',
    valueSize: 23,
    labelColor: '#1E293B',
    labelSize: 13,
    showProd: true,
    showYield: true,
    showValue: true,
    showShare: true,
    showNarrative: true,
  },
  map: {
    titlePrefix: 'Mapa da Produção',
    titleColor: '#0F172A',
    titleSize: 15,
    colorPalette: 'auto-cultura',
    classificationMethod: 'jenks',
    unitLabel: 'toneladas',
    showNavControls: true,
    defaultZoom: 4.35,
  },
  charts: {
    productionTitle: 'Destaque em produção (t)',
    yieldTitle: 'Destaques em Rendimentos (kg/ha)',
    useCropColor: true,
    barColor: '#9A8C38',
    titleColor: '#0F172A',
    titleSize: 15,
    topCount: 3,
    sourceFooter: 'Fonte: IBGE',
    sourceColor: '#1E293B',
  },
  byState: {
    filterLabel: 'Estados:',
    allStatesLabel: '- Todos -',
    columnOrder: 'kpis-map-charts',
    mapTitlePrefix: 'Mapa da Produção',
    defaultZoom: 4.0,
    showNavControls: true,
    productionChartTitle: 'Destaque em produção (t)',
    yieldChartTitle: 'Destaques em Rendimentos (kg/ha)',
    topCount: 5,
    showNarrative: true,
  },
  compare: {
    mapTitlePrefix: 'Mapa da Produção',
    defaultZoom: 4.1,
    defaultSwipeActive: true,
    showNationalArea: true,
    defaultArea: 'nacional',
    rankingTitle: 'Ranking dos municípios',
    rankingSubtitle: 'Por quantidade produzida (t)',
    topCount: 10,
    showProdKpi: true,
    showYieldKpi: true,
    leftColWidthPct: 21.5,
    rightColWidthPct: 21.5,
  },
  drawer: {
    showDrawer: true,
    useCropColor: true,
    backgroundColor: '#F4F3E4',
    widthPct: 23.5,
  },
};

function verticalAlignClass(val: VerticalAlignValue = 'center'): string {
  if (val === 'top') return 'justify-start';
  if (val === 'bottom') return 'justify-end';
  return 'justify-center';
}

function horizontalItemsClass(val: TextAlignValue = 'left'): string {
  if (val === 'center') return 'items-center text-center';
  if (val === 'right') return 'items-end text-right';
  return 'items-start text-left';
}

function renderFormattedText(text: string): React.ReactNode {
  return parseSimpleBold(text).map((seg, i) =>
    seg.bold ? (
      <strong key={i} className="font-semibold">
        {seg.text}
      </strong>
    ) : (
      <span key={i}>{seg.text}</span>
    )
  );
}

const PALETTE_OPTIONS: Array<{ label: string; value: MapColorPaletteId }> = [
  { label: 'Automática (paleta da cor da cultura)', value: 'auto-cultura' },
  ...(Object.keys(MAP_COLOR_PALETTES) as Array<Exclude<MapColorPaletteId, 'auto-cultura'>>).map(
    (id) => ({
      label: MAP_COLOR_PALETTES[id].label,
      value: id,
    })
  ),
];

const COLUMN_ORDER_OPTIONS = [
  { label: 'KPIs | Mapa | Gráficos (Padrão)', value: 'kpis-map-charts' },
  { label: 'Mapa | KPIs | Gráficos', value: 'map-kpis-charts' },
  { label: 'Gráficos | Mapa | KPIs', value: 'charts-map-kpis' },
  { label: 'KPIs | Gráficos | Mapa', value: 'kpis-charts-map' },
];

const CLASSIFICATION_OPTIONS: Array<{ label: string; value: ClassificationMethod }> = (
  Object.keys(CLASSIFICATION_METHOD_LABELS) as ClassificationMethod[]
).map((id) => ({
  label: CLASSIFICATION_METHOD_LABELS[id],
  value: id,
}));

const EditorDashboardBridge: React.FC<{
  fallbackCrop: CropItem;
  blockProps: DashboardPuckComponents['DashboardCoreBlock'];
}> = ({ fallbackCrop, blockProps }) => {
  const { content } = useSiteContent();
  const preview = useEditorPreviewState();
  const activeCrop =
    content.crops.find((c) => c.id === preview.cropId) ?? fallbackCrop;

  return (
    <CultureDashboardCore
      {...blockProps}
      crop={activeCrop}
      forcedTab={preview.tab}
      isEditorPreview
    />
  );
};

export function createDashboardPuckConfig(
  crop: CropItem,
  isEditor = false
): Config<DashboardPuckComponents> {
  return {
    categories: {
      painel: {
        title: 'Painel Principal',
        components: ['DashboardCoreBlock'],
      },
      extras: {
        title: 'Blocos Adicionais Flexíveis',
        components: ['CustomKpiRowBlock', 'NoteSection', 'ExtraImageBlock', 'TextWithImageBlock', 'ColumnsBlock'],
      },
    },
    components: {
      DashboardCoreBlock: {
        label: 'Painel Interativo da Cultura (3 Abas)',
        fields: {
          header: {
            type: 'object',
            label: '1. Cabeçalho, Marca & Cor por Cultura',
            objectFields: {
              useCropColor: createToggleField('Usar cor específica de cada cultura', true),
              accentColor: createColorField('Cor Fixa (se desativar cor por cultura)', '#9A8C38'),
              logoUrl: createImageField('Logomarca (Upload ou URL)'),
              logoLinkUrl: { type: 'text', label: 'Link da Logomarca (URL)' },
              logoText: { type: 'text', label: 'Texto Alternativo da Marca (acessibilidade)' },
              headerHeightPx: createSliderField('Altura da Barra Superior', 44, 80, 2, 'px', 56),
              titleSize: createSliderField('Tamanho do Nome da Cultura', 22, 48, 1, 'px', 34),
              showTabOverview: createToggleField('Mostrar aba Visão Geral', true),
              tabLabelOverview: { type: 'text', label: 'Nome da 1ª Aba' },
              showTabByState: createToggleField('Mostrar aba Por Estado', true),
              tabLabelByState: { type: 'text', label: 'Nome da 2ª Aba' },
              showTabCompare: createToggleField('Mostrar aba Comparativo', true),
              tabLabelCompare: { type: 'text', label: 'Nome da 3ª Aba' },
            },
          },
          layout: {
            type: 'object',
            label: '2. Layout & Espaçamentos (Visão Geral)',
            objectFields: {
              columnOrder: {
                type: 'select',
                label: 'Ordem das Colunas no Desktop',
                options: COLUMN_ORDER_OPTIONS,
              },
              leftColWidthPct: createSliderField('Largura Coluna KPIs', 17, 32, 0.5, '%', 21.5),
              rightColWidthPct: createSliderField('Largura Coluna Gráficos', 17, 32, 0.5, '%', 22.5),
              columnGapPx: createSliderField('Espaço entre Colunas', 8, 44, 2, 'px', 24),
              kpiGapPx: createSliderField('Espaço entre KPIs e Gráficos', 8, 36, 2, 'px', 20),
              paddingX: createSliderField('Margem Lateral Externa', 8, 56, 2, 'px', 28),
              paddingY: createSliderField('Margem Vertical Externa', 8, 44, 2, 'px', 20),
              pageBackgroundColor: createColorField('Cor de Fundo do Painel', '#F4F5F6'),
              cardBackgroundColor: createColorField('Cor de Fundo dos Cards', '#FFFFFF'),
            },
          },
          kpis: {
            type: 'object',
            label: '3. Cartões KPI & Texto Resumo',
            objectFields: {
              useCropColor: createToggleField('Números na cor da cultura', true),
              valueColor: createColorField('Cor Fixa dos Números', '#9A8C38'),
              valueSize: createSliderField('Tamanho dos Números', 16, 34, 1, 'px', 23),
              labelColor: createColorField('Cor dos Rótulos', '#1E293B'),
              labelSize: createSliderField('Tamanho dos Rótulos', 10, 18, 0.5, 'px', 13),
              showProd: createToggleField('Exibir KPI Produção', true),
              prodLabel: { type: 'text', label: 'Rótulo Produção' },
              showYield: createToggleField('Exibir KPI Rendimento', true),
              yieldLabel: { type: 'text', label: 'Rótulo Rendimento (vazio = automático)' },
              showValue: createToggleField('Exibir KPI Valor da Produção', true),
              valueLabel: { type: 'text', label: 'Rótulo Valor' },
              showShare: createToggleField('Exibir KPI Representatividade', true),
              shareLabel: { type: 'text', label: 'Rótulo Representatividade' },
              showNarrative: createToggleField('Exibir Caixa de Texto Resumo', true),
            },
          },
          map: {
            type: 'object',
            label: '4. Mapa, Paleta & Classificação (Legenda)',
            objectFields: {
              colorPalette: {
                type: 'select',
                label: 'Paleta de Cores das Camadas',
                options: PALETTE_OPTIONS,
              },
              classificationMethod: {
                type: 'select',
                label: 'Método da Legenda (Quebras)',
                options: CLASSIFICATION_OPTIONS,
              },
              titlePrefix: { type: 'text', label: 'Título do Mapa (Visão Geral)' },
              titleColor: createColorField('Cor dos Títulos dos Mapas', '#0F172A'),
              titleSize: createSliderField('Tamanho dos Títulos dos Mapas', 12, 26, 1, 'px', 15),
              unitLabel: { type: 'text', label: 'Unidade da Legenda' },
              showNavControls: createToggleField('Exibir Zoom, Bússola e Lupa (Visão Geral)', true),
              defaultZoom: createSliderField('Zoom Inicial (Visão Geral)', 3.5, 6.5, 0.1, 'x', 4.35),
            },
          },
          charts: {
            type: 'object',
            label: '5. Gráficos (Visão Geral) & Rodapé',
            objectFields: {
              useCropColor: createToggleField('Barras na cor da cultura', true),
              barColor: createColorField('Cor Fixa das Barras', '#9A8C38'),
              titleColor: createColorField('Cor dos Títulos dos Gráficos', '#0F172A'),
              titleSize: createSliderField('Tamanho dos Títulos', 12, 24, 1, 'px', 15),
              productionTitle: { type: 'text', label: 'Título Gráfico 1 (Produção)' },
              yieldTitle: { type: 'text', label: 'Título Gráfico 2 (Rendimentos)' },
              topCount: createSliderField('Itens no Ranking (Visão Geral)', 3, 10, 1, 'itens', 3),
              sourceFooter: { type: 'text', label: 'Texto da Fonte (Rodapé)' },
              sourceColor: createColorField('Cor do Texto da Fonte', '#1E293B'),
            },
          },
          byState: {
            type: 'object',
            label: '6. Aba "Por estado" (Personalização)',
            objectFields: {
              filterLabel: { type: 'text', label: 'Rótulo do Filtro (ex: Estados:)' },
              allStatesLabel: { type: 'text', label: 'Texto da opção Todos' },
              columnOrder: {
                type: 'select',
                label: 'Ordem das Colunas (Por estado)',
                options: COLUMN_ORDER_OPTIONS,
              },
              mapTitlePrefix: { type: 'text', label: 'Título do Mapa Estadual' },
              defaultZoom: createSliderField('Zoom Inicial do Mapa Brasil', 3.2, 6.0, 0.1, 'x', 4.0),
              showNavControls: createToggleField('Exibir Zoom, Bússola e Lupa', true),
              productionChartTitle: { type: 'text', label: 'Título Gráfico 1 (Estados)' },
              yieldChartTitle: { type: 'text', label: 'Título Gráfico 2 (Rendimentos)' },
              topCount: createSliderField('Estados exibidos nos Gráficos', 3, 12, 1, 'UFs', 5),
              showNarrative: createToggleField('Exibir Caixa de Texto Resumo', true),
            },
          },
          compare: {
            type: 'object',
            label: '7. Aba "Comparativo" (Personalização)',
            objectFields: {
              mapTitlePrefix: { type: 'text', label: 'Título do Mapa Comparativo' },
              defaultZoom: createSliderField('Zoom Inicial do Mapa Swipe', 3.2, 6.0, 0.1, 'x', 4.1),
              defaultSwipeActive: createToggleField('Modo Oscilar (Swipe) ligado por padrão', true),
              showNationalArea: createToggleField('Mostrar botão "Nacional"', true),
              defaultArea: {
                type: 'select',
                label: 'Área Inicial do Comparativo',
                options: [
                  { label: 'Nacional', value: 'nacional' },
                  { label: 'Nordeste', value: 'nordeste' },
                  { label: 'Sudene', value: 'sudene' },
                  { label: 'Semiárido', value: 'semiarido' },
                  { label: 'Caatinga', value: 'caatinga' },
                ],
              },
              rankingTitle: { type: 'text', label: 'Título do Ranking Lateral' },
              rankingSubtitle: { type: 'text', label: 'Subtítulo do Ranking Lateral' },
              topCount: createSliderField('Municípios em cada Ranking', 4, 15, 1, 'munic.', 10),
              showProdKpi: createToggleField('Exibir KPI Produção (Ano A e B)', true),
              showYieldKpi: createToggleField('Exibir KPI Rendimento (Ano A e B)', true),
              leftColWidthPct: createSliderField('Largura Coluna Ano A', 17, 32, 0.5, '%', 21.5),
              rightColWidthPct: createSliderField('Largura Coluna Ano B', 17, 32, 0.5, '%', 21.5),
            },
          },
          drawer: {
            type: 'object',
            label: '8. Gaveta Lateral (Ficha Técnica)',
            objectFields: {
              showDrawer: createToggleField('Ativar Gaveta Lateral', true),
              useCropColor: createToggleField('Harmonizar fundo com a cor da cultura', true),
              backgroundColor: createColorField('Cor Fixa de Fundo da Gaveta', '#F4F3E4'),
              widthPct: createSliderField('Largura da Gaveta (Desktop)', 18, 38, 0.5, '%', 23.5),
            },
          },
        },
        defaultProps: DEFAULT_DASHBOARD_CORE_PROPS,
        render: (props) =>
          isEditor ? (
            <EditorDashboardBridge fallbackCrop={crop} blockProps={props} />
          ) : (
            <CultureDashboardCore {...props} crop={crop} isEditorPreview={false} />
          ),
      },

      CustomKpiRowBlock: {
        label: 'Faixa de KPIs Extras (Personalizados)',
        fields: {
          sectionTitle: { type: 'text', label: 'Título da Faixa (opcional)' },
          titleColor: createColorField('Cor do Título', '#0F172A'),
          accentColor: createColorField('Cor de Destaque dos Números', '#9A8C38'),
          backgroundColor: createColorField('Cor de Fundo da Seção', '#F4F5F6'),
          cardBackgroundColor: createColorField('Cor de Fundo dos Cards', '#FFFFFF'),
          columns: {
            type: 'radio',
            label: 'Colunas',
            options: [
              { label: '2', value: 2 },
              { label: '3', value: 3 },
              { label: '4', value: 4 },
            ],
          },
          paddingY: createSliderField('Espaçamento Vertical', 12, 80, 4, 'px', 28),
          items: {
            type: 'array',
            label: 'Cartões KPI',
            getItemSummary: (item) => item.label || 'Novo indicador',
            arrayFields: {
              label: { type: 'text', label: 'Rótulo' },
              value: { type: 'text', label: 'Valor em destaque' },
              caption: { type: 'text', label: 'Observação curta' },
            },
          },
        },
        defaultProps: {
          sectionTitle: 'Indicadores Complementares',
          titleColor: '#0F172A',
          accentColor: '#9A8C38',
          backgroundColor: '#F4F5F6',
          cardBackgroundColor: '#FFFFFF',
          columns: 3,
          paddingY: 28,
          items: [
            { label: 'Municípios Produtores', value: '42', caption: 'Com registro na PAM 2024' },
            { label: 'Crescimento (5 anos)', value: '+14,2%', caption: 'Evolução acumulada' },
            { label: 'Empregos Estimados', value: '18,5 mil', caption: 'Cadeia produtiva regional' },
          ],
        },
        render: ({
          sectionTitle,
          titleColor = '#0F172A',
          accentColor = '#9A8C38',
          backgroundColor = '#F4F5F6',
          cardBackgroundColor = '#FFFFFF',
          columns = 3,
          paddingY = 28,
          items = [],
        }) => {
          const colsClass =
            columns === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : columns === 4
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
          return (
            <section style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}>
              <div className="w-full px-5 sm:px-8">
                {sectionTitle && (
                  <h3 className="text-base font-bold mb-3" style={{ color: titleColor }}>
                    {sectionTitle}
                  </h3>
                )}
                <div className={`grid ${colsClass} gap-4`}>
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 shadow-sm p-5 text-center"
                      style={{ backgroundColor: cardBackgroundColor }}
                    >
                      <p className="text-xs font-semibold text-slate-600">{item.label}</p>
                      <p className="text-2xl font-extrabold mt-1.5" style={{ color: accentColor }}>
                        {item.value}
                      </p>
                      {item.caption && <p className="text-[11px] text-slate-500 mt-1">{item.caption}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        },
      },

      NoteSection: {
        label: 'Nota Técnica / Texto Adicional',
        fields: {
          heading: { type: 'text', label: 'Título' },
          headingColor: createColorField('Cor do Título', '#9A8C38'),
          headingSize: createSliderField('Tamanho do Título', 16, 48, 1, 'px', 22),
          body: { type: 'textarea', label: 'Texto (suporta **negrito**)' },
          bodyColor: createColorField('Cor do Texto', '#334155'),
          bodySize: createSliderField('Tamanho do Texto', 12, 24, 1, 'px', 15),
          textAlign: createTextAlignField('Alinhamento do Texto', true),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          backgroundImageUrl: createImageField('Imagem de Fundo (opcional)'),
          overlayOpacity: createSliderField('Escurecer Imagem de Fundo', 0, 85, 5, '%', 45),
          paddingY: createSliderField('Espaçamento Vertical', 16, 100, 4, 'px', 36),
        },
        defaultProps: {
          heading: 'Nota Técnica',
          headingColor: '#9A8C38',
          headingSize: 22,
          body: 'Adicione observações metodológicas, contextualização regional ou links de estudo complementar.',
          bodyColor: '#334155',
          bodySize: 15,
          textAlign: 'left',
          backgroundColor: '#FFFFFF',
          backgroundImageUrl: '',
          overlayOpacity: 45,
          paddingY: 36,
        },
        render: ({
          heading,
          body,
          tone,
          headingColor = '#9A8C38',
          headingSize = 22,
          bodyColor = '#334155',
          bodySize = 15,
          textAlign = 'left',
          backgroundColor,
          backgroundImageUrl = '',
          overlayOpacity = 45,
          paddingY = 36,
        }) => {
          const bg = backgroundColor ?? (tone === 'olive' ? '#F6F4E8' : '#FFFFFF');
          const paragraphs = body.split(/\n\s*\n/).filter(Boolean);
          return (
            <section
              className="relative overflow-hidden"
              style={{ backgroundColor: bg, paddingTop: paddingY, paddingBottom: paddingY }}
            >
              {backgroundImageUrl && (
                <>
                  <img
                    src={backgroundImageUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                  />
                </>
              )}
              <div className="relative z-10 w-full px-5 sm:px-8" style={{ textAlign }}>
                {heading && (
                  <h3
                    className="font-bold mb-2 leading-tight"
                    style={{ color: headingColor, fontSize: `${headingSize}px` }}
                  >
                    {heading}
                  </h3>
                )}
                <div
                  className="space-y-3 leading-relaxed"
                  style={{ color: bodyColor, fontSize: `${bodySize}px` }}
                >
                  {paragraphs.map((p, idx) => (
                    <p key={idx}>{renderFormattedText(p)}</p>
                  ))}
                </div>
              </div>
            </section>
          );
        },
      },

      ExtraImageBlock: {
        label: 'Imagem Complementar',
        fields: {
          imageUrl: createImageField('Imagem'),
          caption: { type: 'text', label: 'Legenda' },
          widthPct: createSliderField('Largura da Imagem', 20, 100, 2, '%', 75),
          heightPx: createSliderField('Altura da Imagem', 160, 760, 10, 'px', 380),
          align: createTextAlignField('Posição Horizontal da Imagem'),
          imageFit: {
            type: 'radio',
            label: 'Ajuste da Imagem',
            options: [
              { label: 'Cobrir', value: 'cover' },
              { label: 'Conter (inteira)', value: 'contain' },
            ],
          },
          borderRadius: createSliderField('Arredondamento', 0, 32, 2, 'px', 12),
          overlayText: { type: 'textarea', label: 'Texto sobre a imagem (opcional)' },
          overlayTextColor: createColorField('Cor do Texto sobre a Imagem', '#FFFFFF'),
          overlayTextSize: createSliderField('Tamanho do Texto sobre a Imagem', 14, 48, 1, 'px', 24),
          overlayOpacity: createSliderField('Escurecer Imagem', 0, 80, 5, '%', 40),
          overlayVerticalAlign: createVerticalAlignField('Posição Vertical do Texto'),
          overlayTextAlign: createTextAlignField('Alinhamento do Texto'),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 12, 90, 4, 'px', 28),
        },
        defaultProps: {
          imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80',
          caption: 'Registro fotográfico da produção regional',
          widthPct: 75,
          heightPx: 380,
          align: 'center',
          imageFit: 'cover',
          borderRadius: 12,
          overlayText: '',
          overlayTextColor: '#FFFFFF',
          overlayTextSize: 24,
          overlayOpacity: 40,
          overlayVerticalAlign: 'center',
          overlayTextAlign: 'center',
          backgroundColor: '#FFFFFF',
          paddingY: 28,
        },
        render: ({
          imageUrl,
          caption,
          widthPct = 75,
          heightPx = 380,
          align = 'center',
          imageFit = 'cover',
          borderRadius = 12,
          overlayText = '',
          overlayTextColor = '#FFFFFF',
          overlayTextSize = 24,
          overlayOpacity = 40,
          overlayVerticalAlign = 'center',
          overlayTextAlign = 'center',
          backgroundColor = '#FFFFFF',
          paddingY = 28,
        }) => {
          const marginClass =
            align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : 'mx-auto';
          return (
            <section
              className="px-5 sm:px-8"
              style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}
            >
              <div className="w-full">
                <figure className={marginClass} style={{ width: `${widthPct}%` }}>
                  <div
                    className="relative overflow-hidden border border-slate-200 shadow-sm bg-slate-100"
                    style={{ height: `${heightPx}px`, borderRadius: `${borderRadius}px` }}
                  >
                    {imageUrl && (
                      <img
                        src={imageUrl}
                        alt={caption || 'Imagem'}
                        className="w-full h-full"
                        style={{ objectFit: imageFit }}
                      />
                    )}
                    {overlayText && (
                      <>
                        <div
                          className="absolute inset-0"
                          style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                        />
                        <div
                          className={`absolute inset-0 p-6 flex flex-col ${verticalAlignClass(overlayVerticalAlign)} ${horizontalItemsClass(overlayTextAlign)}`}
                        >
                          <p
                            className="font-bold whitespace-pre-line drop-shadow"
                            style={{ color: overlayTextColor, fontSize: `${overlayTextSize}px` }}
                          >
                            {overlayText}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                  {caption && (
                    <figcaption className="text-xs text-slate-500 text-center mt-2">
                      {caption}
                    </figcaption>
                  )}
                </figure>
              </div>
            </section>
          );
        },
      },

      TextWithImageBlock: {
        label: 'Texto + Imagem',
        fields: {
          heading: { type: 'text', label: 'Título' },
          headingColor: createColorField('Cor do Título', '#9A8C38'),
          headingSize: createSliderField('Tamanho do Título', 18, 48, 1, 'px', 24),
          body: { type: 'textarea', label: 'Texto (suporta **negrito**)' },
          bodyColor: createColorField('Cor do Texto', '#334155'),
          bodySize: createSliderField('Tamanho do Texto', 12, 24, 1, 'px', 15),
          textAlign: createTextAlignField('Alinhamento do Texto', true),
          verticalAlign: createVerticalAlignField('Posição Vertical do Texto'),
          imageUrl: createImageField('Imagem'),
          imagePosition: createMediaLayoutField('Posição da Imagem'),
          imageWidthPct: createSliderField('Largura da Imagem (lado a lado)', 25, 75, 1, '%', 50),
          imageHeightPx: createSliderField('Altura da Imagem / Bloco', 200, 640, 10, 'px', 320),
          imageFit: {
            type: 'radio',
            label: 'Ajuste da Imagem',
            options: [
              { label: 'Cobrir', value: 'cover' },
              { label: 'Conter', value: 'contain' },
            ],
          },
          borderRadius: createSliderField('Arredondamento da Imagem', 0, 28, 2, 'px', 12),
          overlayOpacity: createSliderField('Escurecer Imagem (quando Fundo)', 0, 85, 5, '%', 50),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 16, 100, 4, 'px', 36),
        },
        defaultProps: {
          heading: 'Análise Complementar',
          headingColor: '#9A8C38',
          headingSize: 24,
          body: 'Combine texto explicativo e imagens da cadeia produtiva na posição que preferir.',
          bodyColor: '#334155',
          bodySize: 15,
          textAlign: 'left',
          verticalAlign: 'center',
          imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=80',
          imagePosition: 'right',
          imageWidthPct: 50,
          imageHeightPx: 320,
          imageFit: 'cover',
          borderRadius: 12,
          overlayOpacity: 50,
          backgroundColor: '#FFFFFF',
          paddingY: 36,
        },
        render: ({
          heading,
          body,
          headingColor = '#9A8C38',
          headingSize = 24,
          bodyColor = '#334155',
          bodySize = 15,
          textAlign = 'left',
          verticalAlign = 'center',
          imageUrl,
          imagePosition = 'right',
          imageWidthPct = 50,
          imageHeightPx = 320,
          imageFit = 'cover',
          borderRadius = 12,
          overlayOpacity = 50,
          backgroundColor = '#FFFFFF',
          paddingY = 36,
        }) => {
          const safeImgPct = Math.min(75, Math.max(25, imageWidthPct));
          const textEl = (
            <div className={`flex flex-col ${verticalAlignClass(verticalAlign)} h-full`} style={{ textAlign }}>
              {heading && (
                <h3
                  className="font-bold mb-2 leading-tight"
                  style={{ color: headingColor, fontSize: `${headingSize}px` }}
                >
                  {heading}
                </h3>
              )}
              <p
                className="leading-relaxed whitespace-pre-line"
                style={{ color: bodyColor, fontSize: `${bodySize}px` }}
              >
                {renderFormattedText(body)}
              </p>
            </div>
          );

          if (imagePosition === 'background') {
            return (
              <section
                className="relative overflow-hidden flex"
                style={{
                  backgroundColor,
                  minHeight: `${imageHeightPx}px`,
                  paddingTop: paddingY,
                  paddingBottom: paddingY,
                }}
              >
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt={heading}
                    className="absolute inset-0 w-full h-full"
                    style={{ objectFit: imageFit }}
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                />
                <div className="relative z-10 w-full px-5 sm:px-8 flex">{textEl}</div>
              </section>
            );
          }

          if (imagePosition === 'top' || imagePosition === 'bottom') {
            return (
              <section style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}>
                <div className="w-full px-5 sm:px-8 flex flex-col gap-6">
                  <div className={imagePosition === 'top' ? 'order-2' : 'order-1'}>{textEl}</div>
                  {imageUrl && (
                    <div
                      className={`overflow-hidden border border-slate-200 shadow-sm ${
                        imagePosition === 'top' ? 'order-1' : 'order-2'
                      }`}
                      style={{ height: `${imageHeightPx}px`, borderRadius: `${borderRadius}px` }}
                    >
                      <img src={imageUrl} alt={heading} className="w-full h-full" style={{ objectFit: imageFit }} />
                    </div>
                  )}
                </div>
              </section>
            );
          }

          const isLeft = imagePosition === 'left';
          return (
            <section style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}>
              <div className="w-full px-5 sm:px-8 flex flex-col md:flex-row gap-8 items-stretch">
                <div
                  className={isLeft ? 'md:order-2' : 'md:order-1'}
                  style={{ flexBasis: `${100 - safeImgPct}%` }}
                >
                  {textEl}
                </div>
                <div
                  className={`overflow-hidden border border-slate-200 shadow-sm ${
                    isLeft ? 'md:order-1' : 'md:order-2'
                  }`}
                  style={{
                    flexBasis: `${safeImgPct}%`,
                    height: `${imageHeightPx}px`,
                    borderRadius: `${borderRadius}px`,
                  }}
                >
                  {imageUrl && (
                    <img src={imageUrl} alt={heading} className="w-full h-full" style={{ objectFit: imageFit }} />
                  )}
                </div>
              </div>
            </section>
          );
        },
      },

      ColumnsBlock: {
        label: 'Colunas Livres (arraste blocos dentro)',
        fields: {
          columns: {
            type: 'radio',
            label: 'Quantidade de Colunas',
            options: [
              { label: '2 Colunas', value: 2 },
              { label: '3 Colunas', value: 3 },
            ],
          },
          gapPx: createSliderField('Espaço entre Colunas', 8, 64, 4, 'px', 24),
          backgroundColor: createColorField('Cor de Fundo', '#FFFFFF'),
          paddingY: createSliderField('Espaçamento Vertical', 12, 90, 4, 'px', 32),
        },
        defaultProps: {
          columns: 2,
          gapPx: 24,
          backgroundColor: '#FFFFFF',
          paddingY: 32,
        },
        render: ({ columns = 2, gapPx = 24, backgroundColor = '#FFFFFF', paddingY = 32 }) => (
          <section style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}>
            <div
              className="w-full px-5 sm:px-8 grid grid-cols-1 md:grid-cols-2"
              style={{
                gridTemplateColumns:
                  columns === 3 ? 'repeat(auto-fit, minmax(240px, 1fr))' : undefined,
                gap: `${gapPx}px`,
              }}
            >
              {Array.from({ length: columns }).map((_, idx) => (
                <div key={idx} className="min-h-[80px]">
                  <DropZone zone={`dash-column-${idx}`} />
                </div>
              ))}
            </div>
          </section>
        ),
      },
    },
  };
}
