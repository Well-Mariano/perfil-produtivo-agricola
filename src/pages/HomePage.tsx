import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Render } from '@measured/puck';
import { Pencil, Database } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext';
import { createHomePuckConfig } from '../editor/homePuckConfig';
import { IS_READONLY_MODE } from '../config/appMode';

export const HomePage: React.FC = () => {
  const { content, loading } = useSiteContent();
  const config = useMemo(() => createHomePuckConfig(false), []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        Carregando Perfil Produtivo Agrícola...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col relative">
      {/* Discrete floating editor controls (hidden completely in public DATANE build) */}
      {!IS_READONLY_MODE && (
        <div className="fixed top-3 right-4 z-40 flex items-center gap-2 text-xs">
          <Link
            to="/editor/dados"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white backdrop-blur-md shadow-md transition-colors"
          >
            <Database className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Culturas / PAM</span>
          </Link>
          <Link
            to="/editor/home"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#247349]/90 hover:bg-[#1F4E37] text-white font-semibold backdrop-blur-md shadow-md transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
            Editar Página
          </Link>
        </div>
      )}

      {/* Puck-rendered Home Page */}
      <main className="flex-1">
        <Render config={config} data={content.homeLayout} />
      </main>
    </div>
  );
};
