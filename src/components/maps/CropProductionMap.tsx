import React, { useEffect, useMemo, useRef, useState } from 'react';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import WebTileLayer from '@arcgis/core/layers/WebTileLayer';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polygon from '@arcgis/core/geometry/Polygon';
import Extent from '@arcgis/core/geometry/Extent';
import ClassBreaksRenderer from '@arcgis/core/renderers/ClassBreaksRenderer';
import SimpleRenderer from '@arcgis/core/renderers/SimpleRenderer';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import TextSymbol from '@arcgis/core/symbols/TextSymbol';
import ScaleBar from '@arcgis/core/widgets/ScaleBar';
import Compass from '@arcgis/core/widgets/Compass';
import Swipe from '@arcgis/core/widgets/Swipe';
import { Home as HomeIcon, Info, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  fetchBoundaryGeoJson,
  fetchBrazilStatesGeoJson,
  fetchNortheastMunicipalitiesGeoJson,
  type TerritorialBoundaryId,
} from '../../services/ibgeGeoService';
import { NORTHEAST_STATES } from '../../data/fallbackStatesGeoJson';
import type { MunicipalityProductionRecord, StateProductionRecord } from '../../types/pam';
import { formatCompactBRL, formatNumber } from '../../utils/formatters';
import { generateCropPalette } from '../../utils/colorPalette';
import {
  computeClassBreaks,
  getClassIndexForValue,
  type ClassificationMethod,
} from '../../utils/classification';

export type DashboardMapMode = 'municipal' | 'state' | 'compare';
export type MapActiveArea = 'nordeste' | 'sudene' | 'semiarido' | 'caatinga' | 'nacional';
export type MapColorPaletteId = 'auto-cultura' | 'terracota' | 'verde' | 'oliva' | 'azul' | 'vinho';

export const MAP_COLOR_PALETTES: Record<
  Exclude<MapColorPaletteId, 'auto-cultura'>,
  { label: string; steps: string[]; border: string }
> = {
  terracota: {
    label: 'Terracota Fixa (Clássico)',
    steps: ['#F6E6D5', '#ECC8A6', '#DEA679', '#C68454', '#9E6137'],
    border: '#C68454',
  },
  verde: {
    label: 'Verde Agrícola (SUDENE)',
    steps: ['#E8F5EC', '#BFE3CB', '#7CC599', '#3D9B68', '#1F5C3D'],
    border: '#2E6B4E',
  },
  oliva: {
    label: 'Oliva Dourado',
    steps: ['#F6F4E2', '#E5DFB0', '#CBC175', '#AA9B42', '#756A24'],
    border: '#9A8C38',
  },
  azul: {
    label: 'Azul Oceano',
    steps: ['#E6F1FA', '#B8D7F2', '#7CB3E5', '#3B84C9', '#1D4E89'],
    border: '#3B84C9',
  },
  vinho: {
    label: 'Vinho / Fruticultura',
    steps: ['#F8E7EE', '#EABED0', '#D486A7', '#AE4A76', '#7A234B'],
    border: '#AE4A76',
  },
};

// Cores oficiais dos contornos dos recortes territoriais (SUDENE = verde, Semiárido = roxo, Caatinga = laranja)
const BOUNDARY_STYLES: Record<
  TerritorialBoundaryId,
  { color: string; label: string; width: number }
> = {
  sudene: { color: '#16A34A', label: 'Limite SUDENE', width: 2.2 },
  semiarido: { color: '#7C3AED', label: 'Limite Semiárido', width: 2.3 },
  caatinga: { color: '#EA580C', label: 'Limite Caatinga', width: 2.3 },
};

const EXTRA_SUDENE_LABELS: Array<{ uf: string; center: [number, number] }> = [
  { uf: 'MG', center: [-43.6, -16.8] },
  { uf: 'ES', center: [-40.4, -19.1] },
];

// Stable module-level empty defaults so re-renders (e.g., setHoverInfo) NEVER recreate [] and trigger map rebuilds!
const EMPTY_MUNIS: MunicipalityProductionRecord[] = [];
const EMPTY_STATES: StateProductionRecord[] = [];

interface LayerMuniLookupRecord {
  ibgeCode: string;
  name: string;
  uf: string;
  yearTitle: string;
  productionTons: number;
  yieldKgHa: number;
  productionValueBRL: number;
  plantedAreaHa: number;
  harvestedAreaHa: number;
  isNordeste: boolean;
  isSudene: boolean;
  isSemiarido: boolean;
  isCaatinga: boolean;
}

interface HoverInfo {
  x: number;
  y: number;
  kind: 'muni' | 'state';
  code: string;
  name: string;
  uf: string;
  yearText: string;
  production: number;
  yieldVal: number;
  valueBRL: number;
  plantedHa: number;
  harvestedHa: number;
  isNordeste?: boolean;
  isSudene?: boolean;
  isSemiarido?: boolean;
  isCaatinga?: boolean;
}

interface CropProductionMapProps {
  mode: DashboardMapMode;
  activeArea?: MapActiveArea;
  municipalities?: MunicipalityProductionRecord[];
  municipalitiesA?: MunicipalityProductionRecord[];
  municipalitiesB?: MunicipalityProductionRecord[];
  stateRecords?: StateProductionRecord[];
  selectedUf?: string;
  onSelectUf?: (uf: string) => void;
  selectedMuniCode?: string | null;
  onSelectMunicipality?: (ibgeCode: string) => void;
  zoomToMuniTick?: number;
  externalClassBreaks?: number[];
  selectedClassIndex?: number | null;
  onSelectClassIndex?: (idx: number | null) => void;
  yearLabel: string;
  yearALabel?: string;
  yearBLabel?: string;
  unitLabel?: string;
  yieldUnitLabel?: string;
  accentColor?: string;
  colorPalette?: MapColorPaletteId;
  classificationMethod?: ClassificationMethod;
  showNavControls?: boolean;
  defaultZoom?: number;
  defaultSwipeActive?: boolean;
  heightClass?: string;
}

function stripTrailingUf(name: string): string {
  return name.replace(/\s*(?:[-–]\s*[A-Z]{2}|\([A-Z]{2}\))\s*$/i, '').trim();
}

function getColorForValue(val: number, breaks: number[], steps: string[]): string {
  const idx = getClassIndexForValue(val, breaks, steps.length);
  if (idx < 0) return '#F8FAFC';
  return steps[Math.min(steps.length - 1, idx)];
}

function geoJsonGeometryToArcGISPolygon(geometry: GeoJSON.Geometry): Polygon | null {
  if (geometry.type === 'Polygon') {
    return new Polygon({
      rings: geometry.coordinates,
      spatialReference: { wkid: 4326 },
    });
  }
  if (geometry.type === 'MultiPolygon') {
    const rings: number[][][] = [];
    geometry.coordinates.forEach((poly) => {
      poly.forEach((ring) => rings.push(ring));
    });
    return new Polygon({
      rings,
      spatialReference: { wkid: 4326 },
    });
  }
  return null;
}

function computeFeatureCenter(geometry: GeoJSON.Geometry): [number, number] | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const x = coords[0];
      const y = coords[1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      return;
    }
    for (const item of coords) walk(item);
  };

  if ('coordinates' in geometry) {
    walk(geometry.coordinates);
  }
  if (!Number.isFinite(minX)) return null;
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

function buildClassBreaksRenderer(
  breaks: number[],
  steps: string[],
  borderColor: string
): ClassBreaksRenderer {
  const safeMax = Math.max(1, breaks[breaks.length - 1] ?? 1);
  const classBreakInfos = steps.map((color, idx) => {
    const rawMin = idx === 0 ? 0 : breaks[idx] ?? 0;
    const rawMax =
      idx === steps.length - 1 ? Math.max(safeMax, rawMin) + 1 : breaks[idx + 1] ?? safeMax;
    return {
      minValue: idx === 0 ? 0 : rawMin + 0.0001,
      maxValue: Math.max(rawMax, idx === 0 ? 0 : rawMin + 0.0001),
      symbol: new SimpleFillSymbol({
        color,
        outline: { color: borderColor, width: 0.45 },
      }),
    };
  });

  return new ClassBreaksRenderer({
    field: 'productionTons',
    defaultSymbol: new SimpleFillSymbol({
      color: steps[0],
      outline: { color: borderColor, width: 0.4 },
    }),
    classBreakInfos,
  });
}

function buildMunicipalGeoJsonLayer(
  muniGeoJson: GeoJSON.FeatureCollection,
  records: MunicipalityProductionRecord[],
  breaks: number[],
  yearTitle: string,
  steps: string[],
  borderColor: string,
  blobUrls: string[],
  centroidMap?: Map<string, [number, number]>,
  polygonMap?: Map<string, Polygon>,
  selectedClassIndex?: number | null
): { layer: GeoJSONLayer; byOid: Map<number, LayerMuniLookupRecord> } | null {
  const filteredRecords =
    selectedClassIndex !== null && selectedClassIndex !== undefined
      ? records.filter(
          (rec) => getClassIndexForValue(rec.productionTons, breaks, steps.length) === selectedClassIndex
        )
      : records;

  const byCode = new Map(filteredRecords.map((m) => [m.ibgeCode, m]));
  const matchingFeatures: GeoJSON.Feature[] = [];
  const byOid = new Map<number, LayerMuniLookupRecord>();

  muniGeoJson.features.forEach((f) => {
    const code = String(f.properties?.codarea ?? '').padStart(7, '0');
    const rec = byCode.get(code);
    if (!rec) return;

    if (centroidMap && !centroidMap.has(code)) {
      const ctr = computeFeatureCenter(f.geometry);
      if (ctr) centroidMap.set(code, ctr);
    }
    if (polygonMap && !polygonMap.has(code)) {
      const poly = geoJsonGeometryToArcGISPolygon(f.geometry);
      if (poly) polygonMap.set(code, poly);
    }

    const oid = matchingFeatures.length + 1;
    const cleanName = stripTrailingUf(rec.name);

    byOid.set(oid, {
      ibgeCode: code,
      name: cleanName,
      uf: rec.uf,
      yearTitle,
      productionTons: rec.productionTons,
      yieldKgHa: rec.yieldKgHa,
      productionValueBRL: rec.productionValueBRL,
      plantedAreaHa: rec.plantedAreaHa,
      harvestedAreaHa: rec.harvestedAreaHa,
      isNordeste: rec.areas.includes('nordeste'),
      isSudene: rec.areas.includes('sudene'),
      isSemiarido: rec.areas.includes('semiarido'),
      isCaatinga: rec.areas.includes('caatinga'),
    });

    matchingFeatures.push({
      ...f,
      id: oid,
      properties: {
        OBJECTID: oid,
        codarea: code,
        muniName: cleanName,
        uf: rec.uf,
        productionTons: rec.productionTons,
      },
    });
  });

  if (matchingFeatures.length === 0) return null;

  const fc: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: matchingFeatures,
  };
  const blob = new Blob([JSON.stringify(fc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  blobUrls.push(url);

  const layer = new GeoJSONLayer({
    url,
    objectIdField: 'OBJECTID',
    title: `Produção Municipal ${yearTitle}`,
    outFields: ['*'],
    popupEnabled: false,
    renderer: buildClassBreaksRenderer(breaks, steps, borderColor),
  });

  return { layer, byOid };
}

function buildBoundaryOutlineLayer(
  fc: GeoJSON.FeatureCollection,
  id: TerritorialBoundaryId,
  blobUrls: string[],
  overrideWidth?: number
): GeoJSONLayer {
  const style = BOUNDARY_STYLES[id];
  const blob = new Blob([JSON.stringify(fc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  blobUrls.push(url);

  return new GeoJSONLayer({
    url,
    title: style.label,
    popupEnabled: false,
    renderer: new SimpleRenderer({
      symbol: new SimpleFillSymbol({
        color: [0, 0, 0, 0],
        outline: {
          color: style.color,
          width: overrideWidth ?? style.width,
        },
      }),
    }),
  });
}

function getActiveBoundaryIds(mode: DashboardMapMode, activeArea: MapActiveArea): TerritorialBoundaryId[] {
  if (mode === 'state') return [];
  if (activeArea === 'sudene') return ['sudene'];
  // Nos recortes da Caatinga e do Semiárido, exibe também o contorno verde da SUDENE por baixo
  if (activeArea === 'semiarido') return ['sudene', 'semiarido'];
  if (activeArea === 'caatinga') return ['sudene', 'caatinga'];
  return [];
}

/**
 * Enquadramento exato e centralizado para cada recorte:
 * mostra o Brasil inteiro SOMENTE em "Por estado" e "Comparativo -> Nacional".
 */
function getTargetExtent(mode: DashboardMapMode, activeArea: MapActiveArea): Extent {
  if (mode === 'state' || (mode === 'compare' && activeArea === 'nacional')) {
    return new Extent({
      xmin: -74.0,
      ymin: -33.8,
      xmax: -34.5,
      ymax: 5.3,
      spatialReference: { wkid: 4326 },
    }).expand(1.04);
  }
  if (activeArea === 'sudene') {
    return new Extent({
      xmin: -48.8,
      ymin: -20.25,
      xmax: -34.65,
      ymax: -1.05,
      spatialReference: { wkid: 4326 },
    }).expand(1.06);
  }
  if (activeArea === 'semiarido') {
    return new Extent({
      xmin: -46.6,
      ymin: -20.25,
      xmax: -34.95,
      ymax: -2.65,
      spatialReference: { wkid: 4326 },
    }).expand(1.08);
  }
  if (activeArea === 'caatinga') {
    return new Extent({
      xmin: -45.1,
      ymin: -16.75,
      xmax: -35.05,
      ymax: -2.72,
      spatialReference: { wkid: 4326 },
    }).expand(1.1);
  }
  // Nordeste (9 estados)
  return new Extent({
    xmin: -48.8,
    ymin: -18.35,
    xmax: -34.7,
    ymax: -1.05,
    spatialReference: { wkid: 4326 },
  }).expand(1.06);
}

export const CropProductionMap: React.FC<CropProductionMapProps> = ({
  mode,
  activeArea = 'nordeste',
  municipalities = EMPTY_MUNIS,
  municipalitiesA = EMPTY_MUNIS,
  municipalitiesB = EMPTY_MUNIS,
  stateRecords = EMPTY_STATES,
  selectedUf = 'ALL',
  onSelectUf,
  selectedMuniCode = null,
  onSelectMunicipality,
  zoomToMuniTick = 0,
  externalClassBreaks,
  selectedClassIndex = null,
  onSelectClassIndex,
  yearLabel,
  yearALabel = '2022',
  yearBLabel = '2024',
  unitLabel = 'toneladas',
  yieldUnitLabel = 'kg/ha',
  accentColor = '#9A8C38',
  colorPalette = 'auto-cultura',
  classificationMethod = 'jenks',
  showNavControls = true,
  defaultSwipeActive = true,
  heightClass = 'h-[460px] md:flex-1 md:min-h-[480px] xl:min-h-[380px]',
}) => {
  const autoPalette = useMemo(() => generateCropPalette(accentColor), [accentColor]);
  const paletteSteps =
    colorPalette === 'auto-cultura'
      ? autoPalette.steps
      : (MAP_COLOR_PALETTES[colorPalette] ?? MAP_COLOR_PALETTES.terracota).steps;
  const paletteBorder =
    colorPalette === 'auto-cultura'
      ? autoPalette.border
      : (MAP_COLOR_PALETTES[colorPalette] ?? MAP_COLOR_PALETTES.terracota).border;

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<MapView | null>(null);
  const mapRef = useRef<ArcGISMap | null>(null);
  const navWidgetsRef = useRef<{ compass: Compass; scaleBar: ScaleBar } | null>(null);
  const dynamicLayersRef = useRef<__esri.Layer[]>([]);
  const interactiveLayersRef = useRef<GeoJSONLayer[]>([]);
  const muniLayerLookupRef = useRef<WeakMap<__esri.Layer, Map<number, LayerMuniLookupRecord>>>(
    new WeakMap()
  );
  const stateLayerLookupRef = useRef<WeakMap<__esri.Layer, Map<number, StateProductionRecord>>>(
    new WeakMap()
  );
  const labelsLayerRef = useRef<GraphicsLayer | null>(null);
  const highlightLayerRef = useRef<GraphicsLayer | null>(null);
  const swipeWidgetRef = useRef<Swipe | null>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const muniCentroidsRef = useRef<Map<string, [number, number]>>(new Map());
  const muniPolygonsRef = useRef<Map<string, Polygon>>(new Map());
  const statePolygonsRef = useRef<Map<string, Polygon>>(new Map());
  const homeExtentRef = useRef<Extent>(getTargetExtent(mode, activeArea));
  const lastCameraKeyRef = useRef<string>('');
  const hitInFlightRef = useRef(false);

  // Latest callbacks/data refs for MapView event handlers
  const onSelectUfRef = useRef(onSelectUf);
  onSelectUfRef.current = onSelectUf;
  const onSelectMuniRef = useRef(onSelectMunicipality);
  onSelectMuniRef.current = onSelectMunicipality;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const stateRecordsRef = useRef(stateRecords);
  stateRecordsRef.current = stateRecords;
  const yearLabelRef = useRef(yearLabel);
  yearLabelRef.current = yearLabel;

  const resolveMuniFromGraphic = (graphic: Graphic): LayerMuniLookupRecord | undefined => {
    const hitLayer = graphic.layer as __esri.Layer | null | undefined;
    const mapForLayer = hitLayer ? muniLayerLookupRef.current.get(hitLayer) : undefined;
    if (mapForLayer) {
      const attrOid = Number(graphic.attributes?.OBJECTID);
      if (Number.isFinite(attrOid) && mapForLayer.has(attrOid)) {
        return mapForLayer.get(attrOid);
      }
      const methodOid = Number(graphic.getObjectId());
      if (Number.isFinite(methodOid) && mapForLayer.has(methodOid)) {
        return mapForLayer.get(methodOid);
      }
      const codeAttr = graphic.attributes?.codarea ? String(graphic.attributes.codarea).padStart(7, '0') : '';
      if (codeAttr) {
        for (const rec of mapForLayer.values()) {
          if (rec.ibgeCode === codeAttr) return rec;
        }
      }
    }
    return undefined;
  };

  const resolveStateFromGraphic = (graphic: Graphic): StateProductionRecord | undefined => {
    const ufAttr = graphic.attributes?.uf ? String(graphic.attributes.uf) : '';
    if (ufAttr) {
      const byAttr = stateRecordsRef.current.find((r) => r.uf === ufAttr);
      if (byAttr) return byAttr;
    }
    const hitLayer = graphic.layer as __esri.Layer | null | undefined;
    const mapForLayer = hitLayer ? stateLayerLookupRef.current.get(hitLayer) : undefined;
    if (mapForLayer) {
      const attrOid = Number(graphic.attributes?.OBJECTID);
      if (Number.isFinite(attrOid) && mapForLayer.has(attrOid)) return mapForLayer.get(attrOid);
      const methodOid = Number(graphic.getObjectId());
      if (Number.isFinite(methodOid) && mapForLayer.has(methodOid)) return mapForLayer.get(methodOid);
    }
    return undefined;
  };

  const [swipeActive, setSwipeActive] = useState(defaultSwipeActive);
  useEffect(() => {
    setSwipeActive(defaultSwipeActive);
  }, [defaultSwipeActive]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSwipeTip, setShowSwipeTip] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  const activeBoundaryIds = useMemo(
    () => getActiveBoundaryIds(mode, activeArea),
    [mode, activeArea]
  );

  const classBreaks = useMemo(() => {
    if (externalClassBreaks && externalClassBreaks.length === 6) {
      return externalClassBreaks;
    }
    let vals: number[];
    if (mode === 'municipal') {
      vals = municipalities.map((m) => m.productionTons);
    } else if (mode === 'compare') {
      vals = [
        ...municipalitiesA.map((m) => m.productionTons),
        ...municipalitiesB.map((m) => m.productionTons),
      ];
    } else {
      vals = stateRecords.map((s) => s.productionTons);
    }
    return computeClassBreaks(vals, 5, classificationMethod);
  }, [
    externalClassBreaks,
    mode,
    municipalities,
    municipalitiesA,
    municipalitiesB,
    stateRecords,
    classificationMethod,
  ]);

  const maxValue = classBreaks[classBreaks.length - 1] || 1;

  // Count how many items fall in each legend class (for tooltip & active class pill)
  const classCounts = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    const sourceVals =
      mode === 'state'
        ? stateRecords.map((s) => s.productionTons)
        : mode === 'compare'
          ? municipalitiesB.map((m) => m.productionTons)
          : municipalities.map((m) => m.productionTons);

    for (const v of sourceVals) {
      const idx = getClassIndexForValue(v, classBreaks, 5);
      if (idx >= 0 && idx < 5) counts[idx]++;
    }
    return counts;
  }, [mode, municipalities, municipalitiesB, stateRecords, classBreaks]);

  // Search items (municipalities or states) for the top-right magnifying glass widget
  const searchCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    if (mode === 'municipal' || mode === 'compare') {
      const list = mode === 'compare' ? municipalitiesB : municipalities;
      return list
        .filter((m) => `${m.name} ${m.uf}`.toLowerCase().includes(q))
        .slice(0, 6)
        .map((m) => {
          const polyCenter = muniCentroidsRef.current.get(m.ibgeCode);
          return {
            id: m.ibgeCode,
            label: `${stripTrailingUf(m.name)} - ${m.uf}`,
            sub: `${formatNumber(m.productionTons)} ${unitLabel === 'mil frutos' ? 'mil fr.' : 't'}`,
            lng: polyCenter ? polyCenter[0] : m.lng,
            lat: polyCenter ? polyCenter[1] : m.lat,
            uf: m.uf,
          };
        });
    }
    return stateRecords
      .filter((s) => `${s.ufName} ${s.uf}`.toLowerCase().includes(q))
      .slice(0, 6)
      .map((s) => {
        const ne = NORTHEAST_STATES.find((n) => n.uf === s.uf);
        return {
          id: s.uf,
          label: `${s.ufName} (${s.uf})`,
          sub: `${formatNumber(s.productionTons)} ${unitLabel === 'mil frutos' ? 'mil fr.' : 't'}`,
          lng: ne?.center[0] ?? -47.9,
          lat: ne?.center[1] ?? -14.2,
          uf: s.uf,
        };
      });
  }, [searchQuery, mode, municipalities, municipalitiesB, stateRecords, unitLabel]);

  const handleResetHome = () => {
    const view = viewRef.current;
    if (!view || view.destroyed) return;
    view.goTo(homeExtentRef.current, { duration: 420 }).catch(() => {});
  };

  // Initialize MapView with Esri World Light Gray Canvas (zero watermark, zero API key)
  useEffect(() => {
    if (!containerRef.current) return;

    const baseLayer = new WebTileLayer({
      urlTemplate:
        'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{level}/{row}/{col}',
      copyright: 'Esri, TomTom, Garmin, FAO, NOAA, USGS • Malhas IBGE/SUDENE',
    });

    const refLayer = new WebTileLayer({
      urlTemplate:
        'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{level}/{row}/{col}',
      opacity: 0.9,
    });

    const labelsLayer = new GraphicsLayer({ title: 'Rótulos UF' });
    const highlightLayer = new GraphicsLayer({ title: 'Seleção Ativa' });
    labelsLayerRef.current = labelsLayer;
    highlightLayerRef.current = highlightLayer;

    const map = new ArcGISMap({
      layers: [baseLayer, refLayer, labelsLayer, highlightLayer],
    });
    mapRef.current = map;

    const initialExtent = getTargetExtent(mode, activeArea);
    homeExtentRef.current = initialExtent;

    const view = new MapView({
      container: containerRef.current,
      map,
      extent: initialExtent,
      constraints: {
        minZoom: 2,
        maxZoom: 12,
        snapToZoom: false,
        rotationEnabled: false,
      },
      ui: {
        components: ['zoom'],
      },
    });
    viewRef.current = view;

    const compassWidget = new Compass({ view });
    const scaleBar = new ScaleBar({ view, unit: 'metric' });
    navWidgetsRef.current = { compass: compassWidget, scaleBar };

    if (mode !== 'compare') {
      view.ui.add(compassWidget, 'top-left');
      view.ui.add(scaleBar, 'bottom-left');
    } else {
      view.ui.components = [];
    }

    // Interactive click -> selects municipality or state to filter KPIs & charts!
    const clickHandle = view.on('click', async (event) => {
      const targets = interactiveLayersRef.current;
      if (targets.length === 0) return;

      try {
        const hit = await view.hitTest(event, { include: targets });
        const match = hit.results.find(
          (r): r is __esri.GraphicHit => r.type === 'graphic' && Boolean(r.graphic)
        );

        if (modeRef.current === 'state') {
          if (onSelectUfRef.current) {
            const stateRec = match ? resolveStateFromGraphic(match.graphic) : undefined;
            const uf = stateRec?.uf ?? (match?.graphic.attributes?.uf ? String(match.graphic.attributes.uf) : '');
            onSelectUfRef.current(uf || 'ALL');
          }
          return;
        }

        if (onSelectMuniRef.current) {
          const muniRec = match ? resolveMuniFromGraphic(match.graphic) : undefined;
          const code =
            muniRec?.ibgeCode ??
            (match?.graphic.attributes?.codarea ? String(match.graphic.attributes.codarea) : '');
          onSelectMuniRef.current(code);
        }
      } catch {
        // ignore hitTest cancellation during fast layer transitions
      }
    });

    // Hover popout (pointer-move) with rich tabular details matching reference UI!
    const moveHandle = view.on('pointer-move', async (event) => {
      const px = Number.isFinite(event.x) ? event.x : 120;
      const py = Number.isFinite(event.y) ? event.y : 120;
      const targets = interactiveLayersRef.current;
      if (targets.length === 0) {
        setHoverInfo(null);
        return;
      }
      if (hitInFlightRef.current) return;
      hitInFlightRef.current = true;

      try {
        const hit = await view.hitTest(event, { include: targets });
        const match = hit.results.find(
          (r): r is __esri.GraphicHit => r.type === 'graphic' && Boolean(r.graphic)
        );

        if (!match) {
          if (containerRef.current) containerRef.current.style.cursor = 'default';
          setHoverInfo(null);
          return;
        }

        if (modeRef.current === 'state') {
          const rec = resolveStateFromGraphic(match.graphic);
          if (!rec) {
            if (containerRef.current) containerRef.current.style.cursor = 'default';
            setHoverInfo(null);
            return;
          }
          if (containerRef.current) containerRef.current.style.cursor = 'pointer';
          setHoverInfo({
            x: px,
            y: py,
            kind: 'state',
            code: rec.ibgeCode,
            name: rec.ufName,
            uf: rec.uf,
            yearText: yearLabelRef.current,
            production: rec.productionTons,
            yieldVal: rec.yieldKgHa,
            valueBRL: rec.productionValueBRL,
            plantedHa: rec.plantedAreaHa,
            harvestedHa: rec.harvestedAreaHa,
          });
        } else {
          const muniRec = resolveMuniFromGraphic(match.graphic);
          if (!muniRec) {
            if (containerRef.current) containerRef.current.style.cursor = 'default';
            setHoverInfo(null);
            return;
          }
          if (containerRef.current) containerRef.current.style.cursor = 'pointer';
          setHoverInfo({
            x: px,
            y: py,
            kind: 'muni',
            code: muniRec.ibgeCode,
            name: muniRec.name,
            uf: muniRec.uf,
            yearText: muniRec.yearTitle,
            production: muniRec.productionTons,
            yieldVal: muniRec.yieldKgHa,
            valueBRL: muniRec.productionValueBRL,
            plantedHa: muniRec.plantedAreaHa,
            harvestedHa: muniRec.harvestedAreaHa,
            isNordeste: muniRec.isNordeste,
            isSudene: muniRec.isSudene,
            isSemiarido: muniRec.isSemiarido,
            isCaatinga: muniRec.isCaatinga,
          });
        }
      } catch {
        setHoverInfo(null);
      } finally {
        hitInFlightRef.current = false;
      }
    });

    return () => {
      clickHandle.remove();
      moveHandle.remove();
      if (swipeWidgetRef.current) {
        view.ui.remove(swipeWidgetRef.current);
        swipeWidgetRef.current.destroy();
        swipeWidgetRef.current = null;
      }
      view.destroy();
      viewRef.current = null;
      mapRef.current = null;
      labelsLayerRef.current = null;
      highlightLayerRef.current = null;
      interactiveLayersRef.current = [];
      dynamicLayersRef.current = [];
      blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync layers (Local GeoJSON polygons + Brazil state borders + colored territorial boundaries + optional Swipe)
  useEffect(() => {
    let cancelled = false;
    const map = mapRef.current;
    const view = viewRef.current;
    const labelsLayer = labelsLayerRef.current;
    if (!map || !view || !labelsLayer) return;

    const rebuild = async () => {
      try {
        await view.when();
      } catch {
        return;
      }
      if (cancelled || view.destroyed) return;

      // Toggle map navigation chrome cleanly depending on mode & editor config
      if (navWidgetsRef.current) {
        const { compass, scaleBar } = navWidgetsRef.current;
        if (mode === 'compare' || !showNavControls) {
          view.ui.components = [];
          view.ui.remove(compass);
          view.ui.remove(scaleBar);
        } else {
          view.ui.components = ['zoom'];
          if (!view.ui.find(compass.id)) view.ui.add(compass, 'top-left');
          if (!view.ui.find(scaleBar.id)) view.ui.add(scaleBar, 'bottom-left');
        }
      }

      const [brStatesGeo, muniGeo, ...boundaryGeos] = await Promise.all([
        fetchBrazilStatesGeoJson(),
        mode === 'municipal' || mode === 'compare'
          ? fetchNortheastMunicipalitiesGeoJson()
          : Promise.resolve(null),
        ...activeBoundaryIds.map((bId) => fetchBoundaryGeoJson(bId)),
      ]);

      if (cancelled || view.destroyed) return;

      // Cache state polygons for smooth state zoom
      if (statePolygonsRef.current.size === 0) {
        brStatesGeo.features.forEach((f) => {
          const uf = String(f.properties?.uf ?? '');
          const poly = geoJsonGeometryToArcGISPolygon(f.geometry);
          if (uf && poly) statePolygonsRef.current.set(uf, poly);
        });
      }

      // Clean previous Swipe widget & old layers
      if (swipeWidgetRef.current) {
        view.ui.remove(swipeWidgetRef.current);
        swipeWidgetRef.current.destroy();
        swipeWidgetRef.current = null;
      }
      dynamicLayersRef.current.forEach((l) => map.remove(l));
      dynamicLayersRef.current = [];
      interactiveLayersRef.current = [];
      const prevBlobs = blobUrlsRef.current;
      blobUrlsRef.current = [];
      labelsLayer.removeAll();
      setHoverInfo(null);

      const added: __esri.Layer[] = [];
      const interactive: GeoJSONLayer[] = [];

      const targetExtent = getTargetExtent(mode, activeArea);
      homeExtentRef.current = targetExtent;

      if (mode === 'municipal') {
        if (muniGeo) {
          const built = buildMunicipalGeoJsonLayer(
            muniGeo,
            municipalities,
            classBreaks,
            yearLabel,
            paletteSteps,
            paletteBorder,
            blobUrlsRef.current,
            muniCentroidsRef.current,
            muniPolygonsRef.current,
            selectedClassIndex
          );
          if (built) {
            muniLayerLookupRef.current.set(built.layer, built.byOid);
            map.add(built.layer, 1);
            added.push(built.layer);
            interactive.push(built.layer);
          }
        } else {
          municipalities.forEach((m) => {
            labelsLayer.add(
              new Graphic({
                geometry: new Point({ longitude: m.lng, latitude: m.lat }),
                symbol: new SimpleMarkerSymbol({
                  style: 'circle',
                  size: Math.max(10, Math.min(28, 10 + (m.productionTons / maxValue) * 18)),
                  color: getColorForValue(m.productionTons, classBreaks, paletteSteps),
                  outline: { color: paletteBorder, width: 1 },
                }),
              })
            );
          });
        }

        // Crisp dark-slate Brazil state borders on top of municipal fill
        const brBlob = new Blob([JSON.stringify(brStatesGeo)], { type: 'application/json' });
        const brUrl = URL.createObjectURL(brBlob);
        blobUrlsRef.current.push(brUrl);

        const bordersLayer = new GeoJSONLayer({
          url: brUrl,
          title: 'Limites Estaduais',
          popupEnabled: false,
          renderer: new SimpleRenderer({
            symbol: new SimpleFillSymbol({
              color: [255, 255, 255, 0],
              outline: { color: '#334155', width: 1.0 },
            }),
          }),
        });
        map.add(bordersLayer, 1 + added.length);
        added.push(bordersLayer);

        // Colored territorial boundary outlines (SUDENE green, Semiárido purple, Caatinga orange)
        activeBoundaryIds.forEach((bId, idx) => {
          const geo = boundaryGeos[idx];
          if (!geo) return;
          const isSubordinateSudene = bId === 'sudene' && activeBoundaryIds.length > 1;
          const bLayer = buildBoundaryOutlineLayer(
            geo,
            bId,
            blobUrlsRef.current,
            isSubordinateSudene ? 1.9 : undefined
          );
          map.add(bLayer, 1 + added.length);
          added.push(bLayer);
        });

        // NE state UF labels (+ MG/ES when Sudene, Semiárido or Caatinga is active)
        const ufLabelsToShow = [
          ...NORTHEAST_STATES.map((s) => ({ uf: s.uf as string, center: s.center })),
          ...(activeArea !== 'nordeste' ? EXTRA_SUDENE_LABELS : []),
        ];
        ufLabelsToShow.forEach((st) => {
          labelsLayer.add(
            new Graphic({
              geometry: new Point({ longitude: st.center[0], latitude: st.center[1] }),
              symbol: new TextSymbol({
                text: st.uf,
                color: '#1E293B',
                haloColor: '#FFFFFF',
                haloSize: 1.6,
                font: { family: 'Inter', size: 10.5, weight: 'bold' },
              }),
            })
          );
        });
      } else if (mode === 'state') {
        const byUf = new Map(stateRecords.map((r) => [r.uf, r]));
        const stateByOid = new Map<number, StateProductionRecord>();
        const stateFc: GeoJSON.FeatureCollection = {
          type: 'FeatureCollection',
          features: brStatesGeo.features.map((f, idx) => {
            const oid = idx + 1;
            const uf = String(f.properties?.uf ?? '');
            const rec = byUf.get(uf);
            if (rec) stateByOid.set(oid, rec);
            return {
              ...f,
              id: oid,
              properties: {
                ...f.properties,
                OBJECTID: oid,
                uf,
              },
            };
          }),
        };
        const brBlob = new Blob([JSON.stringify(stateFc)], { type: 'application/json' });
        const brUrl = URL.createObjectURL(brBlob);
        blobUrlsRef.current.push(brUrl);

        const stateLayer = new GeoJSONLayer({
          url: brUrl,
          objectIdField: 'OBJECTID',
          title: 'Produção por Estado',
          outFields: ['*'],
          popupEnabled: false,
          renderer: new UniqueValueRenderer({
            field: 'uf',
            defaultSymbol: new SimpleFillSymbol({
              color: [255, 255, 255, 0.02],
              outline: { color: '#1E293B', width: 1.05 },
            }),
            uniqueValueInfos: stateFc.features.map((f) => {
              const uf = String(f.properties?.uf ?? '');
              const rec = byUf.get(uf);
              const isSelected = selectedUf === uf;
              const matchesClass =
                selectedClassIndex === null ||
                (rec &&
                  getClassIndexForValue(rec.productionTons, classBreaks, paletteSteps.length) ===
                    selectedClassIndex);
              return {
                value: uf,
                symbol: new SimpleFillSymbol({
                  color:
                    rec && matchesClass
                      ? getColorForValue(rec.productionTons, classBreaks, paletteSteps)
                      : [255, 255, 255, 0.02],
                  outline: {
                    color: isSelected ? '#0891B2' : '#1E293B',
                    width: isSelected ? 2.8 : 1.05,
                  },
                }),
              };
            }),
          }),
        });
        stateLayerLookupRef.current.set(stateLayer, stateByOid);
        map.add(stateLayer, 1);
        added.push(stateLayer);
        interactive.push(stateLayer);
      } else {
        // COMPARATIVO MODE with ArcGIS Swipe Widget
        let layerA: GeoJSONLayer | null = null;
        let layerB: GeoJSONLayer | null = null;

        if (muniGeo) {
          const builtA = buildMunicipalGeoJsonLayer(
            muniGeo,
            municipalitiesA,
            classBreaks,
            yearALabel,
            paletteSteps,
            paletteBorder,
            blobUrlsRef.current,
            muniCentroidsRef.current,
            muniPolygonsRef.current,
            selectedClassIndex
          );
          const builtB = buildMunicipalGeoJsonLayer(
            muniGeo,
            municipalitiesB,
            classBreaks,
            yearBLabel,
            paletteSteps,
            paletteBorder,
            blobUrlsRef.current,
            muniCentroidsRef.current,
            muniPolygonsRef.current,
            selectedClassIndex
          );
          if (builtA) {
            layerA = builtA.layer;
            muniLayerLookupRef.current.set(builtA.layer, builtA.byOid);
            map.add(builtA.layer, 1);
            added.push(builtA.layer);
            interactive.push(builtA.layer);
          }
          if (builtB) {
            layerB = builtB.layer;
            muniLayerLookupRef.current.set(builtB.layer, builtB.byOid);
            map.add(builtB.layer, 1 + added.length);
            added.push(builtB.layer);
            interactive.push(builtB.layer);
          }
        }

        const brBlob = new Blob([JSON.stringify(brStatesGeo)], { type: 'application/json' });
        const brUrl = URL.createObjectURL(brBlob);
        blobUrlsRef.current.push(brUrl);

        const bordersLayer = new GeoJSONLayer({
          url: brUrl,
          title: 'Limites Estaduais',
          popupEnabled: false,
          renderer: new SimpleRenderer({
            symbol: new SimpleFillSymbol({
              color: [255, 255, 255, 0],
              outline: { color: '#334155', width: 1.0 },
            }),
          }),
        });
        map.add(bordersLayer, 1 + added.length);
        added.push(bordersLayer);

        activeBoundaryIds.forEach((bId, idx) => {
          const geo = boundaryGeos[idx];
          if (!geo) return;
          const isSubordinateSudene = bId === 'sudene' && activeBoundaryIds.length > 1;
          const bLayer = buildBoundaryOutlineLayer(
            geo,
            bId,
            blobUrlsRef.current,
            isSubordinateSudene ? 1.9 : undefined
          );
          map.add(bLayer, 1 + added.length);
          added.push(bLayer);
        });

        if (swipeActive && layerA && layerB) {
          const swipe = new Swipe({
            view,
            leadingLayers: [layerA],
            trailingLayers: [layerB],
            direction: 'horizontal',
            position: 42,
          });
          view.ui.add(swipe);
          swipeWidgetRef.current = swipe;
        }
      }

      dynamicLayersRef.current = added;
      interactiveLayersRef.current = interactive;

      // Re-frame ONLY when switching mode or territorial area (preserves user zoom when clicking legend/municipality)
      const cameraKey = `${mode}:${activeArea}`;
      if (lastCameraKeyRef.current !== cameraKey) {
        lastCameraKeyRef.current = cameraKey;
        view.goTo(targetExtent, { duration: 420 }).catch(() => {});
      }

      if (prevBlobs.length > 0) {
        setTimeout(() => {
          prevBlobs.forEach((u) => URL.revokeObjectURL(u));
        }, 500);
      }
    };

    rebuild();

    return () => {
      cancelled = true;
    };
  }, [
    mode,
    activeArea,
    activeBoundaryIds,
    municipalities,
    municipalitiesA,
    municipalitiesB,
    stateRecords,
    selectedUf,
    selectedClassIndex,
    classBreaks,
    maxValue,
    yearLabel,
    yearALabel,
    yearBLabel,
    swipeActive,
    colorPalette,
    classificationMethod,
    accentColor,
    showNavControls,
  ]);

  // Draw bright cyan selection highlight for the active municipality (like reference Farias Brito-CE!)
  useEffect(() => {
    const hl = highlightLayerRef.current;
    if (!hl) return;
    hl.removeAll();

    if (mode !== 'state' && selectedMuniCode) {
      const poly = muniPolygonsRef.current.get(selectedMuniCode);
      if (poly) {
        hl.add(
          new Graphic({
            geometry: poly,
            symbol: new SimpleFillSymbol({
              color: [6, 182, 212, 0.24],
              outline: { color: '#06B6D4', width: 2.8 },
            }),
          })
        );
      }
    }
  }, [mode, selectedMuniCode, municipalities, municipalitiesB]);

  // Smooth zoom to municipality when selected from a Chart bar or Search widget
  useEffect(() => {
    if (!zoomToMuniTick || !selectedMuniCode || mode === 'state') return;
    const view = viewRef.current;
    if (!view || view.destroyed) return;
    const poly = muniPolygonsRef.current.get(selectedMuniCode);
    if (poly?.extent) {
      view.goTo(poly.extent.clone().expand(3.2), { duration: 480 }).catch(() => {});
    } else {
      const ctr = muniCentroidsRef.current.get(selectedMuniCode);
      if (ctr) {
        view.goTo({ center: ctr, zoom: 8 }, { duration: 480 }).catch(() => {});
      }
    }
  }, [zoomToMuniTick, selectedMuniCode, mode]);

  // Smooth zoom to selected UF in "Por estado" mode
  useEffect(() => {
    if (mode !== 'state') return;
    const view = viewRef.current;
    if (!view || view.destroyed) return;
    if (selectedUf && selectedUf !== 'ALL') {
      const poly = statePolygonsRef.current.get(selectedUf);
      if (poly?.extent) {
        view.goTo(poly.extent.clone().expand(1.45), { duration: 450 }).catch(() => {});
      }
    } else if (lastCameraKeyRef.current === 'state:nacional') {
      view.goTo(homeExtentRef.current, { duration: 450 }).catch(() => {});
    }
  }, [mode, selectedUf]);

  const handleSelectSearchResult = (item: { id: string; lng: number; lat: number; uf: string }) => {
    if (mode === 'state') {
      if (onSelectUf) onSelectUf(item.uf);
    } else {
      if (onSelectMunicipality) onSelectMunicipality(item.id);
      const view = viewRef.current;
      if (view && !view.destroyed) {
        const poly = muniPolygonsRef.current.get(item.id);
        if (poly?.extent) {
          view.goTo(poly.extent.clone().expand(3.2), { duration: 500 }).catch(() => {});
        } else {
          view.goTo({ center: [item.lng, item.lat], zoom: 8 }, { duration: 500 }).catch(() => {});
        }
      }
    }
    setSearchOpen(false);
    setSearchQuery('');
  };

  const hasZoomControls = mode !== 'compare' && showNavControls;

  // Clamp hover popout coordinates inside the map canvas so it never clips
  const popoutPos = useMemo(() => {
    if (!hoverInfo) return null;
    const boxW = wrapperRef.current?.clientWidth ?? 600;
    const boxH = wrapperRef.current?.clientHeight ?? 500;
    const cardW = 264;
    const cardH = hoverInfo.kind === 'muni' ? 280 : 210;
    const left = hoverInfo.x + 16 + cardW > boxW ? Math.max(10, hoverInfo.x - cardW - 14) : hoverInfo.x + 16;
    const top = hoverInfo.y + 14 + cardH > boxH ? Math.max(10, boxH - cardH - 12) : Math.max(10, hoverInfo.y - 16);
    return { left, top };
  }, [hoverInfo]);

  const activeClassRangeLabel = useMemo(() => {
    if (selectedClassIndex === null || selectedClassIndex < 0 || selectedClassIndex > 4) return null;
    const low = classBreaks[selectedClassIndex] ?? 0;
    const high = classBreaks[selectedClassIndex + 1] ?? maxValue;
    return `${formatNumber(low)} a ${formatNumber(high)} ${unitLabel}`;
  }, [selectedClassIndex, classBreaks, maxValue, unitLabel]);

  return (
    <div className="flex flex-col w-full h-full min-h-0 flex-1">
      <div
        ref={wrapperRef}
        onMouseLeave={() => {
          setHoverInfo(null);
          if (containerRef.current) containerRef.current.style.cursor = 'default';
        }}
        className={`relative w-full ${heightClass} rounded-lg overflow-hidden border border-slate-200 bg-[#E5E8EC]`}
      >
        {/* Absolute inset-0 guarantees non-zero height inside flex-1 containers on all browsers */}
        <div ref={containerRef} className="absolute inset-0 w-full h-full" />

        {/* Home Button ("Casinha") — ALWAYS visible on every tab/recorte to reset to initial position */}
        <button
          type="button"
          onClick={handleResetHome}
          title="Voltar à posição inicial do mapa"
          aria-label="Voltar à posição inicial do mapa"
          style={{ top: hasZoomControls ? '128px' : '14px', left: '15px' }}
          className="absolute z-20 w-8 h-8 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300/80 rounded-[6px] shadow-[0_1px_4px_rgba(0,0,0,0.16)] flex items-center justify-center transition-colors"
        >
          <HomeIcon className="w-4 h-4" />
        </button>

        {/* Rich Tabular Hover Popout (follows cursor when hovering over any municipality or state) */}
        {hoverInfo && popoutPos && (
          <div
            data-testid="map-hover-popout"
            style={{ left: `${popoutPos.left}px`, top: `${popoutPos.top}px` }}
            className="absolute z-40 w-[264px] bg-white/95 backdrop-blur-sm rounded-lg shadow-xl border border-slate-300/90 overflow-hidden pointer-events-none text-xs"
          >
            <div
              className="px-3 py-2 text-white flex items-center justify-between gap-2"
              style={{ backgroundColor: accentColor }}
            >
              <span className="font-bold truncate">
                {hoverInfo.name} - {hoverInfo.uf}
              </span>
              <span className="text-[10px] font-mono bg-black/20 px-1.5 py-0.5 rounded shrink-0">
                {hoverInfo.yearText}
              </span>
            </div>

            <table className="w-full text-[11px] border-collapse">
              <tbody>
                <tr className="border-b border-slate-100">
                  <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70 w-[48%]">
                    Geocódigo
                  </td>
                  <td className="px-2.5 py-1 text-slate-800 font-mono font-semibold">
                    {hoverInfo.code}
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                    Produção
                  </td>
                  <td className="px-2.5 py-1 text-slate-900 font-bold">
                    {formatNumber(hoverInfo.production)} {unitLabel}
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                    Rendimento
                  </td>
                  <td className="px-2.5 py-1 text-slate-800 font-semibold">
                    {formatNumber(hoverInfo.yieldVal)} {yieldUnitLabel}
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                    Valor da Produção
                  </td>
                  <td className="px-2.5 py-1 text-slate-800 font-semibold">
                    {formatCompactBRL(hoverInfo.valueBRL)}
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                    Área Plantada
                  </td>
                  <td className="px-2.5 py-1 text-slate-800">
                    {formatNumber(hoverInfo.plantedHa)} ha
                  </td>
                </tr>
                <tr className="border-b border-slate-100">
                  <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                    Área Colhida
                  </td>
                  <td className="px-2.5 py-1 text-slate-800">
                    {formatNumber(hoverInfo.harvestedHa)} ha
                  </td>
                </tr>
                {hoverInfo.kind === 'muni' && (
                  <>
                    <tr className="border-b border-slate-100">
                      <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                        Área SUDENE
                      </td>
                      <td className="px-2.5 py-1 text-slate-800 font-medium">
                        {hoverInfo.isSudene ? 'Sim' : 'Não'}
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="px-2.5 py-1 text-slate-500 font-medium bg-slate-50/70">
                        Semiárido / Caatinga
                      </td>
                      <td className="px-2.5 py-1 text-slate-800 font-medium">
                        {hoverInfo.isSemiarido ? 'Sim' : 'Não'} / {hoverInfo.isCaatinga ? 'Sim' : 'Não'}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>

            <div className="px-2.5 py-1.5 bg-slate-50 text-[10px] text-slate-500 text-center font-medium">
              Clique para filtrar KPIs e gráficos
            </div>
          </div>
        )}

        {/* Active Territorial Boundary Legend Pill (Sudene green, Semiárido purple, Caatinga orange) */}
        {activeBoundaryIds.length > 0 && (
          <div className="absolute bottom-7 right-2.5 z-20 bg-white/92 backdrop-blur-sm border border-slate-200/90 rounded-md px-2.5 py-1.5 shadow-sm flex flex-col gap-1 pointer-events-none">
            {[...activeBoundaryIds].reverse().map((bId) => {
              const st = BOUNDARY_STYLES[bId];
              return (
                <div
                  key={bId}
                  className="flex items-center gap-2 text-[10.5px] lg:text-xs font-semibold text-slate-700"
                >
                  <span
                    className="inline-block w-4 lg:w-5 h-[3px] rounded-full shrink-0"
                    style={{ backgroundColor: st.color }}
                  />
                  <span>{st.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Top-right Search Widget (Visão Geral & Por estado) */}
        {mode !== 'compare' && showNavControls && (
          <div className="absolute top-3 right-3 z-20 flex flex-col items-end">
            {!searchOpen ? (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                title="Pesquisar município ou estado"
                className="w-8 h-8 rounded bg-white hover:bg-slate-50 border border-slate-300/90 shadow flex items-center justify-center text-slate-700"
              >
                <Search className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-60 bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden">
                <div className="flex items-center px-2.5 py-1.5 border-b border-slate-100">
                  <Search className="w-3.5 h-3.5 text-slate-400 mr-1.5 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={mode === 'state' ? 'Buscar estado...' : 'Buscar município...'}
                    className="flex-1 text-xs text-slate-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {searchQuery && (
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                    {searchCandidates.length === 0 ? (
                      <p className="text-[11px] text-slate-400 p-2.5 text-center">Nenhum resultado</p>
                    ) : (
                      searchCandidates.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSearchResult(item)}
                          className="w-full text-left px-2.5 py-1.5 hover:bg-slate-50 flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-slate-700 truncate">{item.label}</span>
                          <span className="text-[11px] text-slate-500 ml-2 shrink-0">{item.sub}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Interactive Legend Bar (Larger on Desktop + Clickable Class Filter) */}
      <div className="mt-3 pt-1 shrink-0 flex flex-wrap items-center justify-between gap-4 px-2">
        {mode === 'compare' && (
          <div className="flex items-center gap-4 relative">
            <button
              type="button"
              onClick={() => setShowSwipeTip((v) => !v)}
              title="Como usar o modo Oscilar"
              className="w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-50 shadow-sm flex items-center justify-center text-slate-500"
            >
              <Info className="w-4 h-4" />
            </button>

            {showSwipeTip && (
              <div className="absolute bottom-10 left-0 z-30 w-64 bg-slate-900 text-white text-[11px] rounded-lg p-2.5 shadow-lg leading-relaxed">
                Arraste a barra central (|||) para comparar a produção de <strong>{yearALabel}</strong> (esquerda) com <strong>{yearBLabel}</strong> (direita).
              </div>
            )}

            <div className="inline-flex items-center gap-3 text-sm font-medium text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-slate-500" />
                <span>Oscilar</span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={swipeActive}
                onClick={() => setSwipeActive((v) => !v)}
                className="relative inline-flex h-5 w-10 items-center rounded-full transition-colors ml-3"
                style={{ backgroundColor: swipeActive ? accentColor : '#CBD5E1' }}
              >
                <span
                  className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                  style={{ transform: swipeActive ? 'translateX(21px)' : 'translateX(3px)' }}
                />
              </button>
            </div>
          </div>
        )}

        <div
          className={`flex flex-col items-center flex-1 max-w-md lg:max-w-xl xl:max-w-2xl ${
            mode !== 'compare' ? 'mx-auto' : 'ml-auto mr-2'
          }`}
        >
          {/* Active class filter pill */}
          {selectedClassIndex !== null && activeClassRangeLabel && onSelectClassIndex && (
            <div className="mb-1.5 inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-slate-800 text-white text-[11px] font-medium shadow-sm">
              <span>
                Intervalo: <strong>{activeClassRangeLabel}</strong> ({classCounts[selectedClassIndex]}{' '}
                {mode === 'state' ? 'UF' : 'mun.'})
              </span>
              <button
                type="button"
                onClick={() => onSelectClassIndex(null)}
                className="inline-flex items-center gap-0.5 text-amber-300 hover:text-white font-bold"
                title="Limpar filtro da legenda"
              >
                <X className="w-3 h-3" />
                Limpar
              </button>
            </div>
          )}

          <div className="flex justify-between w-full text-[10px] lg:text-xs xl:text-[13px] font-bold text-slate-700 mb-1">
            <span>{formatNumber(classBreaks[0] ?? 1)}</span>
            <span>{formatNumber(classBreaks[5] ?? maxValue)}</span>
          </div>

          <div className="flex items-center gap-0.5 w-full">
            {paletteSteps.map((color, idx) => {
              const low = classBreaks[idx] ?? 0;
              const high = classBreaks[idx + 1] ?? maxValue;
              const isSelected = selectedClassIndex === idx;
              const isDimmed = selectedClassIndex !== null && !isSelected;

              return (
                <button
                  key={`${color}-${idx}`}
                  type="button"
                  onClick={() =>
                    onSelectClassIndex?.(selectedClassIndex === idx ? null : idx)
                  }
                  title={`Faixa ${idx + 1}: ${formatNumber(low)} a ${formatNumber(high)} ${unitLabel} (${classCounts[idx]} ${mode === 'state' ? 'estados' : 'municípios'}) — Clique para filtrar`}
                  className={`h-2.5 lg:h-3.5 xl:h-4 flex-1 first:rounded-l last:rounded-r transition-all ${
                    onSelectClassIndex ? 'cursor-pointer hover:brightness-95' : 'cursor-default'
                  } ${
                    isSelected
                      ? 'ring-2 ring-slate-900 ring-offset-1 scale-y-125 z-10'
                      : isDimmed
                        ? 'opacity-30'
                        : ''
                  }`}
                  style={{ backgroundColor: color }}
                />
              );
            })}
          </div>

          <div className="flex justify-around w-full text-[10px] lg:text-xs xl:text-[13px] text-slate-600 mt-1 font-medium">
            <span>{formatNumber(classBreaks[1] ?? 0)}</span>
            <span>{formatNumber(classBreaks[2] ?? 0)}</span>
            <span>{formatNumber(classBreaks[3] ?? 0)}</span>
            <span>{formatNumber(classBreaks[4] ?? 0)}</span>
          </div>

          <span className="text-[10px] lg:text-xs text-slate-600 font-semibold mt-0.5">
            (Unidade: {unitLabel}
            {onSelectClassIndex ? ' • clique em uma faixa para filtrar' : ''})
          </span>
        </div>
      </div>
    </div>
  );
};
