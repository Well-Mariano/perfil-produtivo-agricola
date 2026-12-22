import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Image as ImageIcon, Layers, Sprout } from 'lucide-react';
import { useSiteContent } from '../../context/ContentContext';
import { NORTHEAST_STATES } from '../../data/fallbackStatesGeoJson';
import { NortheastLeadersMap, type StateLeaderInfo } from '../maps/NortheastLeadersMap';
import type { CropCategory, MapImageStyle, NortheastUf } from '../../types/pam';
import { formatCompactBRL, formatNumber } from '../../utils/formatters';

interface NortheastMapSectionProps {
  sectionTitle: string;
  dropdownLabel: string;
  defaultImageStyle: MapImageStyle;
  allStatesIntro: string;
  isEditorPreview?: boolean;
  mapPosition?: 'left' | 'right' | 'top';
  mapWidthPct?: number;
  mapMinHeight?: number;
  titleColor?: string;
  titleSize?: number;
  backgroundColor?: string;
  paddingY?: number;
}

export const NortheastMapSection: React.FC<NortheastMapSectionProps> = ({
  sectionTitle,
  dropdownLabel,
  defaultImageStyle,
  allStatesIntro,
  isEditorPreview = false,
  mapPosition = 'left',
  mapWidthPct = 58,
  mapMinHeight = 520,
  titleColor = '#247349',
  titleSize = 24,
  backgroundColor = '#FFFFFF',
  paddingY = 44,
}) => {
  const { content } = useSiteContent();
  const [selectedState, setSelectedState] = useState<NortheastUf | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CropCategory>('all');
  const [imageStyle, setImageStyle] = useState<MapImageStyle>(defaultImageStyle);

  const year = content.defaultYear;

  // Compute the top-producing crop (by production value) for each Northeast state
  const leadersByState = useMemo(() => {
    const map = {} as Record<NortheastUf, StateLeaderInfo | undefined>;
    const filteredCrops = content.crops.filter((c) =>
      categoryFilter === 'all' ? true : c.category === categoryFilter
    );

    NORTHEAST_STATES.forEach((st) => {
      let best: StateLeaderInfo | undefined;
      filteredCrops.forEach((crop) => {
        const rec = crop.stateStats.find((r) => r.uf === st.uf && r.year === year);
        if (!rec) return;
        if (!best || rec.productionValueBRL > best.productionValueBRL) {
          best = {
            uf: st.uf,
            ufName: st.ufName,
            crop,
            productionTons: rec.productionTons,
            productionValueBRL: rec.productionValueBRL,
            plantedAreaHa: rec.plantedAreaHa,
            harvestedAreaHa: rec.harvestedAreaHa,
            yieldKgHa: rec.yieldKgHa,
          };
        }
      });
      map[st.uf] = best;
    });

    return map;
  }, [content.crops, categoryFilter, year]);

  const activeLeader = selectedState !== 'ALL' ? leadersByState[selectedState] : undefined;

  // Consolidated NE summary when "Todos" is selected
  const neSummary = useMemo(() => {
    const leaders = Object.values(leadersByState).filter(Boolean) as StateLeaderInfo[];
    const totalValue = leaders.reduce((acc, l) => acc + l.productionValueBRL, 0);
    const totalTons = leaders.reduce((acc, l) => acc + l.productionTons, 0);
    const totalPlanted = leaders.reduce((acc, l) => acc + l.plantedAreaHa, 0);
    return { count: leaders.length, totalValue, totalTons, totalPlanted };
  }, [leadersByState]);

  const safeMapPct = Math.min(72, Math.max(38, mapWidthPct));
  const isStacked = mapPosition === 'top';
  const isRight = mapPosition === 'right';

  return (
    <section style={{ backgroundColor, paddingTop: paddingY, paddingBottom: paddingY }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <h2
          className="font-bold leading-tight"
          style={{ color: titleColor, fontSize: `${titleSize}px` }}
        >
          {sectionTitle}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category filter: Geral | Permanentes | Temporárias */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
            {(
              [
                { id: 'all', label: 'Geral' },
                { id: 'permanente', label: 'Permanentes' },
                { id: 'temporaria', label: 'Temporárias' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  categoryFilter === opt.id
                    ? 'bg-sudene-green text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Image display mode toggle: Foto no estado (default) vs Selo */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setImageStyle('fill')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                imageStyle === 'fill'
                  ? 'bg-white text-sudene-green shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Preenche cada estado com uma única foto recortada da cultura líder"
            >
              <Layers className="w-3.5 h-3.5" />
              Foto no estado
            </button>
            <button
              type="button"
              onClick={() => setImageStyle('badge')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                imageStyle === 'badge'
                  ? 'bg-white text-sudene-green shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Exibe selo circular com a imagem da cultura sobre cada estado"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Selo
            </button>
          </div>
        </div>
      </div>

      <div
        className={`flex flex-col gap-6 ${isStacked ? '' : 'lg:flex-row lg:items-stretch'}`}
      >
        {/* ArcGIS Interactive State Map */}
        <div
          className={`flex w-full ${!isStacked && isRight ? 'lg:order-2' : 'lg:order-1'}`}
          style={{
            flexBasis: isStacked ? '100%' : `${safeMapPct}%`,
            minHeight: `${mapMinHeight}px`,
          }}
        >
          <NortheastLeadersMap
            leadersByState={leadersByState}
            selectedState={selectedState}
            onSelectState={setSelectedState}
            imageStyle={imageStyle}
          />
        </div>

        {/* Dropdown + Dynamic Narrative Card */}
        <div
          className={`flex flex-col gap-4 w-full ${!isStacked && isRight ? 'lg:order-1' : 'lg:order-2'}`}
          style={{
            flexBasis: isStacked ? '100%' : `${100 - safeMapPct}%`,
          }}
        >
          <div>
            <label
              htmlFor="ne-state-select"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              {dropdownLabel}
            </label>
            <select
              id="ne-state-select"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value as NortheastUf | 'ALL')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 shadow-sm focus:border-sudene-green focus:outline-none focus:ring-2 focus:ring-sudene-green/20"
            >
              <option value="ALL">Todos</option>
              {NORTHEAST_STATES.map((st) => (
                <option key={st.uf} value={st.uf}>
                  {st.ufName} ({st.uf})
                </option>
              ))}
            </select>
          </div>

          {selectedState === 'ALL' ? (
            <div className="flex-1 flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sudene-green font-semibold text-sm">
                <Sprout className="w-4 h-4" />
                Panorama do Nordeste ({year})
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{allStatesIntro}</p>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="bg-white rounded-lg p-3 border border-slate-200/80">
                  <p className="text-[11px] text-slate-500 font-medium">Valor das Líderes</p>
                  <p className="text-base font-bold text-sudene-green mt-0.5">
                    {formatCompactBRL(neSummary.totalValue)}
                  </p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-slate-200/80">
                  <p className="text-[11px] text-slate-500 font-medium">Volume Somado</p>
                  <p className="text-base font-bold text-slate-800 mt-0.5">
                    {formatNumber(neSummary.totalTons)} t
                  </p>
                </div>
              </div>

              <div className="pt-1">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Líder por Estado
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {NORTHEAST_STATES.map((st) => {
                    const ldr = leadersByState[st.uf];
                    return (
                      <button
                        key={st.uf}
                        type="button"
                        onClick={() => setSelectedState(st.uf)}
                        className="inline-flex items-center gap-1.5 text-xs bg-white hover:bg-sudene-greenLight border border-slate-200 rounded-full px-2.5 py-1 text-slate-700 transition-colors"
                      >
                        <span className="font-bold text-sudene-green">{st.uf}:</span>
                        <span>{ldr?.crop.name ?? '—'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : activeLeader ? (
            <div className="flex-1 flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="relative h-32 w-full shrink-0">
                <img
                  src={activeLeader.crop.imageUrl}
                  alt={activeLeader.crop.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                  <div>
                    <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-sudene-green text-white mb-1">
                      Lavoura {activeLeader.crop.category === 'permanente' ? 'Permanente' : 'Temporária'}
                    </span>
                    <h3 className="text-lg font-bold text-white leading-tight">
                      {activeLeader.ufName} — {activeLeader.crop.name}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <p className="text-sm text-slate-700 leading-relaxed">
                  Em <strong>{year}</strong>, a maior produção em destaque no estado de{' '}
                  <strong>{activeLeader.ufName}</strong> foi <strong>{activeLeader.crop.name}</strong>{' '}
                  (cultura {activeLeader.crop.category === 'permanente' ? 'permanente' : 'temporária'}),
                  alcançando{' '}
                  <strong>
                    {formatNumber(activeLeader.productionTons)}{' '}
                    {activeLeader.crop.quantityUnit === 'mil_frutos' ? 'mil frutos' : 'toneladas'}
                  </strong>{' '}
                  e movimentando <strong>{formatCompactBRL(activeLeader.productionValueBRL)}</strong> em
                  valor da produção, com área plantada de{' '}
                  <strong>{formatNumber(activeLeader.plantedAreaHa)} ha</strong> e área colhida de{' '}
                  <strong>{formatNumber(activeLeader.harvestedAreaHa)} ha</strong>.
                </p>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                    <span className="text-slate-500 block">Valor da Produção</span>
                    <strong className="text-sm text-sudene-green">
                      {formatCompactBRL(activeLeader.productionValueBRL)}
                    </strong>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                    <span className="text-slate-500 block">Produção</span>
                    <strong className="text-sm text-slate-800">
                      {formatNumber(activeLeader.productionTons)}{' '}
                      {activeLeader.crop.quantityUnit === 'mil_frutos' ? 'mil frutos' : 't'}
                    </strong>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                    <span className="text-slate-500 block">Área Plantada</span>
                    <strong className="text-sm text-slate-800">
                      {formatNumber(activeLeader.plantedAreaHa)} ha
                    </strong>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                    <span className="text-slate-500 block">Área Colhida / Rend.</span>
                    <strong className="text-sm text-slate-800">
                      {formatNumber(activeLeader.harvestedAreaHa)} ha (
                      {formatNumber(activeLeader.yieldKgHa)}{' '}
                      {activeLeader.crop.yieldUnit ||
                        (activeLeader.crop.quantityUnit === 'mil_frutos' ? 'frutos/ha' : 'kg/ha')}
                      )
                    </strong>
                  </div>
                </div>

                {!isEditorPreview && (
                  <Link
                    to={`/cultura/${activeLeader.crop.id}`}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg bg-sudene-green hover:bg-sudene-greenDark text-white text-sm font-semibold transition-colors"
                  >
                    Explorar painel de {activeLeader.crop.name}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
              Não há registro para o recorte selecionado neste estado.
            </div>
          )}
        </div>
      </div>
      </div>
    </section>
  );
};
