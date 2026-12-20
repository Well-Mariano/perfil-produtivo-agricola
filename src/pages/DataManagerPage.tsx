import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Download, Save, CheckCircle2, Plus, Pencil, Palette, ExternalLink } from 'lucide-react';
import { useSiteContent } from '../context/ContentContext';
import { ImageUploadControl } from '../editor/customFields';
import { generateCropPalette } from '../utils/colorPalette';
import type { CropCategory, CropItem } from '../types/pam';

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

export const DataManagerPage: React.FC = () => {
  const { content, updateCrops, exportJson, statusMessage, clearStatus } = useSiteContent();
  const [selectedId, setSelectedId] = useState<string>(content.crops[0]?.id ?? '');
  const [filterCat, setFilterCat] = useState<'all' | CropCategory>('all');

  const selectedCrop = content.crops.find((c) => c.id === selectedId) ?? content.crops[0];
  const [draft, setDraft] = useState<CropItem | null>(selectedCrop ?? null);

  const generatedPalette = useMemo(
    () => generateCropPalette(draft?.accentColor || '#9A8C38'),
    [draft?.accentColor]
  );

  const handleSelect = (crop: CropItem) => {
    setSelectedId(crop.id);
    setDraft(structuredClone(crop));
  };

  const handleSaveCrop = async () => {
    if (!draft) return;
    const next = content.crops.map((c) => (c.id === draft.id ? draft : c));
    await updateCrops(next);
  };

  const handleAddCrop = async () => {
    const template = content.crops[0];
    const id = `nova-cultura-${Date.now()}`;
    const newCrop: CropItem = {
      ...structuredClone(template),
      id,
      rank: 11,
      name: 'Nova Cultura',
      category: 'temporaria',
      hoverText: 'Descreva aqui o destaque da cultura no **Nordeste**.',
      scientificName: 'Nome científico',
      characteristics: 'Descreva aqui as características agronômicas e econômicas.',
    };
    const next = [...content.crops, newCrop];
    await updateCrops(next);
    setSelectedId(id);
    setDraft(structuredClone(newCrop));
  };

  const filteredList = content.crops
    .filter((c) => (filterCat === 'all' ? true : c.category === filterCat))
    .sort((a, b) => (a.category === b.category ? a.rank - b.rank : a.category.localeCompare(b.category)));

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

          <div className="space-y-1.5 max-h-[65vh] overflow-y-auto pr-1">
            {filteredList.map((crop) => (
              <button
                key={crop.id}
                type="button"
                onClick={() => handleSelect(crop)}
                className={`w-full flex items-center gap-3 p-2 rounded-lg text-left border transition-colors ${
                  draft?.id === crop.id
                    ? 'border-sudene-green bg-sudene-greenLight/60'
                    : 'border-slate-200/80 hover:bg-slate-50'
                }`}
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
                  <p className="text-[11px] text-slate-500 capitalize">{crop.category}</p>
                </div>
                <span
                  title={`Cor do painel: ${crop.accentColor}`}
                  className="w-4 h-4 rounded-full border border-white shadow-sm shrink-0"
                  style={{ backgroundColor: crop.accentColor || '#9A8C38' }}
                />
              </button>
            ))}
          </div>
        </aside>

        {/* Right Edit Form */}
        <section className="lg:col-span-8 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          {draft ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Editar Cultura: {draft.name}</h2>
                  <p className="text-xs text-slate-500">
                    As alterações refletem automaticamente nos cards, no mapa estadual e no painel da cultura.
                  </p>
                </div>
                <div className="flex items-center gap-2">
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome da Cultura</label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Posição no Ranking</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={draft.rank}
                    onChange={(e) => setDraft({ ...draft, rank: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Científico</label>
                  <input
                    type="text"
                    value={draft.scientificName}
                    onChange={(e) => setDraft({ ...draft, scientificName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm italic"
                  />
                </div>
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

                {/* Live generated 5-step choropleth palette + UI preview */}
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
    </div>
  );
};
