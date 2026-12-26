import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  DollarSign,
  Percent,
  Scale,
  Tractor,
  Pencil,
  Info,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/ContentContext';
import { IS_READONLY_MODE } from '../../config/appMode';
import { CropProductionMap, type MapColorPaletteId } from '../maps/CropProductionMap';
import { RankingBarChart } from '../charts/RankingBarChart';
import type { AreaOfInterest, CropItem } from '../../types/pam';
import { formatCompactBRL, formatNumber, formatPercent } from '../../utils/formatters';
import { generateCropPalette } from '../../utils/colorPalette';
import {
  computeClassBreaks,
  getClassIndexForValue,
  type ClassificationMethod,
} from '../../utils/classification';

export type DashboardTab = 'visao-geral' | 'por-estado' | 'comparativo';
export type CompareArea = 'nacional' | AreaOfInterest;

export type DashboardColumnOrder =
  | 'kpis-map-charts'
  | 'map-kpis-charts'
  | 'charts-map-kpis'
  | 'kpis-charts-map';

export interface DashboardHeaderConfig {
  useCropColor?: boolean;
  logoUrl?: string;
  logoLinkUrl?: string;
  logoText?: string;
  accentColor?: string;
  headerHeightPx?: number;
  titleSize?: number;
  tabLabelOverview?: string;
  tabLabelByState?: string;
  tabLabelCompare?: string;
  showTabOverview?: boolean;
  showTabByState?: boolean;
  showTabCompare?: boolean;
}

export interface DashboardLayoutConfig {
  columnOrder?: DashboardColumnOrder;
  leftColWidthPct?: number;
  rightColWidthPct?: number;
  columnGapPx?: number;
  kpiGapPx?: number;
  paddingX?: number;
  paddingY?: number;
  pageBackgroundColor?: string;
  cardBackgroundColor?: string;
}

export interface DashboardKpisConfig {
  prodLabel?: string;
  yieldLabel?: string;
  valueLabel?: string;
  shareLabel?: string;
  useCropColor?: boolean;
  valueColor?: string;
  valueSize?: number;
  labelColor?: string;
  labelSize?: number;
  showProd?: boolean;
  showYield?: boolean;
  showValue?: boolean;
  showShare?: boolean;
  showNarrative?: boolean;
}

export interface DashboardMapConfig {
  titlePrefix?: string;
  titleColor?: string;
  titleSize?: number;
  colorPalette?: MapColorPaletteId;
  classificationMethod?: ClassificationMethod;
  unitLabel?: string;
  showNavControls?: boolean;
  defaultZoom?: number;
}

export interface DashboardChartsConfig {
  productionTitle?: string;
  yieldTitle?: string;
  compareTitle?: string;
  compareSubtitle?: string;
  useCropColor?: boolean;
  barColor?: string;
  titleColor?: string;
  titleSize?: number;
  topCount?: number;
  compareTopCount?: number;
  sourceFooter?: string;
  sourceColor?: string;
}

export interface DashboardByStateConfig {
  filterLabel?: string;
  allStatesLabel?: string;
  columnOrder?: DashboardColumnOrder;
  mapTitlePrefix?: string;
  defaultZoom?: number;
  showNavControls?: boolean;
  productionChartTitle?: string;
  yieldChartTitle?: string;
  topCount?: number;
  showNarrative?: boolean;
}

export interface DashboardCompareConfig {
  mapTitlePrefix?: string;
  defaultZoom?: number;
  defaultSwipeActive?: boolean;
  showNationalArea?: boolean;
  defaultArea?: CompareArea;
  rankingTitle?: string;
  rankingSubtitle?: string;
  topCount?: number;
  showProdKpi?: boolean;
  showYieldKpi?: boolean;
  leftColWidthPct?: number;
  rightColWidthPct?: number;
}

export interface DashboardDrawerConfig {
  showDrawer?: boolean;
  useCropColor?: boolean;
  backgroundColor?: string;
  widthPct?: number;
}

const AREA_LABELS: Record<AreaOfInterest, string> = {
  nordeste: 'Nordeste',
  sudene: 'Sudene',
  semiarido: 'Semiárido',
  caatinga: 'Caatinga',
};

const COMPARE_AREA_LABELS: Record<CompareArea, string> = {
  nacional: 'Nacional',
  nordeste: 'Nordeste',
  sudene: 'Sudene',
  semiarido: 'Semiárido',
  caatinga: 'Caatinga',
};

export interface CultureDashboardCoreProps {
  crop: CropItem;
  forcedTab?: DashboardTab;
  // Legacy flat props (kept for 100% compatibility with previously saved layouts)
  mapTitlePrefix?: string;
  productionChartTitle?: string;
  yieldChartTitle?: string;
  sourceFooter?: string;
  accentColor?: string;
  // Organized flexible editor groups
  header?: DashboardHeaderConfig;
  layout?: DashboardLayoutConfig;
  kpis?: DashboardKpisConfig;
  map?: DashboardMapConfig;
  charts?: DashboardChartsConfig;
  byState?: DashboardByStateConfig;
  compare?: DashboardCompareConfig;
  drawer?: DashboardDrawerConfig;
  isEditorPreview?: boolean;
}

function formatMuniLabel(name: string, uf: string): string {
  const cleanName = name.replace(/\s*(?:[-–]\s*[A-Z]{2}|\([A-Z]{2}\))\s*$/i, '').trim();
  return uf ? `${cleanName}-${uf}` : cleanName;
}

export const CultureDashboardCore: React.FC<CultureDashboardCoreProps> = ({
  crop,
  forcedTab,
  mapTitlePrefix,
  productionChartTitle,
  yieldChartTitle,
  sourceFooter,
  accentColor: legacyAccentColor,
  header,
  layout,
  kpis,
  map: mapCfg,
  charts,
  byState,
  compare,
  drawer,
  isEditorPreview = false,
}) => {
  const { content } = useSiteContent();
  const navigate = useNavigate();

  // Dynamic crop-specific color vs fixed editor override
  const useCropPrimaryColor = header?.useCropColor ?? true;
  const accentColor = useCropPrimaryColor
    ? crop.accentColor || header?.accentColor || legacyAccentColor || '#9A8C38'
    : header?.accentColor || legacyAccentColor || crop.accentColor || '#9A8C38';

  const cropPalette = useMemo(() => generateCropPalette(accentColor), [accentColor]);

  const logoUrl = header?.logoUrl?.trim() || './logo-data-nordeste.png';
  const logoLinkUrl = header?.logoLinkUrl?.trim() || 'https://datanordeste.sudene.gov.br/';
  const logoText = header?.logoText ?? 'DATA NORDESTE';
  const headerHeightPx = header?.headerHeightPx ?? 56;
  const titleSize = header?.titleSize ?? 34;

  const showTabOverview = header?.showTabOverview ?? true;
  const showTabByState = header?.showTabByState ?? true;
  const showTabCompareGlobal = header?.showTabCompare ?? true;
  const cropAllowsComparativo = crop.enableComparativo !== false;
  const showTabCompare = showTabCompareGlobal && cropAllowsComparativo;
  const comparativoDisabledReason =
    crop.comparativoDisabledReason?.trim() ||
    'Esta cultura foi incorporada recentemente à PAM/IBGE e ainda não possui série histórica anterior para análise comparativa.';

  // Units per crop (Abacaxi & Coco-da-baía -> Mil frutos / frutos/ha; others -> Toneladas / kg/ha)
  const isFruitUnit = crop.quantityUnit === 'mil_frutos';
  const qtyUnitShort = isFruitUnit ? 'mil frutos' : 't';
  const qtyUnitLong = isFruitUnit ? 'mil frutos' : 'toneladas';
  const yieldUnitText = crop.yieldUnit || (isFruitUnit ? 'frutos/ha' : 'kg/ha');
  const yieldUnitFull = isFruitUnit ? 'frutos por hectare' : 'quilogramas por hectare';

  const visibleTabs = useMemo(() => {
    const list: Array<{ id: DashboardTab; label: string }> = [];
    if (showTabOverview) list.push({ id: 'visao-geral', label: header?.tabLabelOverview || 'Visão Geral' });
    if (showTabByState) list.push({ id: 'por-estado', label: header?.tabLabelByState || 'Por estado' });
    if (showTabCompare) list.push({ id: 'comparativo', label: header?.tabLabelCompare || 'Comparativo' });
    if (list.length === 0) list.push({ id: 'visao-geral', label: 'Visão Geral' });
    return list;
  }, [
    showTabOverview,
    showTabByState,
    showTabCompare,
    header?.tabLabelOverview,
    header?.tabLabelByState,
    header?.tabLabelCompare,
  ]);

  const overviewColumnOrder: DashboardColumnOrder = layout?.columnOrder ?? 'kpis-map-charts';
  const leftColWidthPct = Math.min(34, Math.max(16, layout?.leftColWidthPct ?? 21.5));
  const rightColWidthPct = Math.min(34, Math.max(16, layout?.rightColWidthPct ?? 22.5));
  const columnGapPx = layout?.columnGapPx ?? 24;
  const kpiGapPx = layout?.kpiGapPx ?? 20;
  const paddingX = layout?.paddingX ?? 28;
  const paddingY = layout?.paddingY ?? 20;
  const pageBackgroundColor = layout?.pageBackgroundColor || '#F4F5F6';
  const cardBackgroundColor = layout?.cardBackgroundColor || '#FFFFFF';

  const kpiValueColor =
    (kpis?.useCropColor ?? true) && useCropPrimaryColor
      ? accentColor
      : kpis?.valueColor || accentColor;
  const kpiValueSize = kpis?.valueSize ?? 23;
  const kpiLabelColor = kpis?.labelColor || '#1E293B';
  const kpiLabelSize = kpis?.labelSize ?? 13;
  const showKpiProd = kpis?.showProd ?? true;
  const showKpiYield = kpis?.showYield ?? true;
  const showKpiValue = kpis?.showValue ?? true;
  const showKpiShare = kpis?.showShare ?? true;
  const showNarrativeOverview = kpis?.showNarrative ?? true;

  const resolvedMapTitlePrefix = mapCfg?.titlePrefix || mapTitlePrefix || 'Mapa da Produção';
  const mapTitleColor = mapCfg?.titleColor || '#0F172A';
  const mapTitleSize = mapCfg?.titleSize ?? 15;
  const mapColorPalette: MapColorPaletteId = mapCfg?.colorPalette ?? 'auto-cultura';
  const mapClassificationMethod: ClassificationMethod = mapCfg?.classificationMethod ?? 'jenks';
  const mapUnitLabel = isFruitUnit ? 'mil frutos' : (mapCfg?.unitLabel || 'toneladas');
  const showMapNavControls = mapCfg?.showNavControls ?? true;
  const mapDefaultZoom = mapCfg?.defaultZoom ?? 4.35;

  const defaultProdTitle = `Destaque em produção (${qtyUnitShort})`;
  const defaultYieldTitle = `Destaques em Rendimentos (${yieldUnitText})`;
  const resolvedProdChartTitle = isFruitUnit
    ? defaultProdTitle
    : charts?.productionTitle || productionChartTitle || defaultProdTitle;
  const resolvedYieldChartTitle = isFruitUnit
    ? defaultYieldTitle
    : charts?.yieldTitle || yieldChartTitle || defaultYieldTitle;
  const chartBarColor =
    (charts?.useCropColor ?? true) && useCropPrimaryColor
      ? accentColor
      : charts?.barColor || accentColor;
  const chartTitleColor = charts?.titleColor || '#0F172A';
  const chartTitleSize = charts?.titleSize ?? 15;
  const chartTopCount = charts?.topCount ?? 3;
  const resolvedSourceFooter = charts?.sourceFooter || sourceFooter || 'Fonte: IBGE';
  const sourceColor = charts?.sourceColor || '#1E293B';

  // Tab 2: Por estado dedicated settings
  const byStateFilterLabel = byState?.filterLabel || 'Estados:';
  const byStateAllLabel = byState?.allStatesLabel || '- Todos -';
  const byStateColumnOrder: DashboardColumnOrder = byState?.columnOrder ?? overviewColumnOrder;
  const byStateMapTitlePrefix = byState?.mapTitlePrefix || resolvedMapTitlePrefix;
  const byStateZoom = byState?.defaultZoom ?? 4.0;
  const byStateShowNav = byState?.showNavControls ?? showMapNavControls;
  const byStateProdChartTitle = isFruitUnit
    ? defaultProdTitle
    : byState?.productionChartTitle || resolvedProdChartTitle;
  const byStateYieldChartTitle = isFruitUnit
    ? defaultYieldTitle
    : byState?.yieldChartTitle || resolvedYieldChartTitle;
  const byStateTopCount = byState?.topCount ?? 5;
  const byStateShowNarrative = byState?.showNarrative ?? showNarrativeOverview;

  // Tab 3: Comparativo dedicated settings
  const compareMapTitlePrefix = compare?.mapTitlePrefix || resolvedMapTitlePrefix;
  const compareZoom = compare?.defaultZoom ?? 4.1;
  const compareDefaultSwipe = compare?.defaultSwipeActive ?? true;
  const compareShowNational = compare?.showNationalArea ?? true;
  const compareDefaultArea: CompareArea = compare?.defaultArea ?? (compareShowNational ? 'nacional' : 'nordeste');
  const compareRankingTitle = compare?.rankingTitle || charts?.compareTitle || 'Ranking dos municípios';
  const compareRankingSubtitle = isFruitUnit
    ? `Por quantidade produzida (${qtyUnitShort})`
    : compare?.rankingSubtitle || charts?.compareSubtitle || 'Por quantidade produzida (t)';
  const compareTopCount = compare?.topCount ?? charts?.compareTopCount ?? 10;
  const compareShowProdKpi = compare?.showProdKpi ?? showKpiProd;
  const compareShowYieldKpi = compare?.showYieldKpi ?? showKpiYield;
  const compareLeftColPct = Math.min(34, Math.max(16, compare?.leftColWidthPct ?? leftColWidthPct));
  const compareRightColPct = Math.min(34, Math.max(16, compare?.rightColWidthPct ?? rightColWidthPct));

  // Drawer settings
  const showDrawer = drawer?.showDrawer ?? true;
  const drawerBg =
    (drawer?.useCropColor ?? true) && useCropPrimaryColor
      ? cropPalette.softSurface
      : drawer?.backgroundColor || '#F4F3E4';
  const drawerWidthPct = Math.min(40, Math.max(18, drawer?.widthPct ?? 23.5));

  const years = content.availableYears;
  const latestYear = years[years.length - 1] ?? content.defaultYear;
  const earliestYear = years[0] ?? latestYear;

  const [internalTab, setInternalTab] = useState<DashboardTab>('visao-geral');
  const activeTab = forcedTab ?? internalTab;

  const [area, setArea] = useState<AreaOfInterest>('nordeste');
  const [compareArea, setCompareArea] = useState<CompareArea>(compareDefaultArea);
  const [selectedYear, setSelectedYear] = useState<number>(latestYear);
  const [selectedUf, setSelectedUf] = useState<string>('ALL');
  const [compareYearA, setCompareYearA] = useState<number>(earliestYear);
  const [compareYearB, setCompareYearB] = useState<number>(latestYear);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showCompareReasonBox, setShowCompareReasonBox] = useState(false);

  // Bidirectional interactive filters across Map <-> Charts <-> KPIs <-> Legend!
  const [selectedMuniCode, setSelectedMuniCode] = useState<string | null>(null);
  const [selectedClassIndex, setSelectedClassIndex] = useState<number | null>(null);
  const [zoomToMuniTick, setZoomToMuniTick] = useState(0);

  // Reset cross-filters cleanly when switching crop, tab, area, or year
  useEffect(() => {
    setSelectedMuniCode(null);
    setSelectedClassIndex(null);
  }, [crop.id, activeTab, area, compareArea, selectedYear, compareYearA, compareYearB]);

  // Keep selectedYear & comparison years valid if availableYears updates from PostgreSQL
  useEffect(() => {
    if (years.length === 0) return;
    if (!years.includes(selectedYear)) setSelectedYear(latestYear);
    if (!years.includes(compareYearA)) setCompareYearA(earliestYear);
    if (!years.includes(compareYearB)) setCompareYearB(latestYear);
  }, [years, latestYear, earliestYear, selectedYear, compareYearA, compareYearB]);

  // Sync default compare area when changed in editor
  useEffect(() => {
    setCompareArea(compareDefaultArea);
  }, [compareDefaultArea]);

  useEffect(() => {
    setShowCompareReasonBox(false);
  }, [crop.id]);

  useEffect(() => {
    if (!forcedTab && !visibleTabs.some((t) => t.id === internalTab)) {
      setInternalTab(visibleTabs[0].id);
    }
  }, [visibleTabs, internalTab, forcedTab]);

  const compareAreasList = useMemo<CompareArea[]>(() => {
    const base: CompareArea[] = ['nordeste', 'sudene', 'semiarido', 'caatinga'];
    return compareShowNational ? ['nacional', ...base] : base;
  }, [compareShowNational]);

  const fallbackZeroStats = useMemo(
    () => ({
      year: selectedYear,
      productionTons: 0,
      yieldKgHa: 0,
      productionValueBRL: 0,
      plantedAreaHa: 0,
      harvestedAreaHa: 0,
      nationalSharePct: 0,
      nationalProductionTons: 0,
      nationalYieldKgHa: 0,
      nationalValueBRL: 0,
    }),
    [selectedYear]
  );

  const statsCurrent =
    crop.areaStats?.[area]?.[selectedYear] ??
    crop.areaStats?.nordeste?.[latestYear] ??
    fallbackZeroStats;

  const filteredMunicipalities = useMemo(
    () =>
      crop.municipalityStats.filter(
        (m) => m.year === selectedYear && m.areas.includes(area)
      ),
    [crop.municipalityStats, selectedYear, area]
  );

  const compareMunisA = useMemo(
    () =>
      crop.municipalityStats.filter(
        (m) => m.year === compareYearA && (compareArea === 'nacional' || m.areas.includes(compareArea))
      ),
    [crop.municipalityStats, compareYearA, compareArea]
  );

  const compareMunisB = useMemo(
    () =>
      crop.municipalityStats.filter(
        (m) => m.year === compareYearB && (compareArea === 'nacional' || m.areas.includes(compareArea))
      ),
    [crop.municipalityStats, compareYearB, compareArea]
  );

  const compareKpis = useMemo(() => {
    const getForYear = (y: number) => {
      if (compareArea === 'nacional') {
        const ref = crop.areaStats.nordeste[y] ?? statsCurrent;
        return {
          productionTons: ref.nationalProductionTons,
          yieldKgHa: ref.nationalYieldKgHa,
          yieldLabel: kpis?.yieldLabel || `Rendimento Nacional (${yieldUnitText})`,
        };
      }
      const ref = crop.areaStats[compareArea]?.[y] ?? statsCurrent;
      return {
        productionTons: ref.productionTons,
        yieldKgHa: ref.yieldKgHa,
        yieldLabel: kpis?.yieldLabel || `Rendimento ${AREA_LABELS[compareArea]} (${yieldUnitText})`,
      };
    };
    return { a: getForYear(compareYearA), b: getForYear(compareYearB) };
  }, [crop.areaStats, compareArea, compareYearA, compareYearB, statsCurrent, kpis?.yieldLabel, yieldUnitText]);

  const stateRecordsYear = useMemo(
    () => crop.stateStats.filter((s) => s.year === selectedYear),
    [crop.stateStats, selectedYear]
  );

  // Stable full-recorte class breaks (so clicking a legend class or municipality never shifts legend ranges!)
  const activeClassBreaks = useMemo(() => {
    let vals: number[];
    if (activeTab === 'por-estado') {
      vals = stateRecordsYear.map((s) => s.productionTons);
    } else if (activeTab === 'comparativo') {
      vals = [
        ...compareMunisA.map((m) => m.productionTons),
        ...compareMunisB.map((m) => m.productionTons),
      ];
    } else {
      vals = filteredMunicipalities.map((m) => m.productionTons);
    }
    return computeClassBreaks(vals, 5, mapClassificationMethod);
  }, [
    activeTab,
    filteredMunicipalities,
    compareMunisA,
    compareMunisB,
    stateRecordsYear,
    mapClassificationMethod,
  ]);

  // Filtered subsets driven by Legend Interval click and/or Municipality click
  const classFilteredMunicipalities = useMemo(() => {
    if (selectedClassIndex === null) return filteredMunicipalities;
    return filteredMunicipalities.filter(
      (m) => getClassIndexForValue(m.productionTons, activeClassBreaks, 5) === selectedClassIndex
    );
  }, [filteredMunicipalities, selectedClassIndex, activeClassBreaks]);

  const classFilteredCompareA = useMemo(() => {
    if (selectedClassIndex === null) return compareMunisA;
    return compareMunisA.filter(
      (m) => getClassIndexForValue(m.productionTons, activeClassBreaks, 5) === selectedClassIndex
    );
  }, [compareMunisA, selectedClassIndex, activeClassBreaks]);

  const classFilteredCompareB = useMemo(() => {
    if (selectedClassIndex === null) return compareMunisB;
    return compareMunisB.filter(
      (m) => getClassIndexForValue(m.productionTons, activeClassBreaks, 5) === selectedClassIndex
    );
  }, [compareMunisB, selectedClassIndex, activeClassBreaks]);

  const classFilteredStates = useMemo(() => {
    if (selectedClassIndex === null) return stateRecordsYear;
    return stateRecordsYear.filter(
      (s) => getClassIndexForValue(s.productionTons, activeClassBreaks, 5) === selectedClassIndex
    );
  }, [stateRecordsYear, selectedClassIndex, activeClassBreaks]);

  const selectedMuniRecord = useMemo(
    () =>
      selectedMuniCode
        ? filteredMunicipalities.find((m) => m.ibgeCode === selectedMuniCode) ?? null
        : null,
    [selectedMuniCode, filteredMunicipalities]
  );

  const selectedCompareMuniA = useMemo(
    () =>
      selectedMuniCode
        ? compareMunisA.find((m) => m.ibgeCode === selectedMuniCode) ?? null
        : null,
    [selectedMuniCode, compareMunisA]
  );

  const selectedCompareMuniB = useMemo(
    () =>
      selectedMuniCode
        ? compareMunisB.find((m) => m.ibgeCode === selectedMuniCode) ?? null
        : null,
    [selectedMuniCode, compareMunisB]
  );

  const handleToggleMunicipalityFromMap = (ibgeCode: string) => {
    if (!ibgeCode) {
      setSelectedMuniCode(null);
      return;
    }
    setSelectedMuniCode((prev) => (prev === ibgeCode ? null : ibgeCode));
  };

  const handleToggleMunicipalityFromChart = (ibgeCode: string) => {
    setSelectedMuniCode((prev) => {
      if (prev === ibgeCode) return null;
      setZoomToMuniTick((t) => t + 1);
      return ibgeCode;
    });
  };

  const handleToggleStateFromChart = (uf: string) => {
    setSelectedUf((prev) => (prev === uf ? 'ALL' : uf));
  };

  const handleSelectLegendClass = (idx: number | null) => {
    setSelectedClassIndex(idx);
    setSelectedMuniCode(null);
    if (activeTab === 'por-estado' && idx !== null) {
      setSelectedUf('ALL');
    }
  };

  const compareKpisInteractive = useMemo(() => {
    const summarizeSubset = (
      list: typeof compareMunisA,
      fallback: { productionTons: number; yieldKgHa: number; yieldLabel: string },
      selectedRec: typeof selectedCompareMuniA
    ) => {
      if (selectedRec) {
        return {
          productionTons: selectedRec.productionTons,
          yieldKgHa: selectedRec.yieldKgHa,
          yieldLabel: `Rendimento ${formatMuniLabel(selectedRec.name, selectedRec.uf)} (${yieldUnitText})`,
        };
      }
      if (selectedMuniCode) {
        return {
          productionTons: 0,
          yieldKgHa: 0,
          yieldLabel: `Rendimento Município (${yieldUnitText})`,
        };
      }
      if (selectedClassIndex !== null) {
        const prod = list.reduce((acc, m) => acc + m.productionTons, 0);
        const harv = list.reduce((acc, m) => acc + m.harvestedAreaHa, 0);
        const yld = harv > 0 ? Math.round((prod * 1000) / harv) : 0;
        return {
          productionTons: Math.round(prod),
          yieldKgHa: yld,
          yieldLabel: `Rendimento da Faixa (${yieldUnitText})`,
        };
      }
      return fallback;
    };

    return {
      a: summarizeSubset(classFilteredCompareA, compareKpis.a, selectedCompareMuniA),
      b: summarizeSubset(classFilteredCompareB, compareKpis.b, selectedCompareMuniB),
    };
  }, [
    classFilteredCompareA,
    classFilteredCompareB,
    compareKpis,
    selectedCompareMuniA,
    selectedCompareMuniB,
    selectedMuniCode,
    selectedClassIndex,
    yieldUnitText,
  ]);

  const selectedStateRecord = useMemo(
    () => (selectedUf === 'ALL' ? null : stateRecordsYear.find((s) => s.uf === selectedUf) ?? null),
    [selectedUf, stateRecordsYear]
  );

  const kpiValues = useMemo(() => {
    const defaultProdKpiLabel = `Produção (${qtyUnitShort})`;
    const resolvedProdKpiLabel = isFruitUnit ? defaultProdKpiLabel : kpis?.prodLabel || defaultProdKpiLabel;

    if (activeTab === 'por-estado') {
      if (selectedStateRecord) {
        const share =
          statsCurrent.nationalValueBRL > 0
            ? (selectedStateRecord.productionValueBRL / statsCurrent.nationalValueBRL) * 100
            : 0;
        return {
          prodLabel: resolvedProdKpiLabel,
          prodValue: formatNumber(selectedStateRecord.productionTons),
          yieldLabel: kpis?.yieldLabel || `Rendimento ${selectedStateRecord.ufName} (${yieldUnitText})`,
          yieldValue: formatNumber(selectedStateRecord.yieldKgHa),
          valLabel: kpis?.valueLabel || `Valor da Produção (${selectedStateRecord.uf})`,
          valValue: formatCompactBRL(selectedStateRecord.productionValueBRL),
          shareLabel: kpis?.shareLabel || 'Representatividade Nacional do valor',
          shareValue: formatPercent(share, 1),
          narrative: `Em ${selectedYear}, o estado de ${selectedStateRecord.ufName} produziu ${formatNumber(selectedStateRecord.productionTons)} ${qtyUnitLong} de ${crop.name}, apresentando um rendimento médio de ${formatNumber(selectedStateRecord.yieldKgHa)} ${yieldUnitFull}.`,
        };
      }
      if (selectedClassIndex !== null) {
        const prod = classFilteredStates.reduce((acc, s) => acc + s.productionTons, 0);
        const val = classFilteredStates.reduce((acc, s) => acc + s.productionValueBRL, 0);
        const harv = classFilteredStates.reduce((acc, s) => acc + s.harvestedAreaHa, 0);
        const yld = harv > 0 ? Math.round((prod * 1000) / harv) : 0;
        const share = statsCurrent.nationalValueBRL > 0 ? (val / statsCurrent.nationalValueBRL) * 100 : 0;
        return {
          prodLabel: resolvedProdKpiLabel,
          prodValue: formatNumber(Math.round(prod)),
          yieldLabel: `Rendimento da Faixa (${yieldUnitText})`,
          yieldValue: formatNumber(yld),
          valLabel: 'Valor da Produção (Faixa)',
          valValue: formatCompactBRL(val),
          shareLabel: 'Representatividade Nacional do valor',
          shareValue: formatPercent(share, 1),
          narrative: `Faixa selecionada na legenda: ${classFilteredStates.length} estado(s) somaram ${formatNumber(Math.round(prod))} ${qtyUnitLong} de ${crop.name} em ${selectedYear}.`,
        };
      }
      return {
        prodLabel: resolvedProdKpiLabel,
        prodValue: formatNumber(statsCurrent.nationalProductionTons),
        yieldLabel: kpis?.yieldLabel || `Rendimento Nacional (${yieldUnitText})`,
        yieldValue: formatNumber(statsCurrent.nationalYieldKgHa),
        valLabel: kpis?.valueLabel || 'Valor da Produção Nacional',
        valValue: formatCompactBRL(statsCurrent.nationalValueBRL),
        shareLabel: kpis?.shareLabel || 'Representatividade Nacional do valor',
        shareValue: formatPercent(statsCurrent.nationalSharePct, 0),
        narrative: `Em ${selectedYear}, a produção nacional de ${crop.name} foi de ${formatNumber(statsCurrent.nationalProductionTons)} ${qtyUnitLong}, apresentando um rendimento de ${formatNumber(statsCurrent.nationalYieldKgHa)} ${yieldUnitFull}.`,
      };
    }

    // Visão Geral — Selected single municipality!
    if (selectedMuniRecord) {
      const muniTitle = formatMuniLabel(selectedMuniRecord.name, selectedMuniRecord.uf);
      const share =
        statsCurrent.nationalValueBRL > 0
          ? (selectedMuniRecord.productionValueBRL / statsCurrent.nationalValueBRL) * 100
          : 0;
      return {
        prodLabel: resolvedProdKpiLabel,
        prodValue: formatNumber(selectedMuniRecord.productionTons),
        yieldLabel: `Rendimento ${muniTitle} (${yieldUnitText})`,
        yieldValue: formatNumber(selectedMuniRecord.yieldKgHa),
        valLabel: `Valor da Produção (${muniTitle})`,
        valValue: formatCompactBRL(selectedMuniRecord.productionValueBRL),
        shareLabel: 'Representatividade Nacional do valor',
        shareValue: formatPercent(share, 2),
        narrative: `Em ${selectedYear}, o município de ${muniTitle} produziu ${formatNumber(selectedMuniRecord.productionTons)} ${qtyUnitLong} de ${crop.name}, com rendimento médio de ${formatNumber(selectedMuniRecord.yieldKgHa)} ${yieldUnitFull} e área colhida de ${formatNumber(selectedMuniRecord.harvestedAreaHa)} ha.`,
      };
    }

    // Visão Geral — Selected legend interval!
    if (selectedClassIndex !== null) {
      const prod = classFilteredMunicipalities.reduce((acc, m) => acc + m.productionTons, 0);
      const val = classFilteredMunicipalities.reduce((acc, m) => acc + m.productionValueBRL, 0);
      const harv = classFilteredMunicipalities.reduce((acc, m) => acc + m.harvestedAreaHa, 0);
      const yld = harv > 0 ? Math.round((prod * 1000) / harv) : 0;
      const share = statsCurrent.nationalValueBRL > 0 ? (val / statsCurrent.nationalValueBRL) * 100 : 0;
      const low = activeClassBreaks[selectedClassIndex] ?? 0;
      const high = activeClassBreaks[selectedClassIndex + 1] ?? 0;
      return {
        prodLabel: resolvedProdKpiLabel,
        prodValue: formatNumber(Math.round(prod)),
        yieldLabel: `Rendimento da Faixa (${yieldUnitText})`,
        yieldValue: formatNumber(yld),
        valLabel: 'Valor da Produção (Faixa)',
        valValue: formatCompactBRL(val),
        shareLabel: 'Representatividade Nacional do valor',
        shareValue: formatPercent(share, 1),
        narrative: `Em ${selectedYear}, os ${classFilteredMunicipalities.length} municípios na faixa de ${formatNumber(low)} a ${formatNumber(high)} ${qtyUnitLong} (${AREA_LABELS[area]}) somaram ${formatNumber(Math.round(prod))} ${qtyUnitLong} de ${crop.name}, com rendimento médio de ${formatNumber(yld)} ${yieldUnitFull}.`,
      };
    }

    return {
      prodLabel: resolvedProdKpiLabel,
      prodValue: formatNumber(statsCurrent.productionTons),
      yieldLabel: kpis?.yieldLabel || `Rendimento do ${AREA_LABELS[area]} (${yieldUnitText})`,
      yieldValue: formatNumber(statsCurrent.yieldKgHa),
      valLabel: kpis?.valueLabel || 'Valor da Produção',
      valValue: formatCompactBRL(statsCurrent.productionValueBRL),
      shareLabel: kpis?.shareLabel || 'Representatividade Nacional do valor',
      shareValue: formatPercent(statsCurrent.nationalSharePct, 0),
      narrative: `Em ${selectedYear}, o recorte ${AREA_LABELS[area]} produziu ${formatNumber(statsCurrent.productionTons)} ${qtyUnitLong} de ${crop.name}. Isso corresponde a ${formatPercent(statsCurrent.nationalSharePct, 2)} do total produzido nacionalmente, que chegou a ${formatNumber(statsCurrent.nationalProductionTons)} ${qtyUnitLong}.`,
    };
  }, [
    activeTab,
    selectedStateRecord,
    selectedMuniRecord,
    selectedClassIndex,
    classFilteredMunicipalities,
    classFilteredStates,
    activeClassBreaks,
    statsCurrent,
    selectedYear,
    area,
    crop.name,
    isFruitUnit,
    qtyUnitShort,
    qtyUnitLong,
    yieldUnitText,
    yieldUnitFull,
    kpis?.prodLabel,
    kpis?.yieldLabel,
    kpis?.valueLabel,
    kpis?.shareLabel,
  ]);

  const productionChartData = useMemo(() => {
    if (activeTab === 'por-estado') {
      const base = selectedStateRecord ? [selectedStateRecord] : classFilteredStates;
      return [...base]
        .sort((a, b) => b.productionTons - a.productionTons)
        .slice(0, byStateTopCount)
        .map((s) => ({ id: s.uf, label: s.ufName, value: s.productionTons }));
    }
    const base = selectedMuniRecord ? [selectedMuniRecord] : classFilteredMunicipalities;
    return [...base]
      .sort((a, b) => b.productionTons - a.productionTons)
      .slice(0, chartTopCount)
      .map((m) => ({ id: m.ibgeCode, label: formatMuniLabel(m.name, m.uf), value: m.productionTons }));
  }, [
    activeTab,
    selectedMuniRecord,
    selectedStateRecord,
    classFilteredMunicipalities,
    classFilteredStates,
    chartTopCount,
    byStateTopCount,
  ]);

  const yieldChartData = useMemo(() => {
    if (activeTab === 'por-estado') {
      const base = selectedStateRecord ? [selectedStateRecord] : classFilteredStates;
      return [...base]
        .sort((a, b) => b.yieldKgHa - a.yieldKgHa)
        .slice(0, byStateTopCount)
        .map((s) => ({ id: s.uf, label: s.ufName, value: s.yieldKgHa }));
    }
    const base = selectedMuniRecord ? [selectedMuniRecord] : classFilteredMunicipalities;
    return [...base]
      .sort((a, b) => b.yieldKgHa - a.yieldKgHa)
      .slice(0, chartTopCount)
      .map((m) => ({ id: m.ibgeCode, label: formatMuniLabel(m.name, m.uf), value: m.yieldKgHa }));
  }, [
    activeTab,
    selectedMuniRecord,
    selectedStateRecord,
    classFilteredMunicipalities,
    classFilteredStates,
    chartTopCount,
    byStateTopCount,
  ]);

  const compareChartA = useMemo(() => {
    const base = selectedCompareMuniA
      ? [selectedCompareMuniA]
      : selectedMuniCode
        ? []
        : classFilteredCompareA;
    return [...base]
      .sort((a, b) => b.productionTons - a.productionTons)
      .slice(0, compareTopCount)
      .map((m) => ({ id: m.ibgeCode, label: formatMuniLabel(m.name, m.uf), value: m.productionTons }));
  }, [classFilteredCompareA, selectedCompareMuniA, selectedMuniCode, compareTopCount]);

  const compareChartB = useMemo(() => {
    const base = selectedCompareMuniB
      ? [selectedCompareMuniB]
      : selectedMuniCode
        ? []
        : classFilteredCompareB;
    return [...base]
      .sort((a, b) => b.productionTons - a.productionTons)
      .slice(0, compareTopCount)
      .map((m) => ({ id: m.ibgeCode, label: formatMuniLabel(m.name, m.uf), value: m.productionTons }));
  }, [classFilteredCompareB, selectedCompareMuniB, selectedMuniCode, compareTopCount]);

  const activeColumnOrder = activeTab === 'por-estado' ? byStateColumnOrder : overviewColumnOrder;

  const columnLayoutSpec = useMemo(() => {
    switch (activeColumnOrder) {
      case 'map-kpis-charts':
        return {
          kpisOrder: 'xl:order-2',
          mapOrder: 'xl:order-1',
          chartsOrder: 'xl:order-3',
          tracks: `1fr minmax(250px, ${leftColWidthPct}%) minmax(260px, ${rightColWidthPct}%)`,
        };
      case 'charts-map-kpis':
        return {
          kpisOrder: 'xl:order-3',
          mapOrder: 'xl:order-2',
          chartsOrder: 'xl:order-1',
          tracks: `minmax(260px, ${rightColWidthPct}%) 1fr minmax(250px, ${leftColWidthPct}%)`,
        };
      case 'kpis-charts-map':
        return {
          kpisOrder: 'xl:order-1',
          mapOrder: 'xl:order-3',
          chartsOrder: 'xl:order-2',
          tracks: `minmax(250px, ${leftColWidthPct}%) minmax(260px, ${rightColWidthPct}%) 1fr`,
        };
      case 'kpis-map-charts':
      default:
        return {
          kpisOrder: 'xl:order-1',
          mapOrder: 'xl:order-2',
          chartsOrder: 'xl:order-3',
          tracks: `minmax(250px, ${leftColWidthPct}%) 1fr minmax(260px, ${rightColWidthPct}%)`,
        };
    }
  }, [activeColumnOrder, leftColWidthPct, rightColWidthPct]);

  const showNarrativeNow = activeTab === 'por-estado' ? byStateShowNarrative : showNarrativeOverview;

  const renderKpiCard = (icon: React.ReactNode, label: string, value: string, stretch = false) => (
    <div
      className={`rounded-xl border border-slate-200/80 shadow-sm flex overflow-hidden ${
        stretch ? 'shrink-0 xl:shrink xl:flex-1 min-h-[90px] xl:min-h-[76px]' : 'shrink-0 min-h-[92px]'
      }`}
      style={{ backgroundColor: cardBackgroundColor }}
    >
      <div
        className="w-[78px] xl:w-[84px] flex items-center justify-center text-white shrink-0"
        style={{ backgroundColor: accentColor }}
      >
        {icon}
      </div>
      <div className="px-3.5 py-3 flex-1 flex flex-col justify-center items-center text-center min-w-0">
        <p
          className="font-semibold leading-snug"
          style={{ color: kpiLabelColor, fontSize: `${kpiLabelSize}px` }}
        >
          {label}
        </p>
        <p
          className="font-extrabold mt-1.5 leading-tight break-words"
          style={{ color: kpiValueColor, fontSize: `${kpiValueSize}px` }}
        >
          {value}
        </p>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen xl:h-screen xl:overflow-hidden w-full flex flex-col"
      style={{ backgroundColor: pageBackgroundColor }}
    >
      {/* 1. Top Accent Tab Bar */}
      <div className="w-full text-white shadow-sm shrink-0" style={{ backgroundColor: accentColor }}>
        <div
          className="w-full flex items-center justify-between"
          style={{ height: `${headerHeightPx}px`, paddingLeft: paddingX, paddingRight: paddingX }}
        >
          <div className="flex items-end h-full gap-2 pt-2.5">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInternalTab(tab.id)}
                className={`px-6 py-2.5 text-sm font-semibold rounded-t-md transition-colors ${
                  activeTab === tab.id ? 'bg-white shadow-sm' : 'text-white/95 hover:bg-white/10'
                }`}
                style={activeTab === tab.id ? { color: accentColor } : undefined}
              >
                {tab.label}
              </button>
            ))}

            {/* Discrete informative pill when Comparativo is intentionally removed for this crop */}
            {showTabCompareGlobal && !cropAllowsComparativo && (
              <div className="relative self-center pb-1 ml-1">
                <button
                  type="button"
                  onClick={() => setShowCompareReasonBox((v) => !v)}
                  title={comparativoDisabledReason}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/20 hover:bg-black/30 text-white/90 text-xs font-medium transition-colors"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Comparativo indisponível</span>
                </button>

                {showCompareReasonBox && (
                  <div className="absolute left-0 top-full mt-2 z-50 w-80 max-w-[85vw] rounded-xl bg-white text-slate-800 shadow-2xl border border-slate-200 p-4 text-left">
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Info className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                        Por que não há aba Comparativo?
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCompareReasonBox(false)}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {comparativoDisabledReason}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm">
            <a
              href={logoLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={isEditorPreview ? (e) => e.preventDefault() : undefined}
              title={`Acessar ${logoText || 'Data Nordeste'} (${logoLinkUrl})`}
              aria-label={`Acessar ${logoText || 'Data Nordeste'}`}
              className="inline-flex items-center px-2 py-1 rounded-md hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-all hover:scale-[1.03] active:scale-100 shrink-0"
            >
              <img
                src={logoUrl}
                alt={logoText || 'Data Nordeste'}
                className="h-7 sm:h-9 w-auto max-w-[115px] sm:max-w-[140px] object-contain drop-shadow-sm"
              />
            </a>
            {!isEditorPreview && (
              <>
                {!IS_READONLY_MODE && (
                  <Link
                    to="/editor/painel"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/15 hover:bg-white/25 transition-colors font-medium"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Editar Painel</span>
                  </Link>
                )}
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded hover:bg-white/15 transition-colors font-semibold"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 2. Subheader: Crop Name + Context Filters */}
      <div className="w-full bg-white border-b border-slate-200/80 rounded-b-xl shadow-[0_1px_4px_rgba(0,0,0,0.04)] shrink-0 z-20">
        <div
          className="w-full py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
          style={{ paddingLeft: paddingX, paddingRight: paddingX }}
        >
          <div className="flex items-center gap-2.5">
            <h1
              className="font-bold leading-tight tracking-tight"
              style={{ color: accentColor, fontSize: `${titleSize}px` }}
            >
              {crop.name}
            </h1>
            {!isEditorPreview && (
              <select
                aria-label="Trocar cultura"
                title="Trocar cultura"
                value={crop.id}
                onChange={(e) => navigate(`/cultura/${e.target.value}`)}
                className="text-xs border border-transparent hover:border-slate-200 rounded-md px-1.5 py-1 text-slate-400 hover:text-slate-700 bg-transparent hover:bg-slate-50 focus:outline-none cursor-pointer transition-colors max-w-[140px]"
              >
                <optgroup label="Permanentes">
                  {content.crops
                    .filter((c) => c.category === 'permanente')
                    .sort((a, b) => a.rank - b.rank)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.rank}° {c.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Temporárias">
                  {content.crops
                    .filter((c) => c.category === 'temporaria')
                    .sort((a, b) => a.rank - b.rank)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.rank}° {c.name}
                      </option>
                    ))}
                </optgroup>
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
            {activeTab === 'visao-geral' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5">
                <span className="font-bold text-slate-800 text-sm">Áreas de interesse:</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {(Object.keys(AREA_LABELS) as AreaOfInterest[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setArea(a)}
                      style={area === a ? { backgroundColor: accentColor, borderColor: accentColor } : undefined}
                      className={`px-4 py-2 rounded-md text-xs sm:text-sm font-medium border transition-colors ${
                        area === a
                          ? 'text-white shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      {AREA_LABELS[a]}
                    </button>
                  ))}
                  <select
                    aria-label="Ano"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="border border-slate-200 rounded-md px-3 py-2 text-xs sm:text-sm text-slate-700 bg-slate-50 font-semibold"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'por-estado' && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="font-bold text-slate-800 text-sm" htmlFor="uf-filter">
                  {byStateFilterLabel}
                </label>
                <select
                  id="uf-filter"
                  value={selectedUf}
                  onChange={(e) => setSelectedUf(e.target.value)}
                  className="border border-slate-300 rounded-md px-3.5 py-2 text-sm text-slate-700 bg-white min-w-[190px]"
                >
                  <option value="ALL">{byStateAllLabel}</option>
                  {stateRecordsYear
                    .slice()
                    .sort((a, b) => b.productionTons - a.productionTons)
                    .map((s) => (
                      <option key={s.uf} value={s.uf}>
                        {s.ufName} ({s.uf})
                      </option>
                    ))}
                </select>
                <select
                  aria-label="Ano"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-700 bg-slate-50 font-semibold"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeTab === 'comparativo' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3.5">
                <span className="font-bold text-slate-800 text-sm">Áreas de interesse:</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {compareAreasList.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setCompareArea(a)}
                      style={
                        compareArea === a
                          ? { backgroundColor: accentColor, borderColor: accentColor }
                          : undefined
                      }
                      className={`px-4 py-2 rounded-md text-xs sm:text-sm font-medium border transition-colors ${
                        compareArea === a
                          ? 'text-white shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      {COMPARE_AREA_LABELS[a]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Main Content Body */}
      <div
        className="relative flex-1 min-h-0 w-full"
        style={{
          paddingLeft: paddingX,
          paddingRight: paddingX,
          paddingTop: paddingY,
          paddingBottom: paddingY,
        }}
      >
        {showDrawer && !drawerOpen && (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            title="Abrir ficha técnica (Nome Científico e Características)"
            style={{ backgroundColor: accentColor }}
            className="absolute left-0 top-[56%] -translate-y-1/2 z-30 text-white px-1 py-4 rounded-r-md shadow-md hover:opacity-90 transition-opacity"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}

        {showDrawer && drawerOpen && (
          <aside
            className="dash-drawer absolute top-0 bottom-0 left-0 z-30 w-[86vw] sm:w-[320px] border-r border-slate-300/80 shadow-xl p-4 overflow-y-auto"
            style={{
              backgroundColor: drawerBg,
              ['--drawer-w' as string]: `${drawerWidthPct}%`,
            }}
          >
            <div style={{ minWidth: '250px' }}>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                style={{ backgroundColor: accentColor }}
                className="inline-flex items-center gap-1 text-white text-xs font-semibold px-3.5 py-1.5 rounded-md mb-3.5 shadow-sm hover:opacity-90"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Fechar
              </button>

              <img
                src={crop.imageUrl}
                alt={crop.name}
                className="w-full h-44 object-cover rounded-lg shadow-sm border border-slate-200 mb-3.5"
              />

              <h3 className="text-sm font-bold text-slate-900">Nome Científico</h3>
              <p className="text-sm italic text-slate-700 mt-0.5 mb-3.5">{crop.scientificName}</p>

              <h3 className="text-sm font-bold text-slate-900">Características</h3>
              <p className="text-xs sm:text-[13.5px] text-slate-700 leading-relaxed mt-1 whitespace-pre-line">
                {crop.characteristics}
              </p>
            </div>
          </aside>
        )}

        {/* ==================== VISÃO GERAL & POR ESTADO ==================== */}
        {activeTab !== 'comparativo' ? (
          <div
            className="grid grid-cols-1 md:grid-cols-12 xl:grid-cols-none xl:h-full items-stretch dash-desktop-grid"
            style={{
              gap: `${columnGapPx}px`,
              ['--dash-cols' as string]: columnLayoutSpec.tracks,
            }}
          >
            {/* Map Column */}
            <div
              className={`md:col-span-7 md:row-span-2 xl:col-span-1 xl:row-span-1 ${columnLayoutSpec.mapOrder} xl:h-full min-h-0 flex flex-col`}
            >
              <div className="flex items-center justify-between mb-2.5 px-0.5 shrink-0">
                <h2
                  className="font-bold leading-tight"
                  style={{ color: mapTitleColor, fontSize: `${mapTitleSize}px` }}
                >
                  {activeTab === 'por-estado' ? byStateMapTitlePrefix : resolvedMapTitlePrefix}{' '}
                  {selectedYear}
                </h2>
                <span className="text-xs font-medium text-slate-500 flex items-center gap-2">
                  {selectedMuniRecord && activeTab === 'visao-geral' ? (
                    <button
                      type="button"
                      onClick={() => setSelectedMuniCode(null)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 hover:bg-cyan-100 font-semibold transition-colors"
                    >
                      <span>{formatMuniLabel(selectedMuniRecord.name, selectedMuniRecord.uf)}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ) : null}
                  <span>
                    {activeTab === 'visao-geral' ? `Municípios • ${AREA_LABELS[area]}` : 'Brasil por Estado'}
                  </span>
                </span>
              </div>
              <div
                className="rounded-xl border border-slate-200/80 shadow-sm p-4 flex-1 min-h-0 flex flex-col"
                style={{ backgroundColor: cardBackgroundColor }}
              >
                <CropProductionMap
                  mode={activeTab === 'visao-geral' ? 'municipal' : 'state'}
                  activeArea={activeTab === 'visao-geral' ? area : 'nacional'}
                  municipalities={filteredMunicipalities}
                  stateRecords={stateRecordsYear}
                  selectedUf={selectedUf}
                  onSelectUf={activeTab === 'por-estado' ? (uf) => setSelectedUf(uf) : undefined}
                  selectedMuniCode={selectedMuniCode}
                  onSelectMunicipality={handleToggleMunicipalityFromMap}
                  zoomToMuniTick={zoomToMuniTick}
                  externalClassBreaks={activeClassBreaks}
                  selectedClassIndex={selectedClassIndex}
                  onSelectClassIndex={handleSelectLegendClass}
                  yearLabel={String(selectedYear)}
                  unitLabel={mapUnitLabel}
                  yieldUnitLabel={yieldUnitText}
                  accentColor={accentColor}
                  colorPalette={mapColorPalette}
                  classificationMethod={mapClassificationMethod}
                  showNavControls={activeTab === 'por-estado' ? byStateShowNav : showMapNavControls}
                  defaultZoom={activeTab === 'por-estado' ? byStateZoom : mapDefaultZoom}
                  heightClass="h-[460px] md:flex-1 md:min-h-[540px] xl:min-h-[380px]"
                />
              </div>
              <p
                className="mt-2.5 text-xs font-bold hidden md:block xl:hidden"
                style={{ color: sourceColor }}
              >
                {resolvedSourceFooter}
              </p>
            </div>

            {/* KPIs Column */}
            <div
              className={`md:col-span-5 xl:col-span-1 ${columnLayoutSpec.kpisOrder} xl:h-full min-h-0 flex flex-col`}
              style={{ gap: `${kpiGapPx}px` }}
            >
              {showKpiProd &&
                renderKpiCard(<Scale className="w-8 h-8" />, kpiValues.prodLabel, kpiValues.prodValue, true)}
              {showKpiYield &&
                renderKpiCard(<Tractor className="w-8 h-8" />, kpiValues.yieldLabel, kpiValues.yieldValue, true)}
              {showKpiValue &&
                renderKpiCard(<DollarSign className="w-8 h-8" />, kpiValues.valLabel, kpiValues.valValue, true)}
              {showKpiShare &&
                renderKpiCard(<Percent className="w-8 h-8" />, kpiValues.shareLabel, kpiValues.shareValue, true)}

              {showNarrativeNow && (
                <div
                  className="rounded-xl border border-slate-200/80 shadow-sm p-5 hidden xl:flex xl:flex-[1.7] items-start overflow-y-auto"
                  style={{ backgroundColor: cardBackgroundColor }}
                >
                  <p className="text-[13.5px] text-slate-700 leading-relaxed">
                    {kpiValues.narrative}
                  </p>
                </div>
              )}
            </div>

            {/* Charts Column */}
            <div
              className={`md:col-span-5 xl:col-span-1 ${columnLayoutSpec.chartsOrder} xl:h-full min-h-0 flex flex-col`}
              style={{ gap: `${kpiGapPx}px` }}
            >
              <RankingBarChart
                title={activeTab === 'por-estado' ? byStateProdChartTitle : resolvedProdChartTitle}
                data={productionChartData}
                color={chartBarColor}
                unit={qtyUnitShort}
                fillHeight
                cardBackgroundColor={cardBackgroundColor}
                titleColor={chartTitleColor}
                titleSize={chartTitleSize}
                selectedId={activeTab === 'por-estado' ? (selectedUf !== 'ALL' ? selectedUf : null) : selectedMuniCode}
                onSelect={activeTab === 'por-estado' ? handleToggleStateFromChart : handleToggleMunicipalityFromChart}
                onClearSelection={() =>
                  activeTab === 'por-estado' ? setSelectedUf('ALL') : setSelectedMuniCode(null)
                }
              />
              <RankingBarChart
                title={activeTab === 'por-estado' ? byStateYieldChartTitle : resolvedYieldChartTitle}
                data={yieldChartData}
                color={chartBarColor}
                unit={yieldUnitText}
                fillHeight
                cardBackgroundColor={cardBackgroundColor}
                titleColor={chartTitleColor}
                titleSize={chartTitleSize}
                selectedId={activeTab === 'por-estado' ? (selectedUf !== 'ALL' ? selectedUf : null) : selectedMuniCode}
                onSelect={activeTab === 'por-estado' ? handleToggleStateFromChart : handleToggleMunicipalityFromChart}
                onClearSelection={() =>
                  activeTab === 'por-estado' ? setSelectedUf('ALL') : setSelectedMuniCode(null)
                }
              />
              {showNarrativeNow && (
                <div
                  className="rounded-xl border border-slate-200/80 shadow-sm p-4 xl:hidden"
                  style={{ backgroundColor: cardBackgroundColor }}
                >
                  <p className="text-xs text-slate-700 leading-relaxed">{kpiValues.narrative}</p>
                </div>
              )}
              <p
                className="text-right text-xs font-bold pr-0.5 shrink-0 -mt-2 md:hidden xl:block"
                style={{ color: sourceColor }}
              >
                {resolvedSourceFooter}
              </p>
            </div>
          </div>
        ) : !cropAllowsComparativo ? (
          /* Informative empty state if Comparativo is disabled for this crop (e.g., inside editor preview) */
          <div className="h-full min-h-[380px] flex items-center justify-center p-6">
            <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-7 text-center space-y-3">
              <div
                className="w-12 h-12 rounded-full mx-auto flex items-center justify-center text-white"
                style={{ backgroundColor: accentColor }}
              >
                <Info className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Comparativo indisponível para {crop.name}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{comparativoDisabledReason}</p>
            </div>
          </div>
        ) : (
          /* ==================== ABA COMPARATIVO ==================== */
          <div
            className="grid grid-cols-1 lg:grid-cols-none xl:h-full items-stretch dash-compare-grid"
            style={{
              gap: `${columnGapPx}px`,
              ['--dash-cmp-cols' as string]: `minmax(250px, ${compareLeftColPct}%) 1fr minmax(250px, ${compareRightColPct}%)`,
            }}
          >
            {/* Left Column: Year A */}
            <div
              className="order-2 lg:order-1 xl:h-full min-h-0 flex flex-col"
              style={{ gap: `${kpiGapPx}px` }}
            >
              {/* Clear year header shown on smaller screens when columns stack vertically */}
              <div className="lg:hidden flex items-center gap-3 pt-1">
                <div
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-sm shrink-0"
                  style={{ backgroundColor: accentColor }}
                >
                  <span>Ano 1:</span>
                  <select
                    aria-label="Selecionar Ano 1"
                    value={compareYearA}
                    onChange={(e) => setCompareYearA(Number(e.target.value))}
                    className="bg-white/20 text-white rounded px-1.5 py-0.5 font-extrabold focus:outline-none cursor-pointer"
                  >
                    {years.map((y) => (
                      <option key={y} value={y} className="text-slate-900">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="h-px flex-1 bg-slate-300/80" />
                <span className="text-xs font-semibold text-slate-500 shrink-0">
                  {COMPARE_AREA_LABELS[compareArea]}
                </span>
              </div>

              {(compareShowProdKpi || compareShowYieldKpi) && (
                <div className="flex flex-col shrink-0" style={{ gap: `${Math.max(12, kpiGapPx - 4)}px` }}>
                  {compareShowProdKpi &&
                    renderKpiCard(
                      <Scale className="w-8 h-8" />,
                      isFruitUnit ? `Produção (${qtyUnitShort})` : kpis?.prodLabel || 'Produção (t)',
                      formatNumber(compareKpisInteractive.a.productionTons)
                    )}
                  {compareShowYieldKpi &&
                    renderKpiCard(
                      <Tractor className="w-8 h-8" />,
                      compareKpisInteractive.a.yieldLabel,
                      formatNumber(compareKpisInteractive.a.yieldKgHa)
                    )}
                </div>
              )}
              <RankingBarChart
                title={compareRankingTitle}
                subtitle={`${compareRankingSubtitle} (${compareYearA})`}
                data={compareChartA}
                color={chartBarColor}
                unit={qtyUnitShort}
                fillHeight
                cardBackgroundColor={cardBackgroundColor}
                titleColor={chartTitleColor}
                titleSize={chartTitleSize}
                selectedId={selectedMuniCode}
                onSelect={handleToggleMunicipalityFromChart}
                onClearSelection={() => setSelectedMuniCode(null)}
              />
            </div>

            {/* Center Column: Swipe Map */}
            <div className="order-1 lg:order-2 xl:h-full min-h-0 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2 px-0.5 shrink-0">
                <select
                  aria-label="Ano à esquerda (Comparativo)"
                  title="Alterar ano à esquerda"
                  value={compareYearA}
                  onChange={(e) => setCompareYearA(Number(e.target.value))}
                  className="text-base font-bold text-slate-900 bg-transparent hover:bg-white border border-transparent hover:border-slate-300 rounded-md px-2 py-0.5 cursor-pointer transition-colors focus:outline-none focus:bg-white focus:border-slate-300"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                <h2
                  className="font-bold text-center"
                  style={{ color: mapTitleColor, fontSize: `${mapTitleSize + 1}px` }}
                >
                  {compareMapTitlePrefix} {COMPARE_AREA_LABELS[compareArea]}
                </h2>

                <select
                  aria-label="Ano à direita (Comparativo)"
                  title="Alterar ano à direita"
                  value={compareYearB}
                  onChange={(e) => setCompareYearB(Number(e.target.value))}
                  className="text-base font-bold text-slate-900 bg-transparent hover:bg-white border border-transparent hover:border-slate-300 rounded-md px-2 py-0.5 cursor-pointer transition-colors focus:outline-none focus:bg-white focus:border-slate-300 text-right"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="rounded-xl border border-slate-200/80 shadow-sm p-4 flex-1 min-h-0 flex flex-col"
                style={{ backgroundColor: cardBackgroundColor }}
              >
                <CropProductionMap
                  mode="compare"
                  activeArea={compareArea}
                  municipalitiesA={compareMunisA}
                  municipalitiesB={compareMunisB}
                  selectedMuniCode={selectedMuniCode}
                  onSelectMunicipality={handleToggleMunicipalityFromMap}
                  zoomToMuniTick={zoomToMuniTick}
                  externalClassBreaks={activeClassBreaks}
                  selectedClassIndex={selectedClassIndex}
                  onSelectClassIndex={handleSelectLegendClass}
                  yearLabel={`${compareYearA} × ${compareYearB}`}
                  yearALabel={String(compareYearA)}
                  yearBLabel={String(compareYearB)}
                  unitLabel={mapUnitLabel}
                  yieldUnitLabel={yieldUnitText}
                  accentColor={accentColor}
                  colorPalette={mapColorPalette}
                  classificationMethod={mapClassificationMethod}
                  showNavControls={false}
                  defaultZoom={compareZoom}
                  defaultSwipeActive={compareDefaultSwipe}
                  heightClass="h-[460px] lg:flex-1 lg:min-h-[420px]"
                />
              </div>
            </div>

            {/* Right Column: Year B */}
            <div
              className="order-3 xl:h-full min-h-0 flex flex-col"
              style={{ gap: `${kpiGapPx}px` }}
            >
              {/* Clear year header shown on smaller screens when columns stack vertically */}
              <div className="lg:hidden flex items-center gap-3 pt-2">
                <div
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-sm shrink-0"
                  style={{ backgroundColor: accentColor }}
                >
                  <span>Ano 2:</span>
                  <select
                    aria-label="Selecionar Ano 2"
                    value={compareYearB}
                    onChange={(e) => setCompareYearB(Number(e.target.value))}
                    className="bg-white/20 text-white rounded px-1.5 py-0.5 font-extrabold focus:outline-none cursor-pointer"
                  >
                    {years.map((y) => (
                      <option key={y} value={y} className="text-slate-900">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="h-px flex-1 bg-slate-300/80" />
                <span className="text-xs font-semibold text-slate-500 shrink-0">
                  {COMPARE_AREA_LABELS[compareArea]}
                </span>
              </div>

              {(compareShowProdKpi || compareShowYieldKpi) && (
                <div className="flex flex-col shrink-0" style={{ gap: `${Math.max(12, kpiGapPx - 4)}px` }}>
                  {compareShowProdKpi &&
                    renderKpiCard(
                      <Scale className="w-8 h-8" />,
                      isFruitUnit ? `Produção (${qtyUnitShort})` : kpis?.prodLabel || 'Produção (t)',
                      formatNumber(compareKpisInteractive.b.productionTons)
                    )}
                  {compareShowYieldKpi &&
                    renderKpiCard(
                      <Tractor className="w-8 h-8" />,
                      compareKpisInteractive.b.yieldLabel,
                      formatNumber(compareKpisInteractive.b.yieldKgHa)
                    )}
                </div>
              )}
              <RankingBarChart
                title={compareRankingTitle}
                subtitle={`${compareRankingSubtitle} (${compareYearB})`}
                data={compareChartB}
                color={chartBarColor}
                unit={qtyUnitShort}
                fillHeight
                cardBackgroundColor={cardBackgroundColor}
                titleColor={chartTitleColor}
                titleSize={chartTitleSize}
                selectedId={selectedMuniCode}
                onSelect={handleToggleMunicipalityFromChart}
                onClearSelection={() => setSelectedMuniCode(null)}
              />
              <p
                className="text-right text-xs font-bold pr-0.5 shrink-0 -mt-2"
                style={{ color: sourceColor }}
              >
                {resolvedSourceFooter}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
