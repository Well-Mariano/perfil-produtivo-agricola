import React, { useEffect, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Puck, type Data as PuckData } from '@measured/puck';
import { ArrowLeft, Download, Upload, RotateCcw, CheckCircle2, Database } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext';
import { createHomePuckConfig } from '../editor/homePuckConfig';
import { createDashboardPuckConfig } from '../editor/dashboardPuckConfig';
import {
  setEditorPreviewCropId,
  setEditorPreviewTab,
  useEditorPreviewState,
} from '../editor/editorPreviewStore';
import type { SiteContent } from '../types/pam';

export const VisualEditorPage: React.FC = () => {
  const { target } = useParams<{ target: 'home' | 'painel' }>();
  const isHome = target !== 'painel';
  const {
    content,
    persistenceMode,
    statusMessage,
    updateHomeLayout,
    updateDashboardLayout,
    importFullContent,
    exportJson,
    resetToDefaults,
    clearStatus,
  } = useSiteContent();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const preview = useEditorPreviewState();

  useEffect(() => {
    if (!preview.cropId && content.crops[0]?.id) {
      setEditorPreviewCropId(content.crops[0].id);
    }
  }, [preview.cropId, content.crops]);

  const previewCrop = useMemo(
    () => content.crops.find((c) => c.id === preview.cropId) ?? content.crops[0],
    [content.crops, preview.cropId]
  );
  const homeConfig = useMemo(() => createHomePuckConfig(true), []);
  const dashboardConfig = useMemo(
    () => createDashboardPuckConfig(content.crops[0], true),
    [content.crops]
  );

  const handlePublish = async (data: PuckData) => {
    if (isHome) {
      await updateHomeLayout(data);
    } else {
      await updateDashboardLayout(data);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SiteContent;
      if (!parsed || !Array.isArray(parsed.crops) || !parsed.homeLayout) {
        alert('Arquivo JSON inválido. Use um arquivo exportado por este editor.');
        return;
      }
      await importFullContent(parsed);
    } catch {
      alert('Não foi possível ler o arquivo JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Editor Top Utility Bar */}
      <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <Link
            to={isHome ? '/' : `/cultura/${previewCrop.id}`}
            className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao Site
          </Link>

          <div className="inline-flex rounded-md bg-slate-800 p-0.5">
            <Link
              to="/editor/home"
              className={`px-3 py-1 rounded font-semibold ${
                isHome ? 'bg-sudene-green text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Página Inicial
            </Link>
            <Link
              to="/editor/painel"
              className={`px-3 py-1 rounded font-semibold ${
                !isHome ? 'bg-sudene-olive text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Painel da Cultura
            </Link>
            <Link
              to="/editor/dados"
              className="inline-flex items-center gap-1 px-3 py-1 rounded font-semibold text-slate-300 hover:text-white"
            >
              <Database className="w-3.5 h-3.5" />
              Culturas & PAM
            </Link>
          </div>

          {!isHome && (
            <>
              <div className="inline-flex items-center gap-1 rounded-md bg-slate-800 p-0.5">
                <span className="text-slate-400 px-1.5">Aba:</span>
                {(
                  [
                    { id: 'visao-geral', label: 'Visão Geral' },
                    { id: 'por-estado', label: 'Por estado' },
                    { id: 'comparativo', label: 'Comparativo' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEditorPreviewTab(t.id)}
                    className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                      preview.tab === t.id
                        ? 'text-white shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    style={
                      preview.tab === t.id
                        ? { backgroundColor: previewCrop.accentColor || '#9A8C38' }
                        : undefined
                    }
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1.5 bg-slate-800 px-2.5 py-1 rounded">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: previewCrop.accentColor || '#9A8C38' }}
                />
                <span className="text-slate-400">Cultura:</span>
                <select
                  aria-label="Cultura de pré-visualização"
                  value={previewCrop.id}
                  onChange={(e) => setEditorPreviewCropId(e.target.value)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                >
                  {content.crops.map((c) => (
                    <option key={c.id} value={c.id} className="text-slate-900">
                      {c.rank}° {c.name} ({c.category === 'permanente' ? 'Perm.' : 'Temp.'})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-1 rounded bg-slate-800 text-slate-300">
            Modo: <strong className="text-emerald-400">{persistenceMode === 'api' ? 'Servidor (API)' : 'Estático (JSON)'}</strong>
          </span>

          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 font-semibold transition-colors"
            title="Baixar conteudo.json para publicar em hospedagem estática"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 font-semibold transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Restaurar o layout e os dados para o padrão original?')) {
                resetToDefaults();
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-red-600/80 text-slate-300 hover:text-white transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar
          </button>
        </div>
      </div>

      {/* Status Toast */}
      {statusMessage && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 flex items-center justify-between text-xs text-emerald-900">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {statusMessage}
          </span>
          <button type="button" onClick={clearStatus} className="font-bold hover:underline">
            Fechar
          </button>
        </div>
      )}

      {/* Puck Visual Page Builder */}
      <div className="flex-1">
        {isHome ? (
          <Puck
            key="puck-home"
            config={homeConfig}
            data={content.homeLayout}
            onPublish={handlePublish}
          />
        ) : (
          <Puck
            key="puck-dashboard"
            config={dashboardConfig}
            data={content.dashboardLayout}
            onPublish={handlePublish}
          />
        )}
      </div>
    </div>
  );
};
