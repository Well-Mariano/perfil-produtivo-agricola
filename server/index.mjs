import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { loadEnvFile, ROOT_DIR } from '../scripts/loadEnv.mjs';
import {
  ensurePgSchema,
  listAvailableDbCrops,
  readSiteContentFromPg,
  saveCmsAndCropsToPg,
} from './pgRepository.mjs';
import {
  getGeoStatus,
  processBoundaryUpload,
  processRecortesListUpload,
  syncBaseMeshesFromIbge,
} from './geoManager.mjs';

loadEnvFile();

const DATA_FILE = path.join(ROOT_DIR, 'public', 'data', 'conteudo.json');
const PORT = Number(process.env.PORT ?? 4001);
const DATABASE_URL = process.env.DATABASE_URL ?? '';
const MAX_BODY_BYTES = 80 * 1024 * 1024; // 80 MB (suporta shapefiles .zip grandes em base64)

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Arquivo muito grande (limite de 55 MB por envio).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const pool = DATABASE_URL ? new pg.Pool({ connectionString: DATABASE_URL }) : null;

async function init() {
  if (pool) {
    try {
      await ensurePgSchema(pool);
      console.log('[Data Nordeste API] Conectado ao PostgreSQL com sucesso.');
    } catch (err) {
      console.error('[Data Nordeste API] Erro ao inicializar schema no PostgreSQL:', err);
    }
  } else {
    console.log('[Data Nordeste API] DATABASE_URL não definida — usando arquivo local public/data/conteudo.json.');
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, storage: pool ? 'postgresql' : 'file' }));
    return;
  }

  if (req.url === '/api/db-crops' && req.method === 'GET') {
    try {
      if (pool) {
        const items = await listAvailableDbCrops(pool);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, storage: 'postgresql', items }));
        return;
      }

      const raw = await fs.readFile(DATA_FILE, 'utf-8').catch(() => null);
      const parsed = raw ? JSON.parse(raw) : null;
      const items = Array.isArray(parsed?.crops)
        ? parsed.crops.map((c) => {
            const years = Array.from(
              new Set((c.municipalityStats ?? []).map((m) => Number(m.year)).filter(Boolean))
            ).sort((a, b) => a - b);
            return {
              id: c.sourceCropId || c.id,
              minYear: years[0] ?? parsed.defaultYear ?? 2024,
              maxYear: years[years.length - 1] ?? parsed.defaultYear ?? 2024,
              yearsCount: years.length,
              recordsCount: (c.municipalityStats ?? []).length,
            };
          })
        : [];
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, storage: 'file', items }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: String(err), items: [] }));
    }
    return;
  }

  if (req.url === '/api/content' && req.method === 'GET') {
    try {
      if (pool) {
        const data = await readSiteContentFromPg(pool);
        if (data.crops.length === 0 && !data.homeLayout && !data.dashboardLayout) {
          res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Banco PostgreSQL ainda vazio. Importe sua planilha PAM.' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(data));
        return;
      }

      const raw = await fs.readFile(DATA_FILE, 'utf-8');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(raw);
    } catch (err) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Conteúdo ainda não publicado', detail: String(err) }));
    }
    return;
  }

  if (req.url === '/api/geo/status' && req.method === 'GET') {
    try {
      const status = await getGeoStatus(pool);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, ...status }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  if (req.url === '/api/geo/boundary' && req.method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      const { target, fileName, contentBase64, tolerance } = payload ?? {};
      if (!target || !contentBase64) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Informe o recorte (target) e o arquivo.' }));
        return;
      }
      const buffer = Buffer.from(String(contentBase64), 'base64');
      const result = await processBoundaryUpload({
        target: String(target),
        fileName: String(fileName || 'contorno.zip'),
        buffer,
        tolerance: typeof tolerance === 'number' && tolerance > 0 ? tolerance : 0.006,
      });
      const status = await getGeoStatus(pool);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, result, status }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  if (req.url === '/api/geo/recortes-list' && req.method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      const { fileName, contentBase64 } = payload ?? {};
      if (!contentBase64) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: 'Nenhum arquivo de lista de municípios foi enviado.' }));
        return;
      }
      const buffer = Buffer.from(String(contentBase64), 'base64');
      const result = await processRecortesListUpload({
        fileName: String(fileName || 'lista_municipios_area_de_interesse.xlsx'),
        buffer,
        pool,
      });
      const status = await getGeoStatus(pool);
      const refreshedContent = pool ? await readSiteContentFromPg(pool).catch(() => null) : null;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          result,
          status,
          content: refreshedContent && refreshedContent.crops.length > 0 ? refreshedContent : undefined,
        })
      );
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  if (req.url === '/api/geo/sync-ibge-meshes' && req.method === 'POST') {
    try {
      const result = await syncBaseMeshesFromIbge(pool);
      const status = await getGeoStatus(pool);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, result, status }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  if (req.url === '/api/content' && req.method === 'PUT') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body);
        if (pool) {
          await saveCmsAndCropsToPg(pool, parsed);
          const refreshed = await readSiteContentFromPg(pool);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(
            JSON.stringify({
              ok: true,
              storage: 'postgresql',
              updatedAt: parsed.updatedAt,
              content: refreshed,
            })
          );
          return;
        }

        await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
        await fs.writeFile(DATA_FILE, JSON.stringify(parsed, null, 2), 'utf-8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, storage: 'file', updatedAt: parsed.updatedAt }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Falha ao salvar conteúdo', detail: String(err) }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

init().then(() => {
  server.listen(PORT, () => {
    console.log(`[Data Nordeste API] Rodando em http://localhost:${PORT}/api/content`);
  });
});
