import type { Data as PuckData } from '@measured/puck';

export type CropCategory = 'permanente' | 'temporaria';

export type AreaOfInterest = 'nordeste' | 'sudene' | 'semiarido' | 'caatinga';

export type NortheastUf = 'MA' | 'PI' | 'CE' | 'RN' | 'PB' | 'PE' | 'AL' | 'SE' | 'BA';

export type MapImageStyle = 'badge' | 'fill';

export interface CropYearStats {
  year: number;
  productionTons: number;
  yieldKgHa: number;
  productionValueBRL: number; // in R$
  plantedAreaHa: number;
  harvestedAreaHa: number;
  nationalSharePct: number; // 0 - 100
  nationalProductionTons: number;
  nationalYieldKgHa: number;
  nationalValueBRL: number;
  customNarrative?: string;
}

export interface StateProductionRecord {
  uf: string;
  ufName: string;
  ibgeCode: string;
  year: number;
  productionTons: number;
  yieldKgHa: number;
  productionValueBRL: number;
  plantedAreaHa: number;
  harvestedAreaHa: number;
}

export interface MunicipalityProductionRecord {
  ibgeCode: string;
  name: string;
  uf: NortheastUf;
  year: number;
  areas: AreaOfInterest[];
  productionTons: number;
  yieldKgHa: number;
  productionValueBRL: number;
  plantedAreaHa: number;
  harvestedAreaHa: number;
  lat: number;
  lng: number;
}

export type CropQuantityUnit = 'toneladas' | 'mil_frutos';
export type CropYieldUnit = 'kg/ha' | 'frutos/ha';

export interface CropDataMapping {
  tableName: string;
  sourceCropValue: string;
  ibgeCodeField: string;
  yearField: string;
  productionField: string;
  yieldField: string;
  valueField: string;
  plantedAreaField: string;
  harvestedAreaField: string;
}

export interface CropItem {
  id: string;
  rank: number;
  name: string;
  category: CropCategory;
  imageUrl: string;
  hoverText: string; // supports **bold**
  scientificName: string;
  characteristics: string;
  accentColor: string;
  quantityUnit?: CropQuantityUnit;
  yieldUnit?: CropYieldUnit;
  enableComparativo?: boolean;
  comparativoDisabledReason?: string;
  /** Identificador da cultura na base de dados PAM (ex: 'graviola', 'sisal-ou-agave-fibra') */
  sourceCropId?: string;
  dataMapping?: CropDataMapping;
  /** Quando true, municipalityStats fica em ./data/culturas/<id>.json e é carregado sob demanda */
  detailsSplit?: boolean;
  areaStats: Record<AreaOfInterest, Record<number, CropYearStats>>;
  stateStats: StateProductionRecord[];
  municipalityStats: MunicipalityProductionRecord[];
}

export interface CropDetailsPayload {
  id: string;
  updatedAt?: string;
  areaStats?: Record<AreaOfInterest, Record<number, CropYearStats>>;
  stateStats?: StateProductionRecord[];
  municipalityStats: MunicipalityProductionRecord[];
}

export interface StateSummaryInfo {
  uf: NortheastUf;
  ufName: string;
  ibgeCode: string;
  center: [number, number]; // [lng, lat]
  color: string;
}

export interface SiteContent {
  version: number;
  updatedAt: string;
  defaultYear: number;
  availableYears: number[];
  homeLayout: PuckData;
  dashboardLayout: PuckData;
  crops: CropItem[];
}

export interface DbCropOption {
  id: string;
  minYear: number;
  maxYear: number;
  yearsCount: number;
  recordsCount: number;
}

export type PersistenceMode = 'api' | 'static';
