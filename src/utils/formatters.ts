export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompactBRL(value: number): string {
  if (value >= 1_000_000_000) {
    return `R$ ${formatNumber(value / 1_000_000_000, 1)} B`;
  }
  if (value >= 1_000_000) {
    return `R$ ${formatNumber(value / 1_000_000, 1)} M`;
  }
  if (value >= 1_000) {
    return `R$ ${formatNumber(value / 1_000, 1)} mil`;
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatPercent(value: number, decimals = 1): string {
  return `${formatNumber(value, decimals)}%`;
}

export function calcDeltaPct(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

export function parseSimpleBold(text: string): Array<{ text: string; bold: boolean }> {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return { text: part.slice(2, -2), bold: true };
      }
      return { text: part, bold: false };
    });
}
