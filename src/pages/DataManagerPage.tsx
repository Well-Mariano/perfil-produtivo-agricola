import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Download,
  Save,
  CheckCircle2,
  Plus,
  Pencil,
  Palette,
  ExternalLink,
  Trash2,
  Database,
  GitCompare,
  Settings2,
  Info,
  Map as MapIcon,
} from 'lucide-react';
import { useSiteContent } from '../context/ContentContext';
import { GeoRecortesManager } from '../components/editor/GeoRecortesManager';
import { ImageUploadControl } from '../editor/customFields';
import { generateCropPalette } from '../utils/colorPalette';
import { fetchAvailableDbCrops } from '../services/contentRepository';
import { findPamCatalogItem, PAM_OFFICIAL_CATALOG } from '../data/pamCatalog';
import {
  createEmptyAreaStats,
  moveCropRank,
  normalizeCategoryRanks,
  reorderCropsForEdit,
  slugifyCropId,
} from '../utils/cropRanking';
import type {
  CropCategory,
  CropDataMapping,
  CropItem,
  CropQuantityUnit,
  CropYieldUnit,
  DbCropOption,
} from '../types/pam';

const CROP_COLOR_PRESETS = [
  { name: 'Oliva (Agave)', hex: '#9A8C38' },
  { name: 'Terracota (Caju)', hex: '#C25934' },
  { name: 'Âmbar (Manga)', hex: '#D97706' },
  { name: 'Verde (Coco)', hex: '#2E6B4E' },
  { name: 'Ouro (Maracujá)', hex: '#CA8A04' },
  { name: 'Carmim (Guaraná)', hex: '#B91C1C' },
  { name: 'Laranja (Mamão)', hex: '#EA580C' },
  { name: 'Lima (Goiaba)', hex: '#65A30D' },
  { name: 'Roxo (Uva)', hex: '#6D28D9' },
  { name: 'Cacau', hex: '#7C2D12' },
  { name: 'Verde Cana', hex: '#15803D' },
  { name: 'Petróleo (Arroz)', hex: '#0D9488' },
];

const DEFAULT_COMPARATIVO_REASON =
  'Cultura incorporada recentemente à Pesquisa Agrícola Municipal (PAM/IBGE), não dispondo de série histórica anterior para análise comparativa entre anos.';

const DEFAULT_NEW_CROP_IMAGE =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80';

function createDefaultMapping(sourceCropId: string): CropDataMapping {
  return {
    tableName: 'pam_municipal',
    sourceCropValue: sourceCropId,
    ibgeCodeField: 'codigo_ibge',
    yearField: 'ano',
    productionField: 'quantidade_produzida',
    yieldField: 'rendimento_medio',
    valueField: 'valor_producao_mil_reais',
    plantedAreaField: 'area_plantada_ou_destinada_ha',
    harvestedAreaField: 'area_colhida_ha',
  };
}

function hydrateCropForEdit(crop: CropItem): CropItem {
  const cloned = structuredClone(crop);
  const resolvedSourceId = (
    cloned.sourceCropId ||
    cloned.dataMapping?.sourceCropValue ||
    cloned.id
  ).trim();
  cloned.sourceCropId = resolvedSourceId;
  cloned.quantityUnit = cloned.quantityUnit ?? 'toneladas';
  cloned.yieldUnit =
    cloned.yieldUnit ?? (cloned.quantityUnit === 'mil_frutos' ? 'frutos/ha' : 'kg/ha');
  cloned.enableComparativo = cloned.enableComparativo ?? true;
  cloned.comparativoDisabledReason = cloned.comparativoDisabledReason ?? '';
  cloned.dataMapping = {
    ...createDefaultMapping(resolvedSourceId),
    ...(cloned.dataMapping ?? {}),
    sourceCropValue: resolvedSourceId,
  };
  return cloned;
}

export const DataManagerPage: React.FC = () => {
  const { content, updateCrops, exportJson, statusMessage, clearStatus } = useSiteContent();
  const [activeTab, setActiveTab] = useState<'culturas' | 'mapas'>('culturas');
  const [selectedId, setSelectedId] = useState<string>(content.crops[0]?.id ?? '');
  const [filterCat, setFilterCat] = useState<'all' | CropCategory>('all');
  const [dbCrops, setDbCrops] = useState<DbCropOption[]>([]);
  const [dbConnected, setDbConnected] = useState(false);

  const selectedCrop = content.crops.find((c) => c.id === selectedId) ?? content.crops[0];
  const [draft, setDraft] = useState<CropItem | null>(
    selectedCrop ? hydrateCropForEdit(selectedCrop) : null
  );

  // Keep read-only statistical payloads fresh when PostgreSQL refreshes content after save
  useEffect(() => {
    if (!selectedCrop) return;
    setDraft((prev) => {
      if (!prev || prev.id !== selectedCrop.id) return prev;
      return {
        ...prev,
        areaStats: selectedCrop.areaStats,
        stateStats: selectedCrop.stateStats,
        municipalityStats: selectedCrop.municipalityStats,
      };
    });
  }, [content.updatedAt, selectedCrop]);

  // Fetch available cultura_id values from PostgreSQL API if connected
  useEffect(() => {
    let active = true;
    fetchAvailableDbCrops().then((res) => {
      if (!active) return;
      setDbConnected(res.connected && res.storage === 'postgresql');
      setDbCrops(res.items);
    });
    return () => {
      active = false;
    };
  }, []);

  const generatedPalette = useMemo(
    () => generateCropPalette(draft?.accentColor || '#9A8C38'),
    [draft?.accentColor]
  );

  const dbCropById = useMemo(() => {
    const m = new Map<string, DbCropOption>();
    for (const item of dbCrops) {
      m.set(item.id.toLowerCase(), item);
    }
    return m;
  }, [dbCrops]);

  const currentSourceId = (
    draft?.sourceCropId ||
    draft?.dataMapping?.sourceCropValue ||
    draft?.id ||
    ''
  ).trim();

  const matchedDbCrop = dbCropById.get(currentSourceId.toLowerCase());
  const matchedCatalogItem = findPamCatalogItem(currentSourceId);
  const matchedLocalCrop = useMemo(
    () =>
      content.crops.find(
        (c) =>
          (c.sourceCropId || c.id).toLowerCase() === currentSourceId.toLowerCase() &&
          (c.municipalityStats.length > 0 || c.stateStats.length > 0)
      ),
    [content.crops, currentSourceId]
  );

  const sameCategoryCount = useMemo(() => {
    if (!draft) return 1;
    const existsInCat = content.crops.some(
      (c) => c.id === draft.id && c.category === draft.category
    );
    const total = content.crops.filter((c) => c.category === draft.category).length;
    return Math.max(1, existsInCat ? total : total + 1);
  }, [content.crops, draft]);

  const handleSelect = (crop: CropItem) => {
    setSelectedId(crop.id);
    setDraft(hydrateCropForEdit(crop));
  };

  const handleSourceCropIdChange = (rawValue: string, fromPicker = false) => {
    if (!draft) return;
    const cleanVal = rawValue.trim();
    const nextDraft: CropItem = {
      ...draft,
      sourceCropId: cleanVal,
      dataMapping: {
        ...createDefaultMapping(cleanVal),
        ...(draft.dataMapping ?? {}),
        sourceCropValue: cleanVal,
      },
    };

    // Smart auto-fill when selecting a known IBGE PAM crop from the dropdown
    if (fromPicker && cleanVal) {
      const catItem = findPamCatalogItem(cleanVal);
      if (catItem) {
        const isFreshPlaceholder =
          draft.name.trim() === '' || draft.name.trim() === 'Nova Cultura';
        if (isFreshPlaceholder) {
          nextDraft.name = catItem.name;
          nextDraft.category = catItem.category;
          if (catItem.isNewIn2025) {
            nextDraft.enableComparativo = false;
            nextDraft.comparativoDisabledReason =
              draft.comparativoDisabledReason || DEFAULT_COMPARATIVO_REASON;
          }
        }
        // Always enforce official IBGE unit for Abacaxi / Coco-da-baía
        nextDraft.quantityUnit = catItem.quantityUnit;
        nextDraft.yieldUnit = catItem.yieldUnit;
      }

      // In static/local mode, if another loaded crop already carries stats for this id_cultura, mirror them
      if (nextDraft.municipalityStats.length === 0) {
        const existingSource = content.crops.find(
          (c) =>
            c.id !== draft.id &&
            (c.sourceCropId || c.id).toLowerCase() === cleanVal.toLowerCase() &&
            c.municipalityStats.length > 0
        );
        if (existingSource) {
          nextDraft.areaStats = structuredClone(existingSource.areaStats);
          nextDraft.stateStats = structuredClone(existingSource.stateStats);
          nextDraft.municipalityStats = structuredClone(existingSource.municipalityStats);
        }
      }
    }

    setDraft(nextDraft);
  };

  const handleSaveCrop = async () => {
    if (!draft) return;
    const resolvedSourceId = (
      draft.sourceCropId ||
      draft.dataMapping?.sourceCropValue ||
      slugifyCropId(draft.name) ||
      draft.id
    ).trim();

    const sanitized: CropItem = {
      ...draft,
      name: draft.name.trim() || 'Cultura sem nome',
      sourceCropId: resolvedSourceId,
      dataMapping: {
        ...createDefaultMapping(resolvedSourceId),
        ...(draft.dataMapping ?? {}),
        sourceCropValue: resolvedSourceId,
      },
    };

    // Reorder ranks cleanly inside the category so Home Page cards update automatically
    const reordered = reorderCropsForEdit(content.crops, sanitized);
    const savedCopy = reordered.find((c) => c.id === sanitized.id);
    if (savedCopy) {
      setDraft(hydrateCropForEdit(savedCopy));
    }
    await updateCrops(reordered);
  };

  const handleQuickMoveRank = async (crop: CropItem, direction: 'up' | 'down') => {
    const reordered = moveCropRank(content.crops, crop.id, direction);
    if (reordered === content.crops) return;

    await updateCrops(reordered);
    if (draft) {
      const updatedCurrent = reordered.find((c) => c.id === draft.id);
      if (updatedCurrent) {
        setDraft((prev) => (prev ? { ...prev, rank: updatedCurrent.rank } : prev));
      }
    }
  };

  const handleAddCrop = async () => {
    const defaultCategory: CropCategory =
      filterCat === 'permanente' ? 'permanente' : 'temporaria';
    const nextRank =
      content.crops.filter((c) => c.category === defaultCategory).length + 1;
    const id = `cultura-${Date.now()}`;

    const newCrop: CropItem = {
      id,
      rank: nextRank,
      name: 'Nova Cultura',
      category: defaultCategory,
      imageUrl: DEFAULT_NEW_CROP_IMAGE,
      hoverText: 'Descreva aqui o destaque da cultura no **Nordeste**.',
      scientificName: 'Nome científico',
      characteristics: 'Descreva aqui as características agronômicas e econômicas.',
      accentColor: '#2E6B4E',
      quantityUnit: 'toneladas',
      yieldUnit: 'kg/ha',
      enableComparativo: true,
      comparativoDisabledReason: '',
      sourceCropId: '',
      dataMapping: createDefaultMapping(''),
      areaStats: createEmptyAreaStats(content.availableYears),
      stateStats: [],
      municipalityStats: [],
    };

    const next = normalizeCategoryRanks([...content.crops, newCrop]);
    const inserted = next.find((c) => c.id === id) ?? newCrop;
    await updateCrops(next);
    setSelectedId(inserted.id);
    setDraft(hydrateCropForEdit(inserted));
  };

  const handleDeleteCrop = async (cropToDelete: CropItem) => {
    if (content.crops.length <= 1) {
      alert('É necessário manter pelo menos 1 cultura cadastrada no portal.');
      return;
    }
    const ok = window.confirm(
      `Tem certeza que deseja excluir o painel/card "${cropToDelete.name}"? Ele será removido da página inicial e do painel (os dados brutos da PAM na base permanecem intactos).`
    );
    if (!ok) return;

    const remaining = normalizeCategoryRanks(
      content.crops.filter((c) => c.id !== cropToDelete.id)
    );
    await updateCrops(remaining);

    if (draft?.id === cropToDelete.id) {
      const fallback = remaining[0] ?? null;
      setSelectedId(fallback?.id ?? '');
      setDraft(fallback ? hydrateCropForEdit(fallback) : null);
    } else if (draft) {
      const refreshed = remaining.find((c) => c.id === draft.id);
      if (refreshed) {
        setDraft((prev) => (prev ? { ...prev, rank: refreshed.rank } : prev));
      }
    }
  };

  const updateMappingField = (field: keyof CropDataMapping, value: string) => {
    if (!draft) return;
    setDraft({
      ...draft,
      ...(field === 'sourceCropValue' ? { sourceCropId: value.trim() } : {}),
      dataMapping: {
        ...createDefaultMapping(currentSourceId),
        ...(draft.dataMapping ?? {}),
        [field]: value,
      },
    });
  };

  const filteredList = useMemo(
    () =>
      content.crops
        .filter((c) => (filterCat === 'all' ? true : c.category === filterCat))
        .sort((a, b) =>
          a.category === b.category ? a.rank - b.rank : a.category.localeCompare(b.category)
        ),
    [content.crops, filterCat]
  );

  const countByCategory = useMemo(
    () => ({
      permanente: content.crops.filter((c) => c.category === 'permanente').length,
      temporaria: content.crops.filter((c) => c.category === 'temporaria').length,
    }),
    [content.crops]
  );

  const catalogPermanentes = useMemo(
    () => PAM_OFFICIAL_CATALOG.filter((item) => item.category === 'permanente'),
    []
  );
  const catalogTemporarias = useMemo(
    () => PAM_OFFICIAL_CATALOG.filter((item) => item.category === 'temporaria'),
    []
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao Site
          </Link>
          <span className="font-bold text-sm">Gerenciador de Culturas & Dados PAM</span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/editor/home"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 font-semibold"
          >
            <Pencil className="w-3.5 h-3.5" />
            Editor Visual de Páginas
          </Link>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar conteudo.json
          </button>
        </div>
      </header>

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

      {/* Manager Sub-Navigation Tabs */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('culturas')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'culturas'
                ? 'border-sudene-green text-sudene-green'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Culturas & Dados PAM ({content.crops.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('mapas')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'mapas'
                ? 'border-sudene-green text-sudene-green'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            Mapas e Recortes (Shapefiles)
          </button>
        </div>
      </div>

      {activeTab === 'mapas' ? (
        <GeoRecortesManager />
      ) : (
      <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm">Culturas ({filteredList.length})</h2>
            <button
              type="button"
              onClick={handleAddCrop}
              className="inline-flex items-center gap-1 text-xs font-semibold bg-sudene-green hover:bg-sudene-greenDark text-white px-2.5 py-1 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova
            </button>
          </div>

          <div className="flex gap-1 text-xs">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'permanente', label: 'Permanentes' },
                { id: 'temporaria', label: 'Temporárias' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterCat(f.id)}
                className={`flex-1 py-1.5 rounded-md font-medium ${
                  filterCat === f.id
                    ? 'bg-sudene-greenLight text-sudene-green font-bold'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-slate-500">
            Use as setas <strong className="text-slate-700">↑ / ↓</strong> ou edite o número do ranking para reordenar os cards automaticamente na página inicial.
          </p>

          <div className="space-y-1.5 max-h-[70vh] overflow-y-auto pr-1">
            {filteredList.map((crop) => {
              const catMax = countByCategory[crop.category];
              const canMoveUp = crop.rank > 1;
              const canMoveDown = crop.rank < catMax;

              return (
                <div
                  key={crop.id}
                  className={`w-full flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                    draft?.id === crop.id
                      ? 'border-sudene-green bg-sudene-greenLight/60'
                      : 'border-slate-200/80 hover:bg-slate-50'
                  }`}
                >
                  {/* Quick Rank Reorder Arrows */}
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canMoveUp}
                      onClick={() => handleQuickMoveRank(crop, 'up')}
                      title="Subir no ranking"
                      className={`p-0.5 rounded transition-colors ${
                        canMoveUp
                          ? 'text-slate-500 hover:text-sudene-green hover:bg-white'
                          : 'text-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canMoveDown}
                      onClick={() => handleQuickMoveRank(crop, 'down')}
                      title="Descer no ranking"
                      className={`p-0.5 rounded transition-colors ${
                        canMoveDown
                          ? 'text-slate-500 hover:text-sudene-green hover:bg-white'
                          : 'text-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelect(crop)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    <img
                      src={crop.imageUrl}
                      alt={crop.name}
                      className="w-10 h-10 rounded-md object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {crop.rank}° {crop.name}
                      </p>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                        <span className="capitalize">{crop.category}</span>
                        {crop.sourceCropId && crop.sourceCropId !== crop.id && (
                          <span className="font-mono text-[10px] px-1 rounded bg-slate-100 text-slate-600 truncate max-w-[110px]">
                            {crop.sourceCropId}
                          </span>
                        )}
                        {crop.enableComparativo === false && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-semibold">
                            Sem comp.
                          </span>
                        )}
                      </p>
                    </div>
                    <span
                      title={`Cor do painel: ${crop.accentColor}`}
                      className="w-4 h-4 rounded-full border border-white shadow-sm shrink-0"
                      style={{ backgroundColor: crop.accentColor || '#9A8C38' }}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteCrop(crop)}
                    title={`Excluir ${crop.name}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Edit Form */}
        <section className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          {draft ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Editar Cultura: {draft.name}</h2>
                  <p className="text-xs text-slate-500">
                    As alterações refletem automaticamente nos cards, na ordem do ranking, no mapa estadual e no painel.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDeleteCrop(draft)}
                    className="inline-flex items-center gap-1.5 border border-red-200 text-red-700 hover:bg-red-50 px-3 py-2 rounded-lg text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir
                  </button>
                  <Link
                    to={`/cultura/${draft.id}`}
                    className="inline-flex items-center gap-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 px-3 py-2 rounded-lg text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir Painel
                  </Link>
                  <button
                    type="button"
                    onClick={handleSaveCrop}
                    className="inline-flex items-center gap-1.5 bg-sudene-green hover:bg-sudene-greenDark text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    Salvar Cultura
                  </button>
                </div>
              </div>

              {/* Vínculo Direto com a Base de Dados (id_cultura) */}
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Database className="w-4 h-4 text-sudene-green" />
                    <span>Vínculo com a Base de Dados (qual cultura puxar da PAM)</span>
                  </div>
                  {dbConnected && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      PostgreSQL conectado ({dbCrops.length} culturas na base)
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  Escolha abaixo o <code className="font-mono font-semibold text-slate-800 bg-white px-1 py-0.5 rounded border border-slate-200">id_cultura</code> que este painel vai puxar da base de dados (ex.: <code className="font-mono text-slate-800">graviola</code>, <code className="font-mono text-slate-800">acerola</code>, <code className="font-mono text-slate-800">coco-da-baia</code>).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Selecionar cultura da base PAM / IBGE
                    </label>
                    <select
                      value={
                        dbCrops.some((d) => d.id === currentSourceId) ||
                        PAM_OFFICIAL_CATALOG.some((c) => c.id === currentSourceId)
                          ? currentSourceId
                          : ''
                      }
                      onChange={(e) => {
                        if (e.target.value) {
                          handleSourceCropIdChange(e.target.value, true);
                        }
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 font-medium"
                    >
                      <option value="">-- Escolha uma cultura da lista --</option>
                      {dbCrops.length > 0 && (
                        <optgroup label="Disponíveis no Banco de Dados (PostgreSQL)">
                          {dbCrops.map((item) => (
                            <option key={`db-${item.id}`} value={item.id}>
                              {item.id} ({item.recordsCount} loc. • {item.minYear}–{item.maxYear})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Catálogo PAM/IBGE — Lavouras Permanentes">
                        {catalogPermanentes.map((item) => (
                          <option key={`perm-${item.id}`} value={item.id}>
                            {item.name} — id: {item.id}
                            {item.isNewIn2025 ? ' (Nova PAM 2025)' : ''}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Catálogo PAM/IBGE — Lavouras Temporárias">
                        {catalogTemporarias.map((item) => (
                          <option key={`temp-${item.id}`} value={item.id}>
                            {item.name} — id: {item.id}
                            {item.isNewIn2025 ? ' (Nova PAM 2025)' : ''}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ou digite o <span className="font-mono">id_cultura</span> manualmente
                    </label>
                    <input
                      type="text"
                      value={currentSourceId}
                      onChange={(e) => handleSourceCropIdChange(e.target.value, false)}
                      placeholder="Ex.: graviola"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-semibold text-slate-800"
                    />
                  </div>
                </div>

                {/* Live Data Linkage Status Feedback */}
                <div className="flex items-start gap-2 rounded-lg bg-white/90 border border-slate-200/80 px-3 py-2 text-[11px]">
                  <Info className="w-3.5 h-3.5 text-sudene-green shrink-0 mt-0.5" />
                  <div className="text-slate-600 leading-relaxed">
                    {matchedDbCrop ? (
                      <span className="text-emerald-800 font-medium">
                        Encontrado no PostgreSQL: <code className="font-mono font-bold">{matchedDbCrop.id}</code> ({matchedDbCrop.recordsCount} localidades, série {matchedDbCrop.minYear}–{matchedDbCrop.maxYear}). Ao clicar em <strong>Salvar Cultura</strong>, o painel carrega esses dados automaticamente.
                      </span>
                    ) : matchedLocalCrop ? (
                      <span className="text-emerald-800 font-medium">
                        Dados disponíveis no portal para <code className="font-mono font-bold">{currentSourceId}</code> ({matchedLocalCrop.municipalityStats.length} registros municipais).
                      </span>
                    ) : matchedCatalogItem ? (
                      <span>
                        Cultura oficial PAM/IBGE reconhecida: <strong>{matchedCatalogItem.name}</strong> (cód. SIDRA <code className="font-mono">{matchedCatalogItem.sidraCode}</code>, unidade <strong>{matchedCatalogItem.quantityUnit === 'mil_frutos' ? 'Mil frutos' : 'Toneladas'}</strong>). Assim que os dados da PAM estiverem importados no PostgreSQL ou no JSON, este painel puxará automaticamente todos os registros onde <code className="font-mono">cultura_id = "{currentSourceId}"</code>.
                      </span>
                    ) : currentSourceId ? (
                      <span>
                        Este painel buscará os registros na base onde <code className="font-mono font-semibold">cultura_id = "{currentSourceId}"</code>.
                      </span>
                    ) : (
                      <span className="text-amber-800">
                        Selecione ou informe o <code className="font-mono font-semibold">id_cultura</code> para vincular este painel aos dados da PAM.
                      </span>
                    )}
                  </div>
                </div>

                {/* Optional Advanced Column Overrides (collapsed by default) */}
                <details className="pt-1">
                  <summary className="cursor-pointer inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-800 select-none">
                    <Settings2 className="w-3.5 h-3.5" />
                    Opções avançadas: tabela e nomes das colunas no banco (opcional)
                  </summary>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-3 border-t border-slate-200/70">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Tabela / Origem</label>
                      <input
                        type="text"
                        value={draft.dataMapping?.tableName ?? ''}
                        onChange={(e) => updateMappingField('tableName', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Coluna Produção</label>
                      <input
                        type="text"
                        value={draft.dataMapping?.productionField ?? ''}
                        onChange={(e) => updateMappingField('productionField', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Coluna Rendimento</label>
                      <input
                        type="text"
                        value={draft.dataMapping?.yieldField ?? ''}
                        onChange={(e) => updateMappingField('yieldField', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Coluna Valor</label>
                      <input
                        type="text"
                        value={draft.dataMapping?.valueField ?? ''}
                        onChange={(e) => updateMappingField('valueField', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Coluna Área Plantada</label>
                      <input
                        type="text"
                        value={draft.dataMapping?.plantedAreaField ?? ''}
                        onChange={(e) => updateMappingField('plantedAreaField', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Coluna Área Colhida</label>
                      <input
                        type="text"
                        value={draft.dataMapping?.harvestedAreaField ?? ''}
                        onChange={(e) => updateMappingField('harvestedAreaField', e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                </details>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome da Cultura (Exibição no Card e Painel)</label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Posição no Ranking (1 a {sameCategoryCount})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(50, sameCategoryCount)}
                    value={draft.rank}
                    onChange={(e) => setDraft({ ...draft, rank: Math.max(1, Number(e.target.value) || 1) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Ao salvar, reordena os cards automaticamente.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Categoria</label>
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value as CropCategory })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="permanente">Permanente</option>
                    <option value="temporaria">Temporária</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Unidade da Produção (PAM)
                  </label>
                  <select
                    value={draft.quantityUnit ?? 'toneladas'}
                    onChange={(e) => {
                      const qUnit = e.target.value as CropQuantityUnit;
                      const yUnit: CropYieldUnit = qUnit === 'mil_frutos' ? 'frutos/ha' : 'kg/ha';
                      setDraft({ ...draft, quantityUnit: qUnit, yieldUnit: yUnit });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="toneladas">Toneladas (t) / kg/ha</option>
                    <option value="mil_frutos">Mil frutos / frutos/ha (Abacaxi, Coco)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Científico</label>
                  <input
                    type="text"
                    value={draft.scientificName}
                    onChange={(e) => setDraft({ ...draft, scientificName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm italic"
                  />
                </div>
              </div>

              {/* Aba Comparativo Opcional + Motivo para o usuário */}
              <div className="rounded-xl border border-slate-200 bg-amber-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <GitCompare className="w-4 h-4 text-amber-700" />
                    <span>Aba "Comparativo" (Série Histórica)</span>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={draft.enableComparativo ?? true}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        setDraft({
                          ...draft,
                          enableComparativo: enabled,
                          comparativoDisabledReason:
                            !enabled && !draft.comparativoDisabledReason
                              ? DEFAULT_COMPARATIVO_REASON
                              : draft.comparativoDisabledReason,
                        });
                      }}
                      className="w-4 h-4 accent-[#247349] rounded"
                    />
                    <span>Habilitar aba Comparativo para esta cultura</span>
                  </label>
                </div>

                {draft.enableComparativo === false && (
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 mb-1">
                      Mensagem explicativa exibida aos usuários (motivo de não haver Comparativo)
                    </label>
                    <textarea
                      rows={2}
                      value={draft.comparativoDisabledReason ?? ''}
                      onChange={(e) =>
                        setDraft({ ...draft, comparativoDisabledReason: e.target.value })
                      }
                      placeholder={DEFAULT_COMPARATIVO_REASON}
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-700"
                    />
                  </div>
                )}
              </div>

              {/* Cor Principal da Cultura + Prévia Automática da Paleta de Camadas */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Palette className="w-4 h-4" style={{ color: generatedPalette.base }} />
                  <span>Cor Principal da Cultura & Paleta Automática do Painel / Mapa</span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="color"
                    aria-label="Cor principal da cultura"
                    value={/^#[0-9a-fA-F]{6}$/.test(draft.accentColor) ? draft.accentColor : '#9A8C38'}
                    onChange={(e) => setDraft({ ...draft, accentColor: e.target.value.toUpperCase() })}
                    className="w-11 h-10 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
                  />
                  <input
                    type="text"
                    value={draft.accentColor}
                    onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                    className="w-28 rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono font-semibold text-slate-700 bg-white"
                  />
                  <div className="flex flex-wrap gap-1.5 flex-1">
                    {CROP_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        title={`${preset.name} (${preset.hex})`}
                        onClick={() => setDraft({ ...draft, accentColor: preset.hex })}
                        className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 ${
                          draft.accentColor.toLowerCase() === preset.hex.toLowerCase()
                            ? 'ring-2 ring-slate-900 ring-offset-1 border-white'
                            : 'border-white shadow-sm'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Paleta de 5 tons gerada para as camadas do mapa:
                    </p>
                    <div className="flex h-6 rounded-md overflow-hidden border border-slate-200">
                      {generatedPalette.steps.map((hex, i) => (
                        <div
                          key={i}
                          className="flex-1 flex items-center justify-center text-[9px] font-mono font-bold"
                          style={{
                            backgroundColor: hex,
                            color: i >= 3 ? '#FFFFFF' : '#1E293B',
                          }}
                          title={`Classe ${i + 1}: ${hex}`}
                        >
                          {i + 1}
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Menor produção</span>
                      <span>Maior produção</span>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-col justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-600">Prévia no Painel:</p>
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2.5 py-1 rounded text-[11px] font-bold text-white"
                        style={{ backgroundColor: generatedPalette.base }}
                      >
                        Cabeçalho / KPI
                      </span>
                      <span
                        className="px-2.5 py-1 rounded text-[11px] font-semibold text-slate-700 border border-slate-200"
                        style={{ backgroundColor: generatedPalette.softSurface }}
                      >
                        Fundo da Gaveta
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Imagem da Cultura (Card, Mapa Estadual e Ficha Técnica)
                </label>
                <ImageUploadControl
                  value={draft.imageUrl}
                  onChange={(next) => setDraft({ ...draft, imageUrl: next })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Mini Texto do Hover no Card (use **texto** para negrito)
                </label>
                <textarea
                  rows={3}
                  value={draft.hoverText}
                  onChange={(e) => setDraft({ ...draft, hoverText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Características (Gaveta Lateral do Painel)
                </label>
                <textarea
                  rows={4}
                  value={draft.characteristics}
                  onChange={(e) => setDraft({ ...draft, characteristics: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : null}
        </section>
      </div>
      )}
    </div>
  );
};
