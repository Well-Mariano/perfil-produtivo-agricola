#!/usr/bin/env node
/**
 * Atualizador Rápido de Recortes Territoriais no PostgreSQL (Sudene / Semiárido / Caatinga / Nordeste)
 * ----------------------------------------------------------------------------------------------------
 * Lê `etl_pam/recortes/recortes_municipios.csv` ou `etl_pam/recortes/lista_municipios_area_de_interesse.xlsx`
 * (ou um arquivo passado por parâmetro) e atualiza a tabela `municipios` em < 1 segundo,
 * sem precisar reimportar a tabela `pam_municipal`.
 *
 * Também reaplica `database/schema.sql` (atualizando as views com ROUND oficial do IBGE).
 *
 * Uso:
 *   npm run db:recortes
 *   npm run db:recortes -- ./etl_pam/recortes/lista_municipios_area_de_interesse.xlsx
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import XLSX from 'xlsx';
import { loadEnvFile, ROOT_DIR } from './loadEnv.mjs';

loadEnvFile();

const UF_INFO = {
  '11': { uf: 'RO', nome: 'Rondônia' }, '12': { uf: 'AC', nome: 'Acre' },
  '13': { uf: 'AM', nome: 'Amazonas' }, '14': { uf: 'RR', nome: 'Roraima' },
  '15': { uf: 'PA', nome: 'Pará' }, '16': { uf: 'AP', nome: 'Amapá' },
  '17': { uf: 'TO', nome: 'Tocantins' }, '21': { uf: 'MA', nome: 'Maranhão' },
  '22': { uf: 'PI', nome: 'Piauí' }, '23': { uf: 'CE', nome: 'Ceará' },
  '24': { uf: 'RN', nome: 'Rio Grande do Norte' }, '25': { uf: 'PB', nome: 'Paraíba' },
  '26': { uf: 'PE', nome: 'Pernambuco' }, '27': { uf: 'AL', nome: 'Alagoas' },
  '28': { uf: 'SE', nome: 'Sergipe' }, '29': { uf: 'BA', nome: 'Bahia' },
  '31': { uf: 'MG', nome: 'Minas Gerais' }, '32': { uf: 'ES', nome: 'Espírito Santo' },
  '33': { uf: 'RJ', nome: 'Rio de Janeiro' }, '35': { uf: 'SP', nome: 'São Paulo' },
  '41': { uf: 'PR', nome: 'Paraná' }, '42': { uf: 'SC', nome: 'Santa Catarina' },
  '43': { uf: 'RS', nome: 'Rio Grande do Sul' }, '50': { uf: 'MS', nome: 'Mato Grosso do Sul' },
  '51': { uf: 'MT', nome: 'Mato Grosso' }, '52': { uf: 'GO', nome: 'Goiás' },
  '53': { uf: 'DF', nome: 'Distrito Federal' },
};

function parseBool(raw) {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'sim' || s === 's' || s === 'yes' || s === 'x';
}

async function readRows(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.xlsx' || ext === '.xls') {
    const wb = XLSX.readFile(filePath);
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  }
  const raw = (await fs.readFile(filePath, 'utf-8')).replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const delim = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(delim).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(delim);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (cols[i] ?? '').trim();
    });
    return obj;
  });
}

async function main() {
  const argPath = process.argv.slice(2).find((a) => !a.startsWith('-'));
  const dryRun = process.argv.includes('--dry-run');

  let filePath = argPath ? path.resolve(process.cwd(), argPath) : '';
  if (!filePath) {
    for (const cand of [
      path.join(ROOT_DIR, 'etl_pam', 'recortes', 'recortes_municipios.csv'),
      path.join(ROOT_DIR, 'etl_pam', 'recortes', 'lista_municipios_area_de_interesse.xlsx'),
    ]) {
      try {
        await fs.access(cand);
        filePath = cand;
        break;
      } catch {
        // try next
      }
    }
  }

  if (!filePath) {
    console.error('ERRO: Nenhum arquivo de recortes encontrado em etl_pam/recortes/.');
    process.exit(1);
  }

  const rawRows = await readRows(filePath);
  const munis = [];
  const seen = new Set();

  for (const r of rawRows) {
    const norm = {};
    for (const [k, v] of Object.entries(r)) {
      norm[String(k).trim().toLowerCase()] = v;
    }
    const codeRaw = norm.codigo_ibge ?? norm.cd_mun ?? norm.geocodigo ?? norm.cod_ibge ?? '';
    const codigo_ibge = String(codeRaw).replace(/\D/g, '').padStart(7, '0');
    if (codigo_ibge.length !== 7 || codigo_ibge === '0000000' || seen.has(codigo_ibge)) continue;
    seen.add(codigo_ibge);

    const findCol = (sub) => {
      const k = Object.keys(norm).find((key) => key.includes(sub));
      return k ? parseBool(norm[k]) : false;
    };

    const codUf = codigo_ibge.slice(0, 2);
    const ufMeta = UF_INFO[codUf] ?? { uf: String(norm.uf || 'NE').slice(0, 2).toUpperCase(), nome: 'Brasil' };

    munis.push({
      codigo_ibge,
      nome: String(norm.municipio ?? norm.nome ?? codigo_ibge)
        .replace(/\s*(?:[-–]\s*[A-Z]{2}|\([A-Z]{2}\))\s*$/i, '')
        .trim(),
      uf: ufMeta.uf,
      nome_uf: ufMeta.nome,
      codigo_uf: codUf,
      is_nordeste: findCol('nordeste'),
      is_sudene: findCol('sudene'),
      is_semiarido: findCol('semi'),
      is_caatinga: findCol('caatinga'),
    });
  }

  const totals = {
    total: munis.length,
    nordeste: munis.filter((m) => m.is_nordeste).length,
    sudene: munis.filter((m) => m.is_sudene).length,
    semiarido: munis.filter((m) => m.is_semiarido).length,
    caatinga: munis.filter((m) => m.is_caatinga).length,
  };

  console.log(`\n[Recortes -> PostgreSQL] Arquivo: ${filePath}`);
  console.log(
    `  Total=${totals.total} | Nordeste=${totals.nordeste} | Sudene=${totals.sudene} | Semiárido=${totals.semiarido} | Caatinga=${totals.caatinga}`
  );

  if (dryRun) {
    console.log('[--dry-run] Simulação concluída sem alterar o banco.');
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('ERRO: DATABASE_URL não encontrada no .env.');
    process.exit(1);
  }

  const pool = new pg.Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  try {
    const schemaSql = await fs.readFile(path.join(ROOT_DIR, 'database', 'schema.sql'), 'utf-8');
    await client.query(schemaSql);
    await client.query('BEGIN');

    for (let i = 0; i < munis.length; i += 2500) {
      const chunk = munis.slice(i, i + 2500);
      await client.query(
        `INSERT INTO municipios (
           codigo_ibge, nome, uf, nome_uf, codigo_uf,
           is_nordeste, is_sudene, is_semiarido, is_caatinga
         )
         SELECT * FROM UNNEST(
           $1::char(7)[], $2::text[], $3::char(2)[], $4::text[], $5::char(2)[],
           $6::boolean[], $7::boolean[], $8::boolean[], $9::boolean[]
         )
         ON CONFLICT (codigo_ibge) DO UPDATE SET
           nome = EXCLUDED.nome,
           uf = EXCLUDED.uf,
           nome_uf = EXCLUDED.nome_uf,
           codigo_uf = EXCLUDED.codigo_uf,
           is_nordeste = EXCLUDED.is_nordeste,
           is_sudene = EXCLUDED.is_sudene,
           is_semiarido = EXCLUDED.is_semiarido,
           is_caatinga = EXCLUDED.is_caatinga`,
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
        ]
      );
    }

    await client.query('COMMIT');
    console.log('SUCESSO! Recortes territoriais e views (com arredondamento IBGE) atualizados no PostgreSQL!\n');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('ERRO ao atualizar recortes:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
