import type { AreaOfInterest, CropCategory, CropItem, CropYearStats } from '../types/pam';

const AREAS: AreaOfInterest[] = ['nordeste', 'sudene', 'semiarido', 'caatinga'];

export function slugifyCropId(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function createEmptyAreaStats(
  years: number[]
): Record<AreaOfInterest, Record<number, CropYearStats>> {
  const safeYears = years.length > 0 ? years : [2024];
  const result = {} as Record<AreaOfInterest, Record<number, CropYearStats>>;
  for (const area of AREAS) {
    result[area] = {};
    for (const year of safeYears) {
      result[area][year] = {
        year,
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
  return result;
}

/**
 * Renumbers every category sequentially (1, 2, 3, ...) with zero duplicates or gaps.
 */
export function normalizeCategoryRanks(crops: CropItem[]): CropItem[] {
  const categories: CropCategory[] = ['permanente', 'temporaria'];
  const normalized: CropItem[] = [];

  for (const cat of categories) {
    const group = crops
      .filter((c) => c.category === cat)
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'pt-BR'));

    group.forEach((crop, idx) => {
      normalized.push({ ...crop, rank: idx + 1 });
    });
  }

  return normalized;
}

/**
 * Inserts/updates `editedCrop` at its desired `rank` inside `editedCrop.category`,
 * automatically shifting the other crops in that category so ranks stay strictly 1..N
 * and the Home Page card grid reorders immediately and deterministically.
 */
export function reorderCropsForEdit(crops: CropItem[], editedCrop: CropItem): CropItem[] {
  const targetCategory = editedCrop.category;
  const otherCategory: CropCategory = targetCategory === 'permanente' ? 'temporaria' : 'permanente';

  // Keep other category normalized 1..M (handles category moves cleanly too)
  const othersDifferentCat = crops
    .filter((c) => c.id !== editedCrop.id && c.category === otherCategory)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'pt-BR'))
    .map((c, idx) => ({ ...c, rank: idx + 1 }));

  // Sort remaining crops in target category by their current rank
  const othersSameCat = crops
    .filter((c) => c.id !== editedCrop.id && c.category === targetCategory)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'pt-BR'));

  const requestedRank = Number.isFinite(editedCrop.rank) ? Math.round(editedCrop.rank) : othersSameCat.length + 1;
  const targetIndex = Math.max(0, Math.min(othersSameCat.length, requestedRank - 1));

  const reorderedSameCat = [...othersSameCat];
  reorderedSameCat.splice(targetIndex, 0, editedCrop);
  const numberedSameCat = reorderedSameCat.map((c, idx) => ({ ...c, rank: idx + 1 }));

  return targetCategory === 'permanente'
    ? [...numberedSameCat, ...othersDifferentCat]
    : [...othersDifferentCat, ...numberedSameCat];
}

/**
 * Moves a crop one position up or down inside its category and returns cleanly renumbered crops.
 */
export function moveCropRank(
  crops: CropItem[],
  cropId: string,
  direction: 'up' | 'down'
): CropItem[] {
  const target = crops.find((c) => c.id === cropId);
  if (!target) return crops;

  const sameCat = crops
    .filter((c) => c.category === target.category)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'pt-BR'));

  const currentIdx = sameCat.findIndex((c) => c.id === cropId);
  if (currentIdx === -1) return crops;

  const nextIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1;
  if (nextIdx < 0 || nextIdx >= sameCat.length) return crops;

  return reorderCropsForEdit(crops, { ...target, rank: nextIdx + 1 });
}
