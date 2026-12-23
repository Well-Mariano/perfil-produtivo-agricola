import path from 'node:path';
import fs from 'node:fs/promises';
import { ROOT_DIR } from './loadEnv.mjs';
import { parsePamExcelWorkbook } from './excelParser.mjs';
import { writeStaticDataBundle } from './writeStaticDataBundle.mjs';

const fileArg = process.argv[2];
if (!fileArg) {
  console.error('Uso: npm run data:from-excel -- ./caminho/planilha_pam.xlsx');
  process.exit(1);
}

const excelPath = path.resolve(process.cwd(), fileArg);
const dataDir = path.join(ROOT_DIR, 'public', 'data');
const legacyPath = path.join(dataDir, 'conteudo.json');
const sitePath = path.join(dataDir, 'site.json');

const { culturas, municipios, pamMunicipal, pamEstadualExtra } = parsePamExcelWorkbook(excelPath);
const muniByCode = new Map(municipios.map((m) => [m.codigo_ibge, m]));

const yearsSet = new Set([
  ...pamMunicipal.map((p) => p.ano),
  ...pamEstadualExtra.map((e) => e.ano),
]);
const availableYears = Array.from(yearsSet).sort((a, b) => a - b);
const defaultYear = availableYears[availableYears.length - 1] ?? 2024;

// Preserve existing homeLayout / dashboardLayout if public/data/site.json or conteudo.json already exists
let existing = null;
for (const candidate of [sitePath, legacyPath]) {
  try {
    existing = JSON.parse(await fs.readFile(candidate, 'utf-8'));
    break;
  } catch {
    // try next
  }
}

const AREAS = ['nordeste', 'sudene', 'semiarido', 'caatinga'];

const crops = culturas.map((c) => {
  const myMuni = pamMunicipal.filter((p) => p.cultura_id === c.id);
  const myEstExtra = pamEstadualExtra.filter((e) => e.cultura_id === c.id);

  // Build stateStats aggregating municipal + adding extra UFs
  const stateMap = new Map();
  for (const p of myMuni) {
    const m = muniByCode.get(p.codigo_ibge);
    if (!m) continue;
    const key = `${m.uf}_${p.ano}`;
    const prev = stateMap.get(key) ?? {
      uf: m.uf,
      ufName: m.nome_uf,
      ibgeCode: m.codigo_uf,
      year: p.ano,
      productionTons: 0,
      productionValueBRL: 0,
      plantedAreaHa: 0,
      harvestedAreaHa: 0,
      yieldKgHa: 0,
    };
    prev.productionTons += p.producao_t;
    prev.productionValueBRL += p.valor_brl;
    prev.plantedAreaHa += p.area_plantada_ha;
    prev.harvestedAreaHa += p.area_colhida_ha;
    stateMap.set(key, prev);
  }
  for (const s of stateMap.values()) {
    s.yieldKgHa = s.harvestedAreaHa > 0 ? Math.round((s.productionTons * 1000) / s.harvestedAreaHa) : 0;
  }
  for (const e of myEstExtra) {
    const key = `${e.uf}_${e.ano}`;
    if (!stateMap.has(key)) {
      stateMap.set(key, {
        uf: e.uf,
        ufName: e.nome_uf,
        ibgeCode: e.codigo_uf,
        year: e.ano,
        productionTons: e.producao_t,
        productionValueBRL: e.valor_brl,
        plantedAreaHa: e.area_plantada_ha,
        harvestedAreaHa: e.area_colhida_ha,
        yieldKgHa: e.rendimento_kg_ha,
      });
    }
  }
  const stateStats = Array.from(stateMap.values());

  // Build national totals by year
  const natByYear = new Map();
  for (const s of stateStats) {
    const prev = natByYear.get(s.year) ?? { prod: 0, val: 0, harv: 0 };
    prev.prod += s.productionTons;
    prev.val += s.productionValueBRL;
    prev.harv += s.harvestedAreaHa;
    natByYear.set(s.year, prev);
  }

  // Build areaStats
  const areaStats = {};
  for (const area of AREAS) {
    areaStats[area] = {};
    for (const year of availableYears) {
      const matching = myMuni.filter((p) => {
        if (p.ano !== year) return false;
        const m = muniByCode.get(p.codigo_ibge);
        if (!m) return false;
        if (area === 'nordeste') return m.is_nordeste;
        if (area === 'sudene') return m.is_sudene;
        if (area === 'semiarido') return m.is_semiarido;
        return m.is_caatinga;
      });
      const prod = matching.reduce((acc, r) => acc + r.producao_t, 0);
      const val = matching.reduce((acc, r) => acc + r.valor_brl, 0);
      const planted = matching.reduce((acc, r) => acc + r.area_plantada_ha, 0);
      const harvested = matching.reduce((acc, r) => acc + r.area_colhida_ha, 0);
      const yieldKgHa = harvested > 0 ? Math.round((prod * 1000) / harvested) : 0;
      const nat = natByYear.get(year) ?? { prod, val, harv: harvested };
      const natYield = nat.harv > 0 ? Math.round((nat.prod * 1000) / nat.harv) : yieldKgHa;
      const share = nat.val > 0 ? Math.min(100, Number(((val / nat.val) * 100).toFixed(2))) : 0;

      areaStats[area][year] = {
        year,
        productionTons: Math.round(prod),
        yieldKgHa,
        productionValueBRL: Math.round(val),
        plantedAreaHa: Math.round(planted),
        harvestedAreaHa: Math.round(harvested),
        nationalSharePct: share,
        nationalProductionTons: Math.round(nat.prod),
        nationalYieldKgHa: natYield,
        nationalValueBRL: Math.round(nat.val),
      };
    }
  }

  const municipalityStats = myMuni
    .map((p) => {
      const m = muniByCode.get(p.codigo_ibge);
      if (!m) return null;
      const areas = [];
      if (m.is_nordeste) areas.push('nordeste');
      if (m.is_sudene) areas.push('sudene');
      if (m.is_semiarido) areas.push('semiarido');
      if (m.is_caatinga) areas.push('caatinga');
      return {
        ibgeCode: p.codigo_ibge,
        name: m.nome,
        uf: m.uf,
        year: p.ano,
        areas,
        productionTons: Math.round(p.producao_t),
        yieldKgHa: Math.round(p.rendimento_kg_ha),
        productionValueBRL: Math.round(p.valor_brl),
        plantedAreaHa: Math.round(p.area_plantada_ha),
        harvestedAreaHa: Math.round(p.area_colhida_ha),
        lat: m.lat ?? -9.5,
        lng: m.lng ?? -40.0,
      };
    })
    .filter(Boolean);

  return {
    id: c.id,
    rank: c.ranking,
    name: c.nome,
    category: c.categoria,
    imageUrl: c.imagem_url,
    hoverText: c.texto_hover,
    scientificName: c.nome_cientifico,
    characteristics: c.caracteristicas,
    accentColor: c.cor_hex,
    sourceCropId: c.id,
    areaStats,
    stateStats,
    municipalityStats,
  };
});

if (!existing) {
  console.warn(
    'Aviso: public/data/conteudo.json ainda não tinha layouts salvos. O portal usará os layouts padrão com as novas culturas importadas.'
  );
}

const output = {
  version: 1,
  updatedAt: new Date().toISOString(),
  defaultYear,
  availableYears,
  homeLayout: existing?.homeLayout ?? null,
  dashboardLayout: existing?.dashboardLayout ?? null,
  crops,
};

const summary = await writeStaticDataBundle(dataDir, output, { cleanLegacyMonolith: true });
console.log(
  `Gerado com sucesso em ${dataDir}: site.json (${summary.siteKB} KB) + ${summary.cropsCount} culturas (${summary.totalCropsKB} KB) | anos: ${availableYears.join(', ')}`
);
