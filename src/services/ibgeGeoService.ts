import { FALLBACK_NE_GEOJSON, IBGE_UF_MAP, NORTHEAST_UF_SET } from '../data/fallbackStatesGeoJson';
import type { NortheastUf } from '../types/pam';

const memoryCache = new Map<string, GeoJSON.FeatureCollection>();
let geoCacheVersion = 0;

/**
 * Limpa o cache em memória de malhas e contornos (usado após atualizar um shapefile no Gerenciador)
 * para que todos os mapas do portal carreguem imediatamente o arquivo novo sem precisar de F5.
 */
export function clearGeoCache(): void {
  memoryCache.clear();
  geoCacheVersion += 1;
}

export type TerritorialBoundaryId = 'sudene' | 'semiarido' | 'caatinga';

// Malhas locais super leves pré-geradas em public/geo/ (zero dependência da API do IBGE em produção)
const LOCAL_BR_UF_URL = './geo/brasil_ufs.geojson';
const LOCAL_NE_UF_URL = './geo/nordeste_ufs.geojson';
const LOCAL_SUDENE_MUNI_URL = './geo/municipios_sudene.geojson';

const LOCAL_BOUNDARY_URLS: Record<TerritorialBoundaryId, string> = {
  sudene: './geo/limite_sudene.geojson',
  semiarido: './geo/limite_semiarido.geojson',
  caatinga: './geo/limite_caatinga.geojson',
};

// Fallbacks remotos IBGE (usados apenas se algum arquivo local em public/geo/ não existir)
const IBGE_BR_UF_URL =
  'https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=UF';
const IBGE_NE_UF_URL =
  'https://servicodados.ibge.gov.br/api/v3/malhas/regioes/2?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=UF';
const IBGE_NE_MUNI_URL =
  'https://servicodados.ibge.gov.br/api/v3/malhas/regioes/2?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio';

function enrichStateFeatures(fc: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: fc.features.map((f) => {
      const codarea = String(f.properties?.codarea ?? f.properties?.CD_UF ?? '');
      const meta = IBGE_UF_MAP[codarea];
      return {
        ...f,
        properties: {
          ...f.properties,
          codarea,
          uf: meta?.uf ?? f.properties?.uf ?? codarea,
          name: meta?.name ?? f.properties?.name ?? codarea,
        },
      };
    }),
  };
}

async function fetchJsonSafe(url: string): Promise<GeoJSON.FeatureCollection | null> {
  try {
    const isLocal = url.startsWith('./');
    const finalUrl =
      isLocal && geoCacheVersion > 0
        ? `${url}${url.includes('?') ? '&' : '?'}v=${geoCacheVersion}`
        : url;
    const res = await fetch(
      finalUrl,
      isLocal && geoCacheVersion > 0 ? { cache: 'no-store' } : undefined
    );
    if (!res.ok) return null;
    const json = (await res.json()) as GeoJSON.FeatureCollection;
    if (json && json.type === 'FeatureCollection' && Array.isArray(json.features)) {
      return json;
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchBrazilStatesGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const key = 'br-uf';
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  const local = await fetchJsonSafe(LOCAL_BR_UF_URL);
  if (local && local.features.length > 0) {
    const enriched = enrichStateFeatures(local);
    memoryCache.set(key, enriched);
    return enriched;
  }

  const remote = await fetchJsonSafe(IBGE_BR_UF_URL);
  if (remote && remote.features.length > 0) {
    const enriched = enrichStateFeatures(remote);
    memoryCache.set(key, enriched);
    return enriched;
  }

  memoryCache.set(key, FALLBACK_NE_GEOJSON);
  return FALLBACK_NE_GEOJSON;
}

export async function fetchNortheastStatesGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const key = 'ne-uf';
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  const local = await fetchJsonSafe(LOCAL_NE_UF_URL);
  if (local && local.features.length > 0) {
    const enriched = enrichStateFeatures(local);
    memoryCache.set(key, enriched);
    return enriched;
  }

  // Try deriving NE from local Brazil UFs before hitting remote API
  const br = await fetchBrazilStatesGeoJson();
  const filteredFromBr: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: br.features.filter((f) =>
      NORTHEAST_UF_SET.has(String(f.properties?.uf) as NortheastUf)
    ),
  };
  if (filteredFromBr.features.length >= 9) {
    memoryCache.set(key, filteredFromBr);
    return filteredFromBr;
  }

  const remote = await fetchJsonSafe(IBGE_NE_UF_URL);
  if (remote && remote.features.length > 0) {
    const enriched = enrichStateFeatures(remote);
    memoryCache.set(key, enriched);
    return enriched;
  }

  memoryCache.set(key, FALLBACK_NE_GEOJSON);
  return FALLBACK_NE_GEOJSON;
}

/**
 * Retorna todos os 2.074 municípios da Área de Atuação da SUDENE (Nordeste + MG + ES)
 * a partir da malha local leve `public/geo/municipios_sudene.geojson`.
 */
export async function fetchNortheastMunicipalitiesGeoJson(): Promise<GeoJSON.FeatureCollection | null> {
  const key = 'sudene-muni';
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  const local = await fetchJsonSafe(LOCAL_SUDENE_MUNI_URL);
  if (local && local.features.length > 0) {
    memoryCache.set(key, local);
    return local;
  }

  const remote = await fetchJsonSafe(IBGE_NE_MUNI_URL);
  if (remote && remote.features.length > 0) {
    memoryCache.set(key, remote);
    return remote;
  }

  return null;
}

/**
 * Retorna o contorno GeoJSON leve oficial (SUDENE, Semiárido ou Caatinga) em `public/geo/`.
 */
export async function fetchBoundaryGeoJson(
  recorte: TerritorialBoundaryId
): Promise<GeoJSON.FeatureCollection | null> {
  const key = `boundary-${recorte}`;
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  const local = await fetchJsonSafe(LOCAL_BOUNDARY_URLS[recorte]);
  if (local && local.features.length > 0) {
    memoryCache.set(key, local);
    return local;
  }

  return null;
}
