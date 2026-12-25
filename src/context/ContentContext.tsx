import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  clearLocalDraft,
  exportContentAsJsonFile,
  fetchStaticCropDetails,
  getDefaultSiteContent,
  getPersistenceMode,
  loadSiteContent,
  saveSiteContent,
} from '../services/contentRepository';
import type { CropItem, PersistenceMode, SiteContent } from '../types/pam';
import type { Data as PuckData } from '@measured/puck';

interface ContentContextValue {
  content: SiteContent;
  loading: boolean;
  loadingCropId: string | null;
  source: 'api' | 'local' | 'static-file' | 'default';
  persistenceMode: PersistenceMode;
  statusMessage: string | null;
  ensureCropDetailsLoaded: (cropId: string) => Promise<void>;
  updateHomeLayout: (layout: PuckData) => Promise<void>;
  updateDashboardLayout: (layout: PuckData) => Promise<void>;
  updateCrops: (crops: CropItem[]) => Promise<void>;
  importFullContent: (newContent: SiteContent) => Promise<void>;
  applyServerContent: (next: SiteContent, message?: string) => void;
  exportJson: () => void;
  resetToDefaults: () => void;
  clearStatus: () => void;
}

const ContentContext = createContext<ContentContextValue | null>(null);

export const ContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [content, setContent] = useState<SiteContent>(getDefaultSiteContent);
  const [loading, setLoading] = useState(true);
  const [loadingCropId, setLoadingCropId] = useState<string | null>(null);
  const [source, setSource] = useState<'api' | 'local' | 'static-file' | 'default'>('default');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const persistenceMode = getPersistenceMode();
  const inFlightCropsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    loadSiteContent().then((res) => {
      if (!active) return;
      setContent(res.content);
      setSource(res.source);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const ensureCropDetailsLoaded = useCallback(
    async (cropId: string) => {
      const target = content.crops.find((c) => c.id === cropId);
      if (!target || !target.detailsSplit) return;
      if (inFlightCropsRef.current.has(cropId)) return;

      inFlightCropsRef.current.add(cropId);
      setLoadingCropId(cropId);
      try {
        const details = await fetchStaticCropDetails(cropId);
        if (details) {
          setContent((prev) => ({
            ...prev,
            crops: prev.crops.map((c) =>
              c.id === cropId
                ? {
                    ...c,
                    detailsSplit: false,
                    areaStats: details.areaStats ?? c.areaStats,
                    stateStats: details.stateStats ?? c.stateStats,
                    municipalityStats: details.municipalityStats,
                  }
                : c
            ),
          }));
        } else {
          // Mark as loaded even if file didn't exist so we don't loop
          setContent((prev) => ({
            ...prev,
            crops: prev.crops.map((c) =>
              c.id === cropId ? { ...c, detailsSplit: false } : c
            ),
          }));
        }
      } finally {
        inFlightCropsRef.current.delete(cropId);
        setLoadingCropId((cur) => (cur === cropId ? null : cur));
      }
    },
    [content.crops]
  );

  const persist = useCallback(async (next: SiteContent) => {
    setContent(next);
    try {
      const res = await saveSiteContent(next);
      if (res.content) {
        setContent(res.content);
      }
      setSource(res.savedTo === 'api' ? 'api' : 'local');
      setStatusMessage(res.message);
    } catch (err) {
      setStatusMessage(`Erro ao salvar: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, []);

  const updateHomeLayout = useCallback(
    async (homeLayout: PuckData) => {
      await persist({ ...content, homeLayout });
    },
    [content, persist]
  );

  const updateDashboardLayout = useCallback(
    async (dashboardLayout: PuckData) => {
      await persist({ ...content, dashboardLayout });
    },
    [content, persist]
  );

  const updateCrops = useCallback(
    async (crops: CropItem[]) => {
      await persist({ ...content, crops });
    },
    [content, persist]
  );

  const importFullContent = useCallback(
    async (newContent: SiteContent) => {
      await persist(newContent);
    },
    [persist]
  );

  const applyServerContent = useCallback((next: SiteContent, message?: string) => {
    setContent(next);
    setSource('api');
    if (message) setStatusMessage(message);
  }, []);

  const exportJson = useCallback(() => {
    exportContentAsJsonFile(content);
  }, [content]);

  const resetToDefaults = useCallback(() => {
    clearLocalDraft();
    const defaults = getDefaultSiteContent();
    setContent(defaults);
    setSource('default');
    setStatusMessage('Conteúdo restaurado para o padrão inicial.');
  }, []);

  const clearStatus = useCallback(() => setStatusMessage(null), []);

  return (
    <ContentContext.Provider
      value={{
        content,
        loading,
        loadingCropId,
        source,
        persistenceMode,
        statusMessage,
        ensureCropDetailsLoaded,
        updateHomeLayout,
        updateDashboardLayout,
        updateCrops,
        importFullContent,
        applyServerContent,
        exportJson,
        resetToDefaults,
        clearStatus,
      }}
    >
      {children}
    </ContentContext.Provider>
  );
};

export function useSiteContent(): ContentContextValue {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useSiteContent must be used inside ContentProvider');
  return ctx;
}
