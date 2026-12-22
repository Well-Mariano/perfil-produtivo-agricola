import path from 'node:path';
import fs from 'node:fs/promises';
import pg from 'pg';
import { loadEnvFile, ROOT_DIR } from './loadEnv.mjs';
import { parsePamExcelWorkbook } from './excelParser.mjs';

loadEnvFile();

const fileArg = process.argv[2];
if (!fileArg) {
  console.error('Uso: npm run db:import -- ./caminho/planilha_pam.xlsx');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('ERRO: Variável DATABASE_URL não encontrada no arquivo .env');
  process.exit(1);
}

const excelPath = path.resolve(process.cwd(), fileArg);
console.log(`Lendo planilha: ${excelPath}`);
const { culturas, municipios, pamMunicipal, pamEstadualExtra } = parsePamExcelWorkbook(excelPath);

console.log(
  `Encontrados: ${culturas.length} culturas, ${municipios.length} municípios, ${pamMunicipal.length} registros PAM municipais e ${pamEstadualExtra.length} estaduais extras.`
);

const pool = new pg.Pool({ connectionString: databaseUrl });

async function run() {
  const client = await pool.connect();
  try {
    // Ensure schema is installed
    const schemaSql = await fs.readFile(path.join(ROOT_DIR, 'database', 'schema.sql'), 'utf-8');
    await client.query(schemaSql);

    await client.query('BEGIN');

    for (const c of culturas) {
      await client.query(
        `INSERT INTO culturas (id, nome, categoria, ranking, cor_hex, imagem_url, texto_hover, nome_cientifico, caracteristicas, fonte_cultura_id, atualizado_em)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$1,NOW())
         ON CONFLICT (id) DO UPDATE SET
           nome = EXCLUDED.nome,
           categoria = EXCLUDED.categoria,
           ranking = EXCLUDED.ranking,
           cor_hex = EXCLUDED.cor_hex,
           imagem_url = CASE WHEN EXCLUDED.imagem_url <> '' THEN EXCLUDED.imagem_url ELSE culturas.imagem_url END,
           texto_hover = CASE WHEN EXCLUDED.texto_hover <> '' THEN EXCLUDED.texto_hover ELSE culturas.texto_hover END,
           nome_cientifico = CASE WHEN EXCLUDED.nome_cientifico <> '' THEN EXCLUDED.nome_cientifico ELSE culturas.nome_cientifico END,
           caracteristicas = CASE WHEN EXCLUDED.caracteristicas <> '' THEN EXCLUDED.caracteristicas ELSE culturas.caracteristicas END,
           fonte_cultura_id = CASE WHEN culturas.fonte_cultura_id = '' THEN EXCLUDED.fonte_cultura_id ELSE culturas.fonte_cultura_id END,
           atualizado_em = NOW()`,
        [c.id, c.nome, c.categoria, c.ranking, c.cor_hex, c.imagem_url, c.texto_hover, c.nome_cientifico, c.caracteristicas]
      );
    }

    for (const m of municipios) {
      await client.query(
        `INSERT INTO municipios (codigo_ibge, nome, uf, nome_uf, codigo_uf, lat, lng, is_nordeste, is_sudene, is_semiarido, is_caatinga)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (codigo_ibge) DO UPDATE SET
           nome = EXCLUDED.nome,
           uf = EXCLUDED.uf,
           nome_uf = EXCLUDED.nome_uf,
           codigo_uf = EXCLUDED.codigo_uf,
           lat = COALESCE(EXCLUDED.lat, municipios.lat),
           lng = COALESCE(EXCLUDED.lng, municipios.lng),
           is_nordeste = EXCLUDED.is_nordeste,
           is_sudene = EXCLUDED.is_sudene,
           is_semiarido = EXCLUDED.is_semiarido,
           is_caatinga = EXCLUDED.is_caatinga`,
        [m.codigo_ibge, m.nome, m.uf, m.nome_uf, m.codigo_uf, m.lat, m.lng, m.is_nordeste, m.is_sudene, m.is_semiarido, m.is_caatinga]
      );
    }

    for (const p of pamMunicipal) {
      await client.query(
        `INSERT INTO pam_municipal (cultura_id, codigo_ibge, ano, producao_t, valor_brl, area_plantada_ha, area_colhida_ha, rendimento_kg_ha)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (cultura_id, codigo_ibge, ano) DO UPDATE SET
           producao_t = EXCLUDED.producao_t,
           valor_brl = EXCLUDED.valor_brl,
           area_plantada_ha = EXCLUDED.area_plantada_ha,
           area_colhida_ha = EXCLUDED.area_colhida_ha,
           rendimento_kg_ha = EXCLUDED.rendimento_kg_ha`,
        [p.cultura_id, p.codigo_ibge, p.ano, p.producao_t, p.valor_brl, p.area_plantada_ha, p.area_colhida_ha, p.rendimento_kg_ha]
      );
    }

    for (const e of pamEstadualExtra) {
      await client.query(
        `INSERT INTO pam_estadual_extra (cultura_id, uf, nome_uf, codigo_uf, ano, producao_t, valor_brl, area_plantada_ha, area_colhida_ha, rendimento_kg_ha)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (cultura_id, uf, ano) DO UPDATE SET
           producao_t = EXCLUDED.producao_t,
           valor_brl = EXCLUDED.valor_brl,
           area_plantada_ha = EXCLUDED.area_plantada_ha,
           area_colhida_ha = EXCLUDED.area_colhida_ha,
           rendimento_kg_ha = EXCLUDED.rendimento_kg_ha`,
        [e.cultura_id, e.uf, e.nome_uf, e.codigo_uf, e.ano, e.producao_t, e.valor_brl, e.area_plantada_ha, e.area_colhida_ha, e.rendimento_kg_ha]
      );
    }

    await client.query('COMMIT');
    console.log('Importação concluída no PostgreSQL com sucesso!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erro ao importar para o PostgreSQL:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
