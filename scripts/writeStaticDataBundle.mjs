import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Grava o pacote estático otimizado para publicação no DATANE dentro de `dataDir` (ex.: public/data/):
 *   - `site.json`            -> Leve (Página Inicial, layouts, cards e resumo estadual)
 *   - `culturas/<id>.json`   -> Dados municipais completos de cada cultura (carregados sob demanda)
 *
 * Isso evita baixar dezenas de MB de municípios na abertura da Página Inicial,
 * mantendo o portal estático ultrarrápido mesmo com 12 anos (2014–2025+) da PAM.
 */
export async function writeStaticDataBundle(dataDir, fullContent, { cleanLegacyMonolith = false } = {}) {
  const culturasDir = path.join(dataDir, 'culturas');
  await fs.mkdir(culturasDir, { recursive: true });

  const crops = Array.isArray(fullContent.crops) ? fullContent.crops : [];
  const activeFiles = new Set();
  let totalCropBytes = 0;

  const lightweightCrops = [];

  for (const crop of crops) {
    const safeId = String(crop.id || '').trim();
    if (!safeId) continue;

    const fileName = `${safeId}.json`;
    activeFiles.add(fileName);

    const detailsPayload = {
      id: safeId,
      updatedAt: fullContent.updatedAt || new Date().toISOString(),
      areaStats: crop.areaStats ?? {},
      stateStats: crop.stateStats ?? [],
      municipalityStats: crop.municipalityStats ?? [],
    };

    const detailsJson = JSON.stringify(detailsPayload);
    await fs.writeFile(path.join(culturasDir, fileName), detailsJson, 'utf-8');
    totalCropBytes += Buffer.byteLength(detailsJson, 'utf-8');

    // Keep stateStats + areaStats in site.json so Home Page cards and Northeast State Map load instantly
    const { municipalityStats: _omitMunis, ...lightCrop } = crop;
    lightweightCrops.push({
      ...lightCrop,
      municipalityStats: [],
      detailsSplit: true,
    });
  }

  // Remove orphaned crop JSON files from deleted cultures
  try {
    const existing = await fs.readdir(culturasDir);
    for (const f of existing) {
      if (f.endsWith('.json') && !activeFiles.has(f)) {
        await fs.unlink(path.join(culturasDir, f));
      }
    }
  } catch {
    // ignore cleanup errors
  }

  const sitePayload = {
    version: fullContent.version ?? 1,
    updatedAt: fullContent.updatedAt || new Date().toISOString(),
    defaultYear: fullContent.defaultYear,
    availableYears: fullContent.availableYears,
    homeLayout: fullContent.homeLayout ?? null,
    dashboardLayout: fullContent.dashboardLayout ?? null,
    crops: lightweightCrops,
  };

  const siteJson = JSON.stringify(sitePayload);
  const sitePath = path.join(dataDir, 'site.json');
  await fs.writeFile(sitePath, siteJson, 'utf-8');
  const siteBytes = Buffer.byteLength(siteJson, 'utf-8');

  if (cleanLegacyMonolith) {
    const monolithPath = path.join(dataDir, 'conteudo.json');
    await fs.unlink(monolithPath).catch(() => {});
  }

  return {
    sitePath,
    culturasDir,
    cropsCount: lightweightCrops.length,
    siteKB: Number((siteBytes / 1024).toFixed(1)),
    totalCropsKB: Number((totalCropBytes / 1024).toFixed(1)),
  };
}
