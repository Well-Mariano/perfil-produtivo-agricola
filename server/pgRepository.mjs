import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT_DIR } from '../scripts/loadEnv.mjs';

const AREAS = ['nordeste', 'sudene', 'semiarido', 'caatinga'];

export async function ensurePgSchema(pool) {
  const schemaPath = path.join(ROOT_DIR, 'database', 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf-8');
  await pool.query(sql);
}

export async function listAvailableDbCrops(pool) {
  const res = await pool.query(`
    WITH combined AS (
      SELECT cultura_id, ano, codigo_ibge FROM pam_municipal
      UNION ALL
      SELECT cultura_id, ano, uf AS codigo_ibge FROM pam_estadual_extra
    )
    SELECT
      cultura_id AS id,
      MIN(ano) AS min_year,
      MAX(ano) AS max_year,
      COUNT(DISTINCT ano)::integer AS years_count,
      COUNT(DISTINCT codigo_ibge)::integer AS records_count
    FROM combined
    GROUP BY cultura_id
    ORDER BY cultura_id
  `);

  return res.rows.map((r) => ({
    id: String(r.id).trim(),
    minYear: Number(r.min_year),
    maxYear: Number(r.max_year),
    yearsCount: Number(r.years_count),
    recordsCount: Number(r.records_count),
  }));
}

export async function readSiteContentFromPg(pool) {
  const [culturasRes, recortesRes, estRes, muniRes, cmsRes] = await Promise.all([
    pool.query(`SELECT * FROM culturas ORDER BY categoria, ranking, nome`),
    pool.query(`SELECT * FROM vw_pam_recortes ORDER BY cultura_id, ano`),
    pool.query(`SELECT * FROM vw_pam_estadual ORDER BY cultura_id, ano, producao_t DESC`),
    pool.query(
      `SELECT p.*, m.nome AS municipio_nome, m.uf, m.lat, m.lng,
              m.is_nordeste, m.is_sudene, m.is_semiarido, m.is_caatinga
         FROM pam_municipal p
         JOIN municipios m ON m.codigo_ibge = p.codigo_ibge
        ORDER BY p.cultura_id, p.ano, p.producao_t DESC`
    ),
    pool.query(`SELECT chave, dados_json, atualizado_em FROM cms_conteudo`),
  ]);

  const cmsMap = new Map(cmsRes.rows.map((r) => [r.chave, r.dados_json]));

  const yearsSet = new Set();
  for (const r of recortesRes.rows) yearsSet.add(Number(r.ano));
  for (const r of estRes.rows) yearsSet.add(Number(r.ano));
  const availableYears = Array.from(yearsSet).sort((a, b) => a - b);
  const defaultYear = availableYears[availableYears.length - 1] ?? 2024;

  // Group records by cultura_id for O(1) lookup
  const recortesByCrop = new Map();
  for (const row of recortesRes.rows) {
    if (!recortesByCrop.has(row.cultura_id)) recortesByCrop.set(row.cultura_id, []);
    recortesByCrop.get(row.cultura_id).push(row);
  }

  const estByCrop = new Map();
  for (const row of estRes.rows) {
    if (!estByCrop.has(row.cultura_id)) estByCrop.set(row.cultura_id, []);
    estByCrop.get(row.cultura_id).push(row);
  }

  const muniByCrop = new Map();
  for (const row of muniRes.rows) {
    if (!muniByCrop.has(row.cultura_id)) muniByCrop.set(row.cultura_id, []);
    muniByCrop.get(row.cultura_id).push(row);
  }

  const crops = culturasRes.rows.map((c) => {
    const dataKey = String(
      c.fonte_cultura_id || c.mapeamento_json?.sourceCropValue || c.id || ''
    ).trim();

    const areaStats = {};
    for (const a of AREAS) areaStats[a] = {};

    for (const r of recortesByCrop.get(dataKey) ?? []) {
      const a = String(r.recorte);
      if (!areaStats[a]) areaStats[a] = {};
      areaStats[a][Number(r.ano)] = {
        year: Number(r.ano),
        productionTons: Math.round(Number(r.producao_t ?? 0)),
        yieldKgHa: Math.round(Number(r.rendimento_kg_ha ?? 0)),
        productionValueBRL: Math.round(Number(r.valor_brl ?? 0)),
        plantedAreaHa: Math.round(Number(r.area_plantada_ha ?? 0)),
        harvestedAreaHa: Math.round(Number(r.area_colhida_ha ?? 0)),
        nationalSharePct: Number(r.representatividade_nacional_pct ?? 0),
        nationalProductionTons: Math.round(Number(r.nacional_producao_t ?? 0)),
        nationalYieldKgHa: Math.round(Number(r.nacional_rendimento_kg_ha ?? 0)),
        nationalValueBRL: Math.round(Number(r.nacional_valor_brl ?? 0)),
      };
    }

    // Ensure every (area, year) has a safe entry even if empty
    for (const a of AREAS) {
      for (const y of availableYears) {
        if (!areaStats[a][y]) {
          areaStats[a][y] = {
            year: y,
            productionTons: 0,
            yieldKgHa: 0,
            productionValueBRL: 0,
            plantedAreaHa: 0,
            harvestedAreaHa: 0,
            nationalSharePct: 0,
            nationalProductionTons: 0,
            nationalYieldKgHa: 0,
            nationalValueBRL: 0,
          };
        }
      }
    }

    const stateStats = (estByCrop.get(dataKey) ?? []).map((s) => ({
      uf: String(s.uf).trim(),
      ufName: String(s.nome_uf).trim(),
      ibgeCode: String(s.codigo_uf).trim(),
      year: Number(s.ano),
      productionTons: Math.round(Number(s.producao_t ?? 0)),
      yieldKgHa: Math.round(Number(s.rendimento_kg_ha ?? 0)),
      productionValueBRL: Math.round(Number(s.valor_brl ?? 0)),
      plantedAreaHa: Math.round(Number(s.area_plantada_ha ?? 0)),
      harvestedAreaHa: Math.round(Number(s.area_colhida_ha ?? 0)),
    }));

    const municipalityStats = (muniByCrop.get(dataKey) ?? []).map((m) => {
      const areas = [];
      if (m.is_nordeste) areas.push('nordeste');
      if (m.is_sudene) areas.push('sudene');
      if (m.is_semiarido) areas.push('semiarido');
      if (m.is_caatinga) areas.push('caatinga');
      return {
        ibgeCode: String(m.codigo_ibge).trim(),
        name: String(m.municipio_nome).trim(),
        uf: String(m.uf).trim(),
        year: Number(m.ano),
        areas,
        productionTons: Math.round(Number(m.producao_t ?? 0)),
        yieldKgHa: Math.round(Number(m.rendimento_kg_ha ?? 0)),
        productionValueBRL: Math.round(Number(m.valor_brl ?? 0)),
        plantedAreaHa: Math.round(Number(m.area_plantada_ha ?? 0)),
        harvestedAreaHa: Math.round(Number(m.area_colhida_ha ?? 0)),
        lat: Number(m.lat ?? -9.5),
        lng: Number(m.lng ?? -40.0),
      };
    });

    return {
      id: c.id,
      rank: Number(c.ranking),
      name: c.nome,
      category: c.categoria,
      imageUrl: c.imagem_url,
      hoverText: c.texto_hover,
      scientificName: c.nome_cientifico,
      characteristics: c.caracteristicas,
      accentColor: c.cor_hex,
      quantityUnit: c.unidade_quantidade || 'toneladas',
      yieldUnit: c.unidade_rendimento || 'kg/ha',
      enableComparativo: c.habilitar_comparativo ?? true,
      comparativoDisabledReason: c.motivo_sem_comparativo || '',
      sourceCropId: dataKey || c.id,
      dataMapping: c.mapeamento_json && Object.keys(c.mapeamento_json).length > 0 ? c.mapeamento_json : undefined,
      areaStats,
      stateStats,
      municipalityStats,
    };
  });

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    defaultYear,
    availableYears: availableYears.length > 0 ? availableYears : [2024],
    homeLayout: cmsMap.get('home') ?? null,
    dashboardLayout: cmsMap.get('painel') ?? null,
    crops,
  };
}

export async function saveCmsAndCropsToPg(pool, payload) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (payload.homeLayout) {
      await client.query(
        `INSERT INTO cms_conteudo (chave, dados_json, atualizado_em)
         VALUES ('home', $1::jsonb, NOW())
         ON CONFLICT (chave) DO UPDATE SET dados_json = EXCLUDED.dados_json, atualizado_em = NOW()`,
        [JSON.stringify(payload.homeLayout)]
      );
    }

    if (payload.dashboardLayout) {
      await client.query(
        `INSERT INTO cms_conteudo (chave, dados_json, atualizado_em)
         VALUES ('painel', $1::jsonb, NOW())
         ON CONFLICT (chave) DO UPDATE SET dados_json = EXCLUDED.dados_json, atualizado_em = NOW()`,
        [JSON.stringify(payload.dashboardLayout)]
      );
    }

    if (Array.isArray(payload.crops)) {
      const keepIds = payload.crops.map((c) => c.id);
      if (keepIds.length > 0) {
        await client.query(`DELETE FROM culturas WHERE NOT (id = ANY($1::text[]))`, [keepIds]);
      }

      for (const c of payload.crops) {
        const sourceCropId = String(c.sourceCropId || c.dataMapping?.sourceCropValue || c.id || '').trim();
        await client.query(
          `INSERT INTO culturas (
             id, nome, categoria, ranking, cor_hex, imagem_url, texto_hover, nome_cientifico, caracteristicas,
             unidade_quantidade, unidade_rendimento, habilitar_comparativo, motivo_sem_comparativo, fonte_cultura_id, mapeamento_json, atualizado_em
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,NOW())
           ON CONFLICT (id) DO UPDATE SET
             nome = EXCLUDED.nome,
             categoria = EXCLUDED.categoria,
             ranking = EXCLUDED.ranking,
             cor_hex = EXCLUDED.cor_hex,
             imagem_url = EXCLUDED.imagem_url,
             texto_hover = EXCLUDED.texto_hover,
             nome_cientifico = EXCLUDED.nome_cientifico,
             caracteristicas = EXCLUDED.caracteristicas,
             unidade_quantidade = EXCLUDED.unidade_quantidade,
             unidade_rendimento = EXCLUDED.unidade_rendimento,
             habilitar_comparativo = EXCLUDED.habilitar_comparativo,
             motivo_sem_comparativo = EXCLUDED.motivo_sem_comparativo,
             fonte_cultura_id = EXCLUDED.fonte_cultura_id,
             mapeamento_json = EXCLUDED.mapeamento_json,
             atualizado_em = NOW()`,
          [
            c.id,
            c.name,
            c.category,
            c.rank ?? 99,
            c.accentColor ?? '#9A8C38',
            c.imageUrl ?? '',
            c.hoverText ?? '',
            c.scientificName ?? '',
            c.characteristics ?? '',
            c.quantityUnit ?? 'toneladas',
            c.yieldUnit ?? 'kg/ha',
            c.enableComparativo ?? true,
            c.comparativoDisabledReason ?? '',
            sourceCropId,
            JSON.stringify(c.dataMapping ?? {}),
          ]
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
