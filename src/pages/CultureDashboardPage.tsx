import React, { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Render } from '@measured/puck';
import { useSiteContent } from '../context/ContentContext';
import { createDashboardPuckConfig } from '../editor/dashboardPuckConfig';

export const CultureDashboardPage: React.FC = () => {
  const { cropId } = useParams<{ cropId: string }>();
  const { content, loading } = useSiteContent();

  const crop = useMemo(
    () => content.crops.find((c) => c.id === cropId) ?? content.crops[0],
    [content.crops, cropId]
  );

  const config = useMemo(
    () => (crop ? createDashboardPuckConfig(crop, false) : null),
    [crop]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        Carregando painel da cultura...
      </div>
    );
  }

  if (!crop || !config) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-slate-600">Cultura não encontrada.</p>
        <Link to="/" className="text-sudene-green font-semibold hover:underline">
          Voltar para a Página Inicial
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/80">
      <Render config={config} data={content.dashboardLayout} />
    </div>
  );
};
