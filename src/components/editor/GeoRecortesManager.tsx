import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Globe2,
  Info,
  Layers,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  fetchGeoStatus,
  syncIbgeBaseMeshes,
  uploadBoundaryShape,
  uploadRecortesList,
  type GeoBoundaryId,
  type GeoBoundaryInfo,
  type GeoSystemStatus,
} from '../../services/contentRepository';
import { clearGeoCache } from '../../services/ibgeGeoService';
import { useSiteContent } from '../../context/ContentContext';

const BOUNDARY_ORDER: GeoBoundaryId[] = ['sudene', 'semiarido', 'caatinga'];

const FALLBACK_BOUNDARY_META: Record<
  GeoBoundaryId,
  Pick<GeoBoundaryInfo, 'id' | 'label' | 'shortLabel' | 'color' | 'outFile' | 'zipFile' | 'description'>
> = {
  sudene: {
    id: 'sudene',
    label: 'Área de Atuação da SUDENE',
    shortLabel: 'SUDENE',
    color: '#16A34A',
    outFile: 'limite_sudene.geojson',
    zipFile: 'Limite_AAS.zip',
    description:
      'Contorno verde exibido nos recortes SUDENE, Semiárido e Caatinga. Aceita o Limite_AAS.zip (filtra automaticamente cd_sudene = 1) ou shapefile/GeoJSON já recortado.',
  },
  semiarido: {
    id: 'semiarido',
    label: 'Semiárido Brasileiro',
    shortLabel: 'Semiárido',
    color: '#7C3AED',
    outFile: 'limite_semiarido.geojson',
    zipFile: 'LIM_Semiarido_Contorno_2021.zip',
    description:
      'Contorno roxo da delimitação oficial do Semiárido (ex.: resolução CONDEL/SUDENE). Exibido junto ao contorno da SUDENE na aba Semiárido.',
  },
  caatinga: {
    id: 'caatinga',
    label: 'Bioma Caatinga',
    shortLabel: 'Caatinga',
    color: '#EA580C',
    outFile: 'limite_caatinga.geojson',
    zipFile: 'Limite_Caatinga.zip',
    description:
      'Contorno laranja do Bioma Caatinga (IBGE/MMA). Exibido junto ao contorno da SUDENE na aba Caatinga.',
  },
};

function formatDatePtBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildSvgPathsFromGeoJson(fc: GeoJSON.FeatureCollection): {
  paths: string[];
  viewBox: string;
} | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const rings: number[][][] = [];

  for (const f of fc.features ?? []) {
    const geom = f.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      for (const ring of geom.coordinates) {
        rings.push(ring);
      }
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        for (const ring of poly) {
          rings.push(ring);
        }
      }
    }
  }

  for (const ring of rings) {
    for (const pt of ring) {
      const [x, y] = pt;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX) || rings.length === 0) return null;

  const spanX = Math.max(0.01, maxX - minX);
  const spanY = Math.max(0.01, maxY - minY);
  const width = 220;
  const height = 136;
  const pad = 10;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  const paths: string[] = [];
  for (const ring of rings) {
    if (ring.length < 3) continue;
    // Downsample very dense rings for snappy SVG preview
    const step = ring.length > 600 ? Math.ceil(ring.length / 400) : 1;
    const cmds: string[] = [];
    for (let i = 0; i < ring.length; i += step) {
      const [lon, lat] = ring[i];
      const sx = ((lon - minX) * scale + offsetX).toFixed(1);
      const sy = ((maxY - lat) * scale + offsetY).toFixed(1);
      cmds.push(`${i === 0 ? 'M' : 'L'}${sx} ${sy}`);
    }
    cmds.push('Z');
    paths.push(cmds.join(' '));
  }

  return {
    paths,
    viewBox: `0 0 ${width} ${height}`,
  };
}

interface BoundaryPreviewProps {
  fileName: string;
  color: string;
  version: number;
}

const BoundaryMiniPreview: React.FC<BoundaryPreviewProps> = ({ fileName, color, version }) => {
  const [svgData, setSvgData] = useState<{ paths: string[]; viewBox: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`./geo/${fileName}?preview=${version}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: GeoJSON.FeatureCollection | null) => {
        if (!active) return;
        if (json && json.type === 'FeatureCollection') {
          setSvgData(buildSvgPathsFromGeoJson(json));
        } else {
          setSvgData(null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setSvgData(null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fileName, version]);

  if (loading) {
    return (
      <div className="h-32 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-400 text-[11px]">
        <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
        Carregando contorno...
      </div>
    );
  }

  if (!svgData) {
    return (
      <div className="h-32 rounded-lg bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-slate-400 text-[11px] px-3 text-center">
        Contorno ainda não gerado em public/geo/{fileName}
      </div>
    );
  }

  return (
    <div className="h-32 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden p-1">
      <svg
        viewBox={svgData.viewBox}
        className="w-full h-full"
        role="img"
        aria-label={`Prévia do contorno ${fileName}`}
      >
        {svgData.paths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill={color}
            fillOpacity={0.14}
            stroke={color}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </div>
  );
};

export const GeoRecortesManager: React.FC = () => {
  const { applyServerContent } = useSiteContent();
  const [status, setStatus] = useState<GeoSystemStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [tolerance, setTolerance] = useState<number>(0.006);
  const [previewVersion, setPreviewVersion] = useState<number>(1);

  const [uploadingTarget, setUploadingTarget] = useState<GeoBoundaryId | null>(null);
  const [uploadingList, setUploadingList] = useState(false);
  const [syncingIbge, setSyncingIbge] = useState(false);
  const [dragTarget, setDragTarget] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const boundaryInputsRef = useRef<Record<GeoBoundaryId, HTMLInputElement | null>>({
    sudene: null,
    semiarido: null,
    caatinga: null,
  });
  const listInputRef = useRef<HTMLInputElement | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    const data = await fetchGeoStatus();
    setStatus(data);
    setLoadingStatus(false);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleBoundaryFile = async (target: GeoBoundaryId, file: File | null | undefined) => {
    if (!file) return;
    setFeedback(null);
    setUploadingTarget(target);
    try {
      const { result, status: nextStatus } = await uploadBoundaryShape({
        target,
        file,
        tolerance,
      });
      clearGeoCache();
      setStatus(nextStatus);
      setPreviewVersion((v) => v + 1);
      setFeedback({
        type: 'success',
        text: `Contorno "${result.label}" atualizado com sucesso! (${result.outFile} — ${result.sizeKb.toLocaleString('pt-BR')} KB, ${result.polygonCount} polígono(s)). Os mapas do portal já estão usando a nova versão.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setUploadingTarget(null);
      const inp = boundaryInputsRef.current[target];
      if (inp) inp.value = '';
    }
  };

  const handleRecortesListFile = async (file: File | null | undefined) => {
    if (!file) return;
    setFeedback(null);
    setUploadingList(true);
    try {
      const { result, status: nextStatus, content } = await uploadRecortesList(file);
      setStatus(nextStatus);
      if (content) {
        applyServerContent(
          content,
          `Lista de municípios atualizada (${result.totals.total.toLocaleString('pt-BR')} municípios) e totais do PostgreSQL recalculados!`
        );
      }
      const pgLabel = result.updatedPg
        ? 'PostgreSQL e recortes_municipios.csv atualizados'
        : 'recortes_municipios.csv atualizado (PostgreSQL offline)';
      setFeedback({
        type: 'success',
        text: `Lista oficial processada (${pgLabel}): ${result.totals.total.toLocaleString('pt-BR')} municípios — Nordeste: ${result.totals.nordeste.toLocaleString('pt-BR')} | SUDENE: ${result.totals.sudene.toLocaleString('pt-BR')} | Semiárido: ${result.totals.semiarido.toLocaleString('pt-BR')} | Caatinga: ${result.totals.caatinga.toLocaleString('pt-BR')}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setUploadingList(false);
      if (listInputRef.current) listInputRef.current.value = '';
    }
  };

  const handleSyncIbge = async () => {
    setFeedback(null);
    setSyncingIbge(true);
    try {
      const { result, status: nextStatus } = await syncIbgeBaseMeshes();
      clearGeoCache();
      setStatus(nextStatus);
      setPreviewVersion((v) => v + 1);
      setFeedback({
        type: 'success',
        text: `Malhas base sincronizadas com o IBGE! Brasil (${result.brasilUfs.count} UFs, ${result.brasilUfs.sizeKb} KB), Nordeste (${result.nordesteUfs.count} UFs, ${result.nordesteUfs.sizeKb} KB) e Municípios SUDENE (${result.municipiosSudene.count.toLocaleString('pt-BR')} mun., ${result.municipiosSudene.sizeKb} KB).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSyncingIbge(false);
    }
  };

  const isConnected = Boolean(status?.connected);

  return (
    <div className="max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
      {/* Top Connection & Overview Banner */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MapIcon className="w-5 h-5 text-sudene-green" />
            <h1 className="text-lg font-extrabold text-slate-900">
              Mapas, Shapefiles e Recortes Territoriais
            </h1>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            Atualize os contornos oficiais (<strong>SUDENE</strong>, <strong>Semiárido</strong> e{' '}
            <strong>Caatinga</strong>) e a <strong>lista oficial de municípios</strong> direto pelo
            navegador — sem precisar rodar scripts no terminal. O sistema simplifica automaticamente
            cada shapefile em GeoJSON leve e atualiza o banco PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border ${
              isConnected
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            {loadingStatus
              ? 'Verificando servidor...'
              : isConnected
                ? status?.storage === 'postgresql'
                  ? 'Servidor Local + PostgreSQL ativos'
                  : 'Servidor Local ativo (modo arquivo)'
                : 'Servidor Local desconectado'}
          </span>

          <button
            type="button"
            onClick={loadStatus}
            disabled={loadingStatus}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
            Atualizar status
          </button>
        </div>
      </div>

      {/* Offline warning if npm run server is not running */}
      {!loadingStatus && !isConnected && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-sm">
              Para enviar novos shapefiles ou planilhas, ligue o servidor local
            </p>
            <p className="leading-relaxed">
              Abra um terminal na pasta do projeto e execute{' '}
              <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono font-bold">
                npm run server
              </code>{' '}
              (verifique também se <code className="bg-amber-100 px-1 rounded">VITE_API_URL=http://localhost:4001</code>{' '}
              está no seu <code className="bg-amber-100 px-1 rounded">.env</code>). Depois clique em{' '}
              <strong>Atualizar status</strong> acima.
            </p>
          </div>
        </div>
      )}

      {/* Feedback Toast */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 flex items-start justify-between gap-3 text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-red-50 border-red-200 text-red-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <span className="font-medium leading-relaxed">{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-bold hover:underline shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Section 1: Official Territorial Boundaries (.zip Shapefile or .geojson) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-sudene-green" />
            <h2 className="text-sm font-bold text-slate-900">
              1. Contornos Oficiais (Shapefile .zip ou .geojson)
            </h2>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <span className="font-semibold text-slate-700">Simplificação do contorno:</span>
            <select
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value={0.006}>Padrão leve (~650 m — recomendado)</option>
              <option value={0.0025}>Mais detalhado (~250 m)</option>
              <option value={0.012}>Ultra leve (~1,2 km)</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BOUNDARY_ORDER.map((id) => {
            const info = status?.boundaries?.[id];
            const meta = info ?? FALLBACK_BOUNDARY_META[id];
            const isUploading = uploadingTarget === id;
            const isDragging = dragTarget === id;

            return (
              <div
                key={id}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (isConnected) setDragTarget(id);
                }}
                onDragLeave={() => setDragTarget((cur) => (cur === id ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragTarget(null);
                  if (!isConnected) return;
                  const dropped = e.dataTransfer.files?.[0];
                  handleBoundaryFile(id, dropped);
                }}
                className={`bg-white rounded-xl border-2 shadow-sm p-4 flex flex-col justify-between gap-3 transition-all ${
                  isDragging
                    ? 'border-sudene-green ring-2 ring-sudene-green/20 bg-emerald-50/30'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  {/* Card Header with Official Color Indicator */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-offset-1"
                        style={{
                          backgroundColor: meta.color,
                          boxShadow: `0 0 0 2px ${meta.color}33`,
                        }}
                      />
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm leading-tight">
                          {meta.label}
                        </h3>
                        <p className="text-[11px] text-slate-500 font-mono">{meta.outFile}</p>
                      </div>
                    </div>
                    {info?.exists ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Ativo
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {loadingStatus ? '...' : 'Ausente'}
                      </span>
                    )}
                  </div>

                  {/* Live SVG Preview */}
                  <BoundaryMiniPreview
                    fileName={meta.outFile}
                    color={meta.color}
                    version={previewVersion}
                  />

                  <p className="text-[11px] text-slate-600 leading-relaxed">{meta.description}</p>

                  {/* Metrics */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div>
                      <span className="text-slate-500 block">Tamanho leve</span>
                      <strong className="text-slate-800">
                        {info?.exists ? `${info.sizeKb.toLocaleString('pt-BR')} KB` : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Polígonos</span>
                      <strong className="text-slate-800">
                        {info?.exists ? info.polygonCount.toLocaleString('pt-BR') : '—'}
                      </strong>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-slate-200/70">
                      <span className="text-slate-500">Última atualização: </span>
                      <strong className="text-slate-700">{formatDatePtBr(info?.updatedAt)}</strong>
                    </div>
                  </div>
                </div>

                {/* Upload Action */}
                <div>
                  <input
                    ref={(el) => {
                      boundaryInputsRef.current[id] = el;
                    }}
                    type="file"
                    accept=".zip,.geojson,.json"
                    className="hidden"
                    onChange={(e) => handleBoundaryFile(id, e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={!isConnected || isUploading}
                    onClick={() => boundaryInputsRef.current[id]?.click()}
                    className="w-full inline-flex items-center justify-center gap-2 text-xs font-bold py-2.5 px-3 rounded-lg text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                    style={{ backgroundColor: meta.color }}
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Convertendo shapefile...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        Enviar novo .zip ou .geojson
                      </>
                    )}
                  </button>
                  <p className="text-[10px] text-slate-400 text-center mt-1.5">
                    Ou arraste o arquivo sobre este card (SIRGAS 2000 / WGS 84)
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Official Municipality Recortes List (.xlsx or .csv) */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          if (isConnected) setDragTarget('recortes-list');
        }}
        onDragLeave={() => setDragTarget((cur) => (cur === 'recortes-list' ? null : cur))}
        onDrop={(e) => {
          e.preventDefault();
          setDragTarget(null);
          if (!isConnected) return;
          handleRecortesListFile(e.dataTransfer.files?.[0]);
        }}
        className={`bg-white rounded-xl border-2 shadow-sm p-5 space-y-4 transition-all ${
          dragTarget === 'recortes-list'
            ? 'border-sudene-green ring-2 ring-sudene-green/20 bg-emerald-50/20'
            : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-sudene-green" />
              <h2 className="text-sm font-bold text-slate-900">
                2. Lista Oficial de Municípios por Área de Interesse (.xlsx ou .csv)
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl">
              Define a qual recorte (<strong>Nordeste</strong>, <strong>SUDENE</strong>,{' '}
              <strong>Semiárido</strong> e <strong>Caatinga</strong>) cada município brasileiro
              pertence. Ao subir uma nova planilha, o sistema atualiza a tabela{' '}
              <code className="bg-slate-100 px-1 rounded">municipios</code> no PostgreSQL e
              recalcula os totais e rendimentos de todas as culturas na hora.
            </p>
          </div>

          <div>
            <input
              ref={listInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleRecortesListFile(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={!isConnected || uploadingList}
              onClick={() => listInputRef.current?.click()}
              className="inline-flex items-center gap-2 text-xs font-bold bg-sudene-green hover:bg-sudene-greenDark text-white px-4 py-2.5 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {uploadingList ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Atualizando PostgreSQL...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Enviar planilha .xlsx ou .csv
                </>
              )}
            </button>
          </div>
        </div>

        {/* Counters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            {
              label: 'Total Brasil',
              value: status?.recortes?.totals?.total,
              accent: 'text-slate-900',
              bg: 'bg-slate-50 border-slate-200',
            },
            {
              label: 'Nordeste',
              value: status?.recortes?.totals?.nordeste,
              accent: 'text-amber-800',
              bg: 'bg-amber-50/70 border-amber-200',
            },
            {
              label: 'Área SUDENE',
              value: status?.recortes?.totals?.sudene,
              accent: 'text-emerald-800',
              bg: 'bg-emerald-50/70 border-emerald-200',
            },
            {
              label: 'Semiárido',
              value: status?.recortes?.totals?.semiarido,
              accent: 'text-purple-800',
              bg: 'bg-purple-50/70 border-purple-200',
            },
            {
              label: 'Caatinga',
              value: status?.recortes?.totals?.caatinga,
              accent: 'text-orange-800',
              bg: 'bg-orange-50/70 border-orange-200',
            },
          ].map((stat) => (
            <div key={stat.label} className={`rounded-lg border p-3 ${stat.bg}`}>
              <span className="text-[11px] font-medium text-slate-600 block">{stat.label}</span>
              <span className={`text-lg font-extrabold ${stat.accent}`}>
                {typeof stat.value === 'number' ? stat.value.toLocaleString('pt-BR') : '—'}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Colunas esperadas:{' '}
            <code className="bg-slate-100 px-1 rounded text-slate-700">codigo_ibge</code>,{' '}
            <code className="bg-slate-100 px-1 rounded text-slate-700">municipio</code>,{' '}
            <code className="bg-slate-100 px-1 rounded text-slate-700">uf</code> e colunas de
            recorte (<strong>Sudene</strong>, <strong>Semiárido</strong>,{' '}
            <strong>Nordeste</strong>, <strong>Caatinga</strong>) preenchidas com{' '}
            <code className="bg-slate-100 px-1 rounded">Sim</code> /{' '}
            <code className="bg-slate-100 px-1 rounded">Não</code>.
          </span>
          <span>
            Última carga: <strong>{formatDatePtBr(status?.recortes?.updatedAt)}</strong>
          </span>
        </div>

        {/* Warning if any SUDENE municipality is missing from the local polygon mesh */}
        {(status?.recortes?.missingFromMeshCount ?? 0) > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>{status?.recortes?.missingFromMeshCount} município(s)</strong> da lista
                SUDENE atual ainda não estão desenhados em{' '}
                <code className="bg-amber-100 px-1 rounded">municipios_sudene.geojson</code>. Clique
                ao lado para baixar os polígonos atualizados do IBGE.
              </span>
            </div>
            <button
              type="button"
              disabled={!isConnected || syncingIbge}
              onClick={handleSyncIbge}
              className="inline-flex items-center gap-1.5 font-bold px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
            >
              {syncingIbge ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Globe2 className="w-3.5 h-3.5" />
              )}
              Baixar polígonos do IBGE
            </button>
          </div>
        )}
      </section>

      {/* Section 3: Lightweight Base Meshes (IBGE) */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900">
                3. Malhas Base Locais do IBGE (public/geo/)
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Guardadas localmente no projeto para os mapas abrirem rápido sem depender da API do
              IBGE em produção. Só precisa atualizar se novos municípios forem criados ou incluídos
              na área da SUDENE.
            </p>
          </div>

          <button
            type="button"
            disabled={!isConnected || syncingIbge}
            onClick={handleSyncIbge}
            className="inline-flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 disabled:opacity-50"
          >
            {syncingIbge ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Baixando malhas do IBGE...
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Sincronizar malhas base com IBGE
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {[
            {
              title: 'Estados do Brasil',
              info: status?.baseMeshes?.brasilUfs,
              fallbackFile: 'brasil_ufs.geojson',
              unit: 'UFs',
            },
            {
              title: 'Estados do Nordeste',
              info: status?.baseMeshes?.nordesteUfs,
              fallbackFile: 'nordeste_ufs.geojson',
              unit: 'UFs',
            },
            {
              title: 'Municípios SUDENE (NE + MG + ES)',
              info: status?.baseMeshes?.municipiosSudene,
              fallbackFile: 'municipios_sudene.geojson',
              unit: 'municípios',
            },
          ].map((mesh) => (
            <div
              key={mesh.fallbackFile}
              className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800">{mesh.title}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    mesh.info?.exists
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {mesh.info?.exists ? `${mesh.info.sizeKb.toLocaleString('pt-BR')} KB` : '—'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-500">{mesh.fallbackFile}</p>
              <p className="text-[11px] text-slate-600">
                {mesh.info?.exists
                  ? `${mesh.info.featureCount.toLocaleString('pt-BR')} ${mesh.unit} • ${formatDatePtBr(mesh.info.updatedAt)}`
                  : 'Arquivo local não encontrado'}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Publishing Tip */}
      <div className="rounded-xl border border-slate-200 bg-slate-100/70 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
        <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Como levar essas atualizações para o DATANE:</strong> as mudanças já ficam
          visíveis imediatamente no seu navegador local. Quando terminar de conferir os mapas, rode{' '}
          <code className="bg-white border border-slate-200 px-1.5 py-0.5 rounded font-mono font-semibold text-slate-900">
            npm run build:publico
          </code>{' '}
          e envie as pastas{' '}
          <code className="bg-white border border-slate-200 px-1 py-0.5 rounded font-mono">
            dist/geo/
          </code>{' '}
          (novos contornos/malhas) e{' '}
          <code className="bg-white border border-slate-200 px-1 py-0.5 rounded font-mono">
            dist/data/
          </code>{' '}
          (dados recalculados) para a equipe de hospedagem.
        </p>
      </div>
    </div>
  );
};
