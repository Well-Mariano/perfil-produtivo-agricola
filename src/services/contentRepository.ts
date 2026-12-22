import { DEFAULT_DASHBOARD_LAYOUT, DEFAULT_HOME_LAYOUT } from '../data/defaultLayouts';
import { DEFAULT_CROPS } from '../data/defaultPamData';
import type { DbCropOption, PersistenceMode, SiteContent } from '../types/pam';

const LOCAL_STORAGE_KEY = 'sudene_perfil_produtivo_content_v1';
const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export function getDefaultSiteContent(): SiteContent {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    defaultYear: 2024,
    availableYears: [2022, 2023, 2024],
    homeLayout: DEFAULT_HOME_LAYOUT,
    dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
    crops: DEFAULT_CROPS,
  };
}

export function getPersistenceMode(): PersistenceMode {
  return API_BASE_URL ? 'api' : 'static';
}

function normalizeLoadedContent(raw: Partial<SiteContent>): SiteContent {
  const defaults = getDefaultSiteContent();
  return {
    version: raw.version ?? defaults.version,
    updatedAt: raw.updatedAt ?? defaults.updatedAt,
    defaultYear: raw.defaultYear ?? defaults.defaultYear,
    availableYears:
      Array.isArray(raw.availableYears) && raw.availableYears.length > 0
        ? raw.availableYears
        : defaults.availableYears,
    homeLayout: raw.homeLayout ?? defaults.homeLayout,
    dashboardLayout: raw.dashboardLayout ?? defaults.dashboardLayout,
    crops: Array.isArray(raw.crops) && raw.crops.length > 0 ? raw.crops : defaults.crops,
  };
}

export async function loadSiteContent(): Promise<{ content: SiteContent; source: 'api' | 'local' | 'static-file' | 'default' }> {
  // 1. Try API mode if configured
  if (API_BASE_URL) {
    try {
      const res = await fetch(`${API_BASE_URL}/api/content`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as Partial<SiteContent>;
        if (data && (Array.isArray(data.crops) || data.homeLayout)) {
          return { content: normalizeLoadedContent(data), source: 'api' };
        }
      }
    } catch {
      // fallback below
    }
  }

  // 2. Check localStorage edits (allows immediate visual editing even in static mode)
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SiteContent>;
      if (parsed && Array.isArray(parsed.crops) && parsed.homeLayout) {
        return { content: normalizeLoadedContent(parsed), source: 'local' };
      }
    }
  } catch {
    // ignore storage errors
  }

  // 3. Try static published file /data/conteudo.json (for static hosting on Data Nordeste)
  try {
    const res = await fetch('./data/conteudo.json', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as Partial<SiteContent>;
      if (data && (Array.isArray(data.crops) || data.homeLayout)) {
        return { content: normalizeLoadedContent(data), source: 'static-file' };
      }
    }
  } catch {
    // fallback to embedded defaults
  }

  return { content: getDefaultSiteContent(), source: 'default' };
}

export async function fetchAvailableDbCrops(): Promise<{
  connected: boolean;
  storage: 'postgresql' | 'file' | 'local';
  items: DbCropOption[];
}> {
  if (!API_BASE_URL) {
    return { connected: false, storage: 'local', items: [] };
  }
  try {
    const res = await fetch(`${API_BASE_URL}/api/db-crops`, { cache: 'no-store' });
    if (!res.ok) {
      return { connected: false, storage: 'local', items: [] };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      storage?: 'postgresql' | 'file';
      items?: DbCropOption[];
    };
    return {
      connected: Boolean(data?.ok),
      storage: data?.storage === 'postgresql' ? 'postgresql' : 'file',
      items: Array.isArray(data?.items) ? data.items : [],
    };
  } catch {
    return { connected: false, storage: 'local', items: [] };
  }
}

export async function saveSiteContent(
  content: SiteContent
): Promise<{ savedTo: 'api' | 'local'; message: string; content?: SiteContent }> {
  const payload: SiteContent = {
    ...content,
    updatedAt: new Date().toISOString(),
  };

  // Always mirror locally for instant UX
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }

  if (API_BASE_URL) {
    const res = await fetch(`${API_BASE_URL}/api/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Falha ao salvar no servidor (${res.status})`);
    }
    const json = (await res.json().catch(() => null)) as {
      storage?: string;
      content?: Partial<SiteContent>;
    } | null;

    let refreshed: SiteContent | undefined;
    if (json?.content && Array.isArray(json.content.crops)) {
      refreshed = normalizeLoadedContent(json.content);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(refreshed));
      } catch {
        // ignore quota errors
      }
    }

    return {
      savedTo: 'api',
      message:
        json?.storage === 'postgresql'
          ? 'Alterações salvas no PostgreSQL e dados da cultura sincronizados!'
          : 'Alterações publicadas no servidor com sucesso!',
      content: refreshed,
    };
  }

  return {
    savedTo: 'local',
    message: 'Salvo localmente! Para publicar em hospedagem estática, clique em "Exportar JSON" e substitua public/data/conteudo.json.',
  };
}

export function clearLocalDraft(): void {
  localStorage.removeItem(LOCAL_STORAGE_KEY);
}

export function exportContentAsJsonFile(content: SiteContent): void {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'conteudo.json';
  a.click();
  URL.revokeObjectURL(url);
}
