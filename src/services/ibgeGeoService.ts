import { FALLBACK_NE_GEOJSON, IBGE_UF_MAP, NORTHEAST_UF_SET } from '../data/fallbackStatesGeoJson';
import type { NortheastUf } from '../types/pam';

const memoryCache = new Map<string, GeoJSON.FeatureCollection>();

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

export async function fetchBrazilStatesGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const key = 'br-uf';
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  try {
    const res = await fetch(IBGE_BR_UF_URL);
    if (!res.ok) throw new Error(`IBGE HTTP ${res.status}`);
    const raw = (await res.json()) as GeoJSON.FeatureCollection;
    const enriched = enrichStateFeatures(raw);
    memoryCache.set(key, enriched);
    return enriched;
  } catch {
    memoryCache.set(key, FALLBACK_NE_GEOJSON);
    return FALLBACK_NE_GEOJSON;
  }
}

export async function fetchNortheastStatesGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const key = 'ne-uf';
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  try {
    const res = await fetch(IBGE_NE_UF_URL);
    if (!res.ok) throw new Error(`IBGE HTTP ${res.status}`);
    const raw = (await res.json()) as GeoJSON.FeatureCollection;
    const enriched = enrichStateFeatures(raw);
    memoryCache.set(key, enriched);
    return enriched;
  } catch {
    const br = memoryCache.get('br-uf');
    if (br) {
      const filtered: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: br.features.filter((f) =>
          NORTHEAST_UF_SET.has(String(f.properties?.uf) as NortheastUf)
        ),
      };
      if (filtered.features.length > 0) {
        memoryCache.set(key, filtered);
        return filtered;
      }
    }
    memoryCache.set(key, FALLBACK_NE_GEOJSON);
    return FALLBACK_NE_GEOJSON;
  }
}

export async function fetchNortheastMunicipalitiesGeoJson(): Promise<GeoJSON.FeatureCollection | null> {
  const key = 'ne-muni';
  if (memoryCache.has(key)) return memoryCache.get(key)!;

  try {
    const res = await fetch(IBGE_NE_MUNI_URL);
    if (!res.ok) throw new Error(`IBGE HTTP ${res.status}`);
    const raw = (await res.json()) as GeoJSON.FeatureCollection;
    memoryCache.set(key, raw);
    return raw;
  } catch {
    return null;
  }
}
