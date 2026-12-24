#!/usr/bin/env node
/**
 * Importador Direto: CSV Consolidado do ETL Python (PAM/SIDRA) -> PostgreSQL
 * --------------------------------------------------------------------------
 * Lê diretamente etl_pam/saida/pam_municipal_consolidada_<inicio>_<fim>.csv
 * (sep=";", decimal=",", UTF-8 BOM) e faz carga rápida em lotes (UNNEST + UPSERT)
 * dentro de uma única transação atômica (BEGIN / COMMIT / ROLLBACK).
 *
 * Garantias de segurança:
 *   - Nunca apaga anos anteriores nem dados já gravados.
 *   - Nunca sobrescreve fotos, textos, cores, posições de ranking ou layouts CMS.
 *   - Preserva is_sudene, is_semiarido e is_caatinga já cadastrados em `municipios`
 *     (só altera esses recortes quando você passar explicitamente --recortes).
 *
 * Exemplos:
 *   npm run db:import-csv -- --dry-run
 *   npm run db:import-csv -- --csv etl_pam/saida/pam_municipal_consolidada_2014_2025.csv
 *   npm run db:import-csv -- --only-years 2025,2026 --dry-run
 *   npm run db:import-csv -- --seed-top10
 *   npm run db:import-csv -- --recortes etl_pam/recortes/recortes_municipios.csv
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import XLSX from 'xlsx';
import { loadEnvFile, ROOT_DIR } from './loadEnv.mjs';

loadEnvFile();

const UF_INFO = {
  '11': { uf: 'RO', nome: 'Rondônia' },
  '12': { uf: 'AC', nome: 'Acre' },
  '13': { uf: 'AM', nome: 'Amazonas' },
  '14': { uf: 'RR', nome: 'Roraima' },
  '15': { uf: 'PA', nome: 'Pará' },
  '16': { uf: 'AP', nome: 'Amapá' },
  '17': { uf: 'TO', nome: 'Tocantins' },
  '21': { uf: 'MA', nome: 'Maranhão' },
  '22': { uf: 'PI', nome: 'Piauí' },
  '23': { uf: 'CE', nome: 'Ceará' },
  '24': { uf: 'RN', nome: 'Rio Grande do Norte' },
  '25': { uf: 'PB', nome: 'Paraíba' },
  '26': { uf: 'PE', nome: 'Pernambuco' },
  '27': { uf: 'AL', nome: 'Alagoas' },
  '28': { uf: 'SE', nome: 'Sergipe' },
  '29': { uf: 'BA', nome: 'Bahia' },
  '31': { uf: 'MG', nome: 'Minas Gerais' },
  '32': { uf: 'ES', nome: 'Espírito Santo' },
  '33': { uf: 'RJ', nome: 'Rio de Janeiro' },
  '35': { uf: 'SP', nome: 'São Paulo' },
  '41': { uf: 'PR', nome: 'Paraná' },
  '42': { uf: 'SC', nome: 'Santa Catarina' },
  '43': { uf: 'RS', nome: 'Rio Grande do Sul' },
  '50': { uf: 'MS', nome: 'Mato Grosso do Sul' },
  '51': { uf: 'MT', nome: 'Mato Grosso' },
  '52': { uf: 'GO', nome: 'Goiás' },
  '53': { uf: 'DF', nome: 'Distrito Federal' },
};

const DEFAULT_COLORS = [
  '#9A8C38', '#C25934', '#2E6B4E', '#B91C1C', '#D97706',
  '#15803D', '#CA8A04', '#7C2D12', '#EA580C', '#65A30D',
];

const DEFAULT_IMG =
  'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80';

function parseArgs(argv) {
  const opts = {
    csvPath: '',
    rankingPath: '',
    recortesPath: '',
    dryRun: false,
    seedTop10: false,
    onlyYears: null,
    batchSize: 2500,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      opts.help = true;
    } else if (a === '--dry-run') {
      opts.dryRun = true;
    } else if (a === '--seed-top10') {
      opts.seedTop10 = true;
    } else if (a === '--csv' && argv[i + 1]) {
      opts.csvPath = argv[++i];
    } else if (a === '--ranking' && argv[i + 1]) {
      opts.rankingPath = argv[++i];
    } else if (a === '--recortes' && argv[i + 1]) {
      opts.recortesPath = argv[++i];
    } else if (a === '--only-years' && argv[i + 1]) {
      opts.onlyYears = new Set(
        argv[++i]
          .split(',')
          .map((v) => Number(v.trim()))
          .filter((n) => Number.isInteger(n) && n > 1900)
      );
    } else if (a === '--batch-size' && argv[i + 1]) {
      opts.batchSize = Math.max(200, Math.min(10000, Number(argv[++i]) || 2500));
    } else if (!a.startsWith('-') && !opts.csvPath) {
      opts.csvPath = a;
    }
  }
  return opts;
}

function printHelp() {
  console.log(`
Importador Direto PAM CSV -> PostgreSQL (Data Nordeste / SUDENE)

Uso:
  npm run db:import-csv -- [opções] [caminho_do_csv]

Opções:
  --csv <arquivo>        CSV consolidado (se omitido, pega o mais recente em etl_pam/saida/)
  --dry-run              Apenas simula, valida e mostra o resumo (NÃO grava no banco)
  --only-years 2025,2026 Importa apenas os anos informados (ideal para atualização anual)
  --recortes <arquivo>   CSV ou Excel (.xlsx) com colunas codigo_ibge + is_sudene/is_semiarido/is_caatinga
  --seed-top10           Cadastra automaticamente culturas do Top 10 ainda ausentes em "culturas"
                         (nunca sobrescreve fotos/textos/cores de culturas já existentes)
  --ranking <arquivo>    CSV de ranking usado com --seed-top10 (padrão: mais recente em etl_pam/saida/)
  --batch-size <N>       Linhas por lote SQL UNNEST (padrão: 2500)
  --help, -h             Mostra esta ajuda
`);
}

function parsePtNumber(raw) {
  if (raw === null || raw === undefined) return 0;
  const s = String(raw).trim();
  if (!s || s === '-' || s === '..' || s === '...' || s === 'X') return 0;
  let cleaned = s;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseBool(raw) {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'sim' || s === 's' || s === 'yes' || s === 'x';
}

function splitCsvLine(line, delimiter) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

async function readDelimitedCsv(filePath) {
  const raw = await fs.readFile(filePath, 'utf-8');
  const content = raw.replace(/^\uFEFF/, '');
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const delimiter = headerLine.includes(';') ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.trim().toLowerCase());

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (cols[c] ?? '').trim();
    }
    rows.push(obj);
  }
  return rows;
}

async function findLatestFile(dir, prefix, suffix) {
  try {
    const entries = await fs.readdir(dir);
    const matching = entries.filter((f) => f.startsWith(prefix) && f.endsWith(suffix));
    if (matching.length === 0) return '';
    const withStat = await Promise.all(
      matching.map(async (name) => {
        const full = path.join(dir, name);
        const st = await fs.stat(full);
        return { full, mtime: st.mtimeMs };
      })
    );
    withStat.sort((a, b) => b.mtime - a.mtime);
    return withStat[0].full;
  } catch {
    return '';
  }
}

async function loadRecortesFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let rawRows = [];
  if (ext === '.xlsx' || ext === '.xls') {
    const wb = XLSX.readFile(filePath);
    const firstSheet = wb.SheetNames[0];
    rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
  } else {
    rawRows = await readDelimitedCsv(filePath);
  }

  const map = new Map();
  for (const row of rawRows) {
    const norm = {};
    for (const [k, v] of Object.entries(row)) {
      norm[String(k).trim().toLowerCase()] = v;
    }
    const codeRaw =
      norm.codigo_ibge ?? norm.cd_mun ?? norm.geocodigo ?? norm.cod_ibge ?? norm.ibge ?? '';
    const codigo_ibge = String(codeRaw).replace(/\D/g, '').padStart(7, '0');
    if (codigo_ibge.length !== 7 || codigo_ibge === '0000000') continue;

    const findColValue = (keys, substring) => {
      for (const k of keys) {
        if (k in norm) return norm[k];
      }
      if (substring) {
        const matchKey = Object.keys(norm).find((k) => k.includes(substring));
        if (matchKey) return norm[matchKey];
      }
      return undefined;
    };

    const entry = {};
    const vNe = findColValue(['is_nordeste', 'nordeste'], 'nordeste');
    if (vNe !== undefined) entry.is_nordeste = parseBool(vNe);

    const vSud = findColValue(['is_sudene', 'sudene'], 'sudene');
    if (vSud !== undefined) entry.is_sudene = parseBool(vSud);

    const vSemi = findColValue(['is_semiarido', 'semiarido', 'semiárido'], 'semi');
    if (vSemi !== undefined) entry.is_semiarido = parseBool(vSemi);

    const vCaat = findColValue(['is_caatinga', 'caatinga'], 'caatinga');
    if (vCaat !== undefined) entry.is_caatinga = parseBool(vCaat);

    map.set(codigo_ibge, entry);
  }
  return map;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const outDir = path.join(ROOT_DIR, 'etl_pam', 'saida');
  const csvPath = opts.csvPath
    ? path.resolve(process.cwd(), opts.csvPath)
    : await findLatestFile(outDir, 'pam_municipal_consolidada_', '.csv');

  if (!csvPath) {
    console.error(
      'ERRO: Nenhum CSV encontrado. Rode primeiro o ETL Python ou informe --csv <caminho>.'
    );
    process.exit(1);
  }

  console.log(`\n[PAM -> PostgreSQL] Lendo CSV consolidado: ${csvPath}`);
  const t0 = Date.now();
  const csvRows = await readDelimitedCsv(csvPath);

  if (csvRows.length === 0) {
    console.error('ERRO: O arquivo CSV está vazio ou com cabeçalho inválido.');
    process.exit(1);
  }

  let recortesMap = null;
  let resolvedRecortesPath = '';
  if (opts.recortesPath) {
    resolvedRecortesPath = path.resolve(process.cwd(), opts.recortesPath);
  } else {
    // Auto-detecta a lista oficial em etl_pam/recortes/ se existir
    const defaultCandidates = [
      path.join(ROOT_DIR, 'etl_pam', 'recortes', 'recortes_municipios.csv'),
      path.join(ROOT_DIR, 'etl_pam', 'recortes', 'lista_municipios_area_de_interesse.xlsx'),
    ];
    for (const cand of defaultCandidates) {
      try {
        await fs.access(cand);
        resolvedRecortesPath = cand;
        break;
      } catch {
        // try next
      }
    }
  }

  if (resolvedRecortesPath) {
    recortesMap = await loadRecortesFile(resolvedRecortesPath);
    console.log(`[Recortes] Carregados ${recortesMap.size} municípios de: ${resolvedRecortesPath}`);
  }

  // Parse & deduplicate
  const muniMap = new Map();
  const pamRecords = [];
  const cropsSeen = new Map();
  const yearsSet = new Set();
  let skippedByYear = 0;
  let invalidRows = 0;

  for (const r of csvRows) {
    const ano = Number(r.ano);
    if (!Number.isInteger(ano) || ano < 1900) {
      invalidRows++;
      continue;
    }
    if (opts.onlyYears && !opts.onlyYears.has(ano)) {
      skippedByYear++;
      continue;
    }

    const cultura_id = String(r.cultura_id || '').trim();
    const codigo_ibge = String(r.codigo_ibge || '').replace(/\D/g, '').padStart(7, '0');
    if (!cultura_id || codigo_ibge.length !== 7 || codigo_ibge === '0000000') {
      invalidRows++;
      continue;
    }

    const codUf = codigo_ibge.slice(0, 2);
    const ufMeta = UF_INFO[codUf] ?? { uf: String(r.uf || 'NE').slice(0, 2).toUpperCase(), nome: String(r.uf || 'Brasil') };
    const isNordesteDefault = codUf.startsWith('2');
    const recOverride = recortesMap?.get(codigo_ibge);

    if (!muniMap.has(codigo_ibge)) {
      muniMap.set(codigo_ibge, {
        codigo_ibge,
        nome: String(r.municipio || codigo_ibge)
          .replace(/\s*(?:[-–]\s*[A-Z]{2}|\([A-Z]{2}\))\s*$/i, '')
          .trim(),
        uf: ufMeta.uf,
        nome_uf: ufMeta.nome,
        codigo_uf: codUf,
        is_nordeste: recOverride?.is_nordeste ?? isNordesteDefault,
        is_sudene: recOverride?.is_sudene ?? null,
        is_semiarido: recOverride?.is_semiarido ?? null,
        is_caatinga: recOverride?.is_caatinga ?? null,
      });
    }

    const producao_t = parsePtNumber(r.quantidade_produzida);
    const valorMilReais = parsePtNumber(r.valor_producao_mil_reais);
    const valor_brl = Math.round(valorMilReais * 1000 * 100) / 100;
    const area_plantada_ha = parsePtNumber(r.area_plantada_ou_destinada_ha);
    const area_colhida_ha = parsePtNumber(r.area_colhida_ha);
    const rawYield = parsePtNumber(r.rendimento_medio ?? r.rendimento_medio_kg_ha);
    const rendimento_kg_ha =
      rawYield > 0
        ? Math.round(rawYield)
        : area_colhida_ha > 0 && producao_t > 0
          ? Math.round((producao_t * 1000) / area_colhida_ha)
          : 0;

    pamRecords.push({
      cultura_id,
      codigo_ibge,
      ano,
      producao_t,
      valor_brl,
      area_plantada_ha,
      area_colhida_ha,
      rendimento_kg_ha,
    });

    yearsSet.add(ano);
    if (!cropsSeen.has(cultura_id)) {
      const unitQ = String(r.unidade_quantidade || '').toLowerCase().includes('fruto')
        ? 'mil_frutos'
        : 'toneladas';
      cropsSeen.set(cultura_id, {
        id: cultura_id,
        nome: String(r.cultura_nome || cultura_id).trim(),
        categoria: String(r.categoria || 'temporaria').trim() === 'permanente' ? 'permanente' : 'temporaria',
        unidade_quantidade: unitQ,
        unidade_rendimento: unitQ === 'mil_frutos' ? 'frutos/ha' : 'kg/ha',
      });
    }
  }

  const yearsSorted = Array.from(yearsSet).sort((a, b) => a - b);
  const munis = Array.from(muniMap.values());
  const nordesteMunisCount = munis.filter((m) => m.is_nordeste).length;
  const sudeneMunisCount = munis.filter((m) => m.is_sudene).length;
  const semiaridoMunisCount = munis.filter((m) => m.is_semiarido).length;
  const caatingaMunisCount = munis.filter((m) => m.is_caatinga).length;

  console.log('\n================= RESUMO DA LEITURA =================');
  console.log(`  Linhas válidas (pam_municipal) : ${pamRecords.length.toLocaleString('pt-BR')}`);
  console.log(`  Municípios únicos              : ${munis.length.toLocaleString('pt-BR')} (NE=${nordesteMunisCount}, Sudene=${sudeneMunisCount}, Semiárido=${semiaridoMunisCount}, Caatinga=${caatingaMunisCount})`);
  console.log(`  Culturas únicas (cultura_id)   : ${cropsSeen.size}`);
  console.log(`  Anos no arquivo                : ${yearsSorted.join(', ')}`);
  if (skippedByYear > 0) console.log(`  Ignoradas por --only-years     : ${skippedByYear.toLocaleString('pt-BR')}`);
  if (invalidRows > 0) console.log(`  Linhas inválidas descartadas   : ${invalidRows.toLocaleString('pt-BR')}`);
  console.log(`  Recortes Sudene/Sem./Caatinga  : ${recortesMap ? 'Aplicando do arquivo --recortes' : 'Preservando valores já existentes no banco'}`);
  console.log(`  Tempo de leitura/validação     : ${((Date.now() - t0) / 1000).toFixed(2)}s`);
  console.log('=====================================================');

  // Optional Top 10 seed list
  let top10Seed = [];
  if (opts.seedTop10) {
    const rankingPath = opts.rankingPath
      ? path.resolve(process.cwd(), opts.rankingPath)
      : await findLatestFile(outDir, 'ranking_nordeste_top10_', '.csv');
    if (rankingPath) {
      const rankRows = await readDelimitedCsv(rankingPath);
      top10Seed = rankRows.map((rr, idx) => {
        const unitQ = String(rr.unidade_quantidade || '').toLowerCase().includes('fruto')
          ? 'mil_frutos'
          : 'toneladas';
        return {
          id: String(rr.cultura_id).trim(),
          nome: String(rr.cultura_nome).trim(),
          categoria: String(rr.categoria).trim() === 'permanente' ? 'permanente' : 'temporaria',
          ranking: Number(rr.ranking_ne_qtd) || idx + 1,
          cor_hex: DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
          unidade_quantidade: unitQ,
          unidade_rendimento: unitQ === 'mil_frutos' ? 'frutos/ha' : 'kg/ha',
        };
      });
      console.log(`  Seed Top 10 (--seed-top10)     : ${top10Seed.length} culturas (de ${path.basename(rankingPath)})`);
    } else {
      console.warn('  [AVISO] --seed-top10 informado, mas nenhum ranking_nordeste_top10_*.csv foi encontrado.');
    }
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (opts.dryRun) {
    console.log('\n[MODO SIMULAÇÃO --dry-run] Nenhuma alteração foi gravada no PostgreSQL.');
    if (databaseUrl) {
      const pool = new pg.Pool({ connectionString: databaseUrl });
      try {
        const res = await pool.query(
          `SELECT ano, COUNT(*)::integer AS total FROM pam_municipal WHERE ano = ANY($1::int[]) GROUP BY ano ORDER BY ano`,
          [yearsSorted]
        );
        console.log('  Situação atual no PostgreSQL para os anos deste CSV:');
        if (res.rows.length === 0) {
          console.log('    (Nenhum registro desses anos ainda existe em pam_municipal — tudo será inserido novo.)');
        } else {
          for (const row of res.rows) {
            console.log(`    Ano ${row.ano}: ${Number(row.total).toLocaleString('pt-BR')} registros já existentes (serão atualizados via UPSERT)`);
          }
        }
      } catch (err) {
        console.log(`  (Não foi possível consultar o banco na simulação: ${err.message})`);
      } finally {
        await pool.end();
      }
    } else {
      console.log('  Dica: configure DATABASE_URL no arquivo .env para testar a conexão e gravar no PostgreSQL.');
    }
    return;
  }

  if (!databaseUrl) {
    console.error('\nERRO: Variável DATABASE_URL não encontrada no arquivo .env.');
    console.error('Copie .env.example para .env e informe a URL do seu PostgreSQL.');
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    // 1. Ensure schema & idempotent migrations
    const schemaSql = await fs.readFile(path.join(ROOT_DIR, 'database', 'schema.sql'), 'utf-8');
    await client.query(schemaSql);

    await client.query('BEGIN');

    // 2. Batch UPSERT municipios (preserving existing recortes unless --recortes is given)
    const muniBatchSize = opts.batchSize;
    for (let i = 0; i < munis.length; i += muniBatchSize) {
      const chunk = munis.slice(i, i + muniBatchSize);
      await client.query(
        `INSERT INTO municipios (
           codigo_ibge, nome, uf, nome_uf, codigo_uf,
           is_nordeste, is_sudene, is_semiarido, is_caatinga
         )
         SELECT
           u.codigo_ibge, u.nome, u.uf, u.nome_uf, u.codigo_uf,
           u.is_nordeste,
           COALESCE(u.is_sudene, FALSE),
           COALESCE(u.is_semiarido, FALSE),
           COALESCE(u.is_caatinga, FALSE)
         FROM UNNEST(
           $1::char(7)[], $2::text[], $3::char(2)[], $4::text[], $5::char(2)[],
           $6::boolean[], $7::boolean[], $8::boolean[], $9::boolean[]
         ) AS u(
           codigo_ibge, nome, uf, nome_uf, codigo_uf,
           is_nordeste, is_sudene, is_semiarido, is_caatinga
         )
         ON CONFLICT (codigo_ibge) DO UPDATE SET
           nome = EXCLUDED.nome,
           uf = EXCLUDED.uf,
           nome_uf = EXCLUDED.nome_uf,
           codigo_uf = EXCLUDED.codigo_uf,
           is_nordeste = EXCLUDED.is_nordeste,
           is_sudene = CASE WHEN $10::boolean THEN EXCLUDED.is_sudene ELSE municipios.is_sudene END,
           is_semiarido = CASE WHEN $10::boolean THEN EXCLUDED.is_semiarido ELSE municipios.is_semiarido END,
           is_caatinga = CASE WHEN $10::boolean THEN EXCLUDED.is_caatinga ELSE municipios.is_caatinga END`,
        [
          chunk.map((m) => m.codigo_ibge),
          chunk.map((m) => m.nome),
          chunk.map((m) => m.uf),
          chunk.map((m) => m.nome_uf),
          chunk.map((m) => m.codigo_uf),
          chunk.map((m) => m.is_nordeste),
          chunk.map((m) => m.is_sudene),
          chunk.map((m) => m.is_semiarido),
          chunk.map((m) => m.is_caatinga),
          Boolean(recortesMap),
        ]
      );
    }
    console.log(`\n[1/3] Municípios sincronizados: ${munis.length.toLocaleString('pt-BR')}`);

    // 3. Batch UPSERT pam_municipal
    const tUpload = Date.now();
    for (let i = 0; i < pamRecords.length; i += opts.batchSize) {
      const chunk = pamRecords.slice(i, i + opts.batchSize);
      await client.query(
        `INSERT INTO pam_municipal (
           cultura_id, codigo_ibge, ano,
           producao_t, valor_brl, area_plantada_ha, area_colhida_ha, rendimento_kg_ha
         )
         SELECT *
         FROM UNNEST(
           $1::text[], $2::char(7)[], $3::int[],
           $4::double precision[], $5::double precision[],
           $6::double precision[], $7::double precision[], $8::int[]
         )
         ON CONFLICT (cultura_id, codigo_ibge, ano) DO UPDATE SET
           producao_t = EXCLUDED.producao_t,
           valor_brl = EXCLUDED.valor_brl,
           area_plantada_ha = EXCLUDED.area_plantada_ha,
           area_colhida_ha = EXCLUDED.area_colhida_ha,
           rendimento_kg_ha = EXCLUDED.rendimento_kg_ha`,
        [
          chunk.map((p) => p.cultura_id),
          chunk.map((p) => p.codigo_ibge),
          chunk.map((p) => p.ano),
          chunk.map((p) => p.producao_t),
          chunk.map((p) => p.valor_brl),
          chunk.map((p) => p.area_plantada_ha),
          chunk.map((p) => p.area_colhida_ha),
          chunk.map((p) => p.rendimento_kg_ha),
        ]
      );

      const done = Math.min(i + chunk.length, pamRecords.length);
      if (done === pamRecords.length || done % (opts.batchSize * 10) === 0) {
        const pct = ((done / pamRecords.length) * 100).toFixed(1);
        console.log(`  [2/3] pam_municipal: ${done.toLocaleString('pt-BR')}/${pamRecords.length.toLocaleString('pt-BR')} (${pct}%)`);
      }
    }
    console.log(`  Carga em pam_municipal concluída em ${((Date.now() - tUpload) / 1000).toFixed(2)}s`);

    // 4. Optional seed of missing Top 10 cards in `culturas` (ON CONFLICT DO NOTHING)
    if (top10Seed.length > 0) {
      let inserted = 0;
      for (const c of top10Seed) {
        const res = await client.query(
          `INSERT INTO culturas (
             id, nome, categoria, ranking, cor_hex, imagem_url, texto_hover,
             nome_cientifico, caracteristicas, unidade_quantidade, unidade_rendimento,
             fonte_cultura_id, atualizado_em
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$1,NOW())
           ON CONFLICT (id) DO NOTHING`,
          [
            c.id,
            c.nome,
            c.categoria,
            c.ranking,
            c.cor_hex,
            DEFAULT_IMG,
            `Destaque produtivo de **${c.nome}** no Nordeste segundo a PAM/IBGE.`,
            '',
            'Ficha técnica pronta para edição no Gerenciador de Culturas.',
            c.unidade_quantidade,
            c.unidade_rendimento,
          ]
        );
        inserted += res.rowCount ?? 0;
      }
      console.log(`[3/3] Seed Top 10 em "culturas": ${inserted} novas inseridas (culturas já existentes foram preservadas).`);
    } else {
      console.log('[3/3] Tabela "culturas" e layouts CMS preservados intactos (use --seed-top10 se quiser criar cards iniciais).');
    }

    await client.query('COMMIT');
    console.log(`\nSUCESSO! Transação confirmada no PostgreSQL em ${((Date.now() - t0) / 1000).toFixed(2)}s.\n`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('\nERRO na carga PostgreSQL (ROLLBACK executado — base intacta):', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
