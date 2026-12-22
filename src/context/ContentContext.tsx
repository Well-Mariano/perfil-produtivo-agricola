import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearLocalDraft,
  exportContentAsJsonFile,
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
  source: 'api' | 'local' | 'static-file' | 'default';
  persistenceMode: PersistenceMode;
  statusMessage: string | null;
  updateHomeLayout: (layout: PuckData) => Promise<void>;
  updateDashboardLayout: (layout: PuckData) => Promise<void>;
  updateCrops: (crops: CropItem[]) => Promise<void>;
  importFullContent: (newContent: SiteContent) => Promise<void>;
  exportJson: () => void;
  resetToDefaults: () => void;
  clearStatus: () => void;
}

const ContentContext = createContext<ContentContextValue | null>(null);

export const ContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [content, setContent] = useState<SiteContent>(getDefaultSiteContent);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'api' | 'local' | 'static-file' | 'default'>('default');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const persistenceMode = getPersistenceMode();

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
        source,
        persistenceMode,
        statusMessage,
        updateHomeLayout,
        updateDashboardLayout,
        updateCrops,
        importFullContent,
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
  if (!ctx) {
    throw new Error('useSiteContent must be used inside ContentProvider');
  }
  return ctx;
}
