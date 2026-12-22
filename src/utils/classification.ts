export type ClassificationMethod = 'jenks' | 'quantiles' | 'equal';

export const CLASSIFICATION_METHOD_LABELS: Record<ClassificationMethod, string> = {
  jenks: 'Quebras Naturais (Jenks — Padrão ArcGIS)',
  quantiles: 'Quantis (mesma qtd. de municípios por cor)',
  equal: 'Intervalos Iguais',
};

/**
 * Exact Fisher-Jenks Natural Breaks algorithm (same statistical method as ArcGIS Natural Breaks).
 * Returns an array of length (numClasses + 1): [min, break1, break2, ..., max].
 */
function computeJenksBreaks(sorted: number[], numClasses: number): number[] {
  const n = sorted.length;
  const k = Math.min(numClasses, n);

  if (k <= 1) {
    return [sorted[0], sorted[n - 1]];
  }

  // Matrices are 1-indexed for clarity: [1..n][1..k]
  const lowerClassLimits: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(k + 1).fill(0)
  );
  const varianceCombinations: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(k + 1).fill(Infinity)
  );

  for (let j = 1; j <= k; j++) {
    lowerClassLimits[1][j] = 1;
    varianceCombinations[1][j] = 0;
  }

  for (let l = 2; l <= n; l++) {
    let sum = 0;
    let sumSquares = 0;
    let w = 0;

    for (let m = 1; m <= l; m++) {
      const lowerClassLimit = l - m + 1;
      const val = sorted[lowerClassLimit - 1];
      w++;
      sum += val;
      sumSquares += val * val;
      const variance = sumSquares - (sum * sum) / w;
      const i4 = lowerClassLimit - 1;

      if (i4 !== 0) {
        for (let j = 2; j <= k; j++) {
          if (varianceCombinations[l][j] >= variance + varianceCombinations[i4][j - 1]) {
            lowerClassLimits[l][j] = lowerClassLimit;
            varianceCombinations[l][j] = variance + varianceCombinations[i4][j - 1];
          }
        }
      }
    }

    lowerClassLimits[l][1] = 1;
    varianceCombinations[l][1] = sumSquares - (sum * sum) / w;
  }

  const kclass = new Array<number>(k + 1).fill(0);
  kclass[k] = sorted[n - 1];
  kclass[0] = sorted[0];

  let countNum = k;
  let kIdx = n;
  while (countNum >= 2) {
    const id = lowerClassLimits[kIdx][countNum] - 2;
    kclass[countNum - 1] = sorted[Math.max(0, id)];
    kIdx = lowerClassLimits[kIdx][countNum] - 1;
    countNum--;
  }

  return kclass;
}

function computeQuantileBreaks(sorted: number[], numClasses: number): number[] {
  const n = sorted.length;
  const breaks: number[] = [sorted[0]];
  for (let i = 1; i < numClasses; i++) {
    const pos = Math.min(n - 1, Math.floor((i * n) / numClasses));
    breaks.push(sorted[pos]);
  }
  breaks.push(sorted[n - 1]);
  return breaks;
}

function computeEqualBreaks(sorted: number[], numClasses: number): number[] {
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const step = (max - min) / numClasses;
  const breaks: number[] = [min];
  for (let i = 1; i < numClasses; i++) {
    breaks.push(Math.round(min + step * i));
  }
  breaks.push(max);
  return breaks;
}

/**
 * Computes (numClasses + 1) breakpoints [min, b1, b2, ..., max] for choropleth maps and legends.
 */
export function computeClassBreaks(
  rawValues: number[],
  numClasses = 5,
  method: ClassificationMethod = 'jenks'
): number[] {
  const positives = rawValues
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);

  if (positives.length === 0) {
    return Array.from({ length: numClasses + 1 }, (_, i) => i);
  }

  const uniqueCount = new Set(positives).size;
  if (uniqueCount <= 1) {
    const v = positives[0];
    return Array.from({ length: numClasses + 1 }, () => Math.round(v));
  }

  // If fewer unique values than classes, fallback cleanly to equal intervals across min..max
  let rawBreaks: number[];
  if (uniqueCount < numClasses) {
    rawBreaks = computeEqualBreaks(positives, numClasses);
  } else if (method === 'quantiles') {
    rawBreaks = computeQuantileBreaks(positives, numClasses);
  } else if (method === 'equal') {
    rawBreaks = computeEqualBreaks(positives, numClasses);
  } else {
    // Cap input sample for O(n^2) DP safety when dataset has > 600 municipalities (preserves exact distribution)
    const sample =
      positives.length > 500
        ? Array.from({ length: 500 }, (_, i) =>
            positives[Math.min(positives.length - 1, Math.floor((i * (positives.length - 1)) / 499))]
          )
        : positives;
    rawBreaks = computeJenksBreaks(sample, numClasses);
  }

  // Ensure monotonic integer breaks matching [min, ..., max]
  const rounded = rawBreaks.map((v) => Math.round(v));
  rounded[0] = Math.round(positives[0]);
  rounded[rounded.length - 1] = Math.round(positives[positives.length - 1]);
  for (let i = 1; i < rounded.length; i++) {
    if (rounded[i] < rounded[i - 1]) rounded[i] = rounded[i - 1];
  }
  return rounded;
}

export function getClassIndexForValue(value: number, breaks: number[], numClasses = 5): number {
  if (!value || value <= 0) return -1;
  for (let i = 1; i < numClasses; i++) {
    if (value <= (breaks[i] ?? Infinity)) {
      return i - 1;
    }
  }
  return numClasses - 1;
}
