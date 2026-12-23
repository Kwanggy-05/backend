// ----------------------------------------------------------------------

export type SparePartPriceMode = 'excl' | 'incl';

export const DEFAULT_STORAGE_LOCATION = 'คลังพื้นห้องเทคนิค';

export function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculatePartCost({
  costInput,
  priceMode,
  vatRate,
}: {
  costInput: number;
  priceMode: SparePartPriceMode;
  vatRate: number | null;
}) {
  const rate = vatRate ?? 0;
  const input = roundMoney(costInput);

  if (priceMode === 'incl') {
    const costInclVat = input;
    const costPerUnit = rate > 0 ? roundMoney(costInclVat / (1 + rate / 100)) : costInclVat;
    const vatAmount = roundMoney(costInclVat - costPerUnit);
    return { costPerUnit, costInclVat, vatAmount, vatRate };
  }

  const costPerUnit = input;
  const vatAmount = roundMoney((costPerUnit * rate) / 100);
  const costInclVat = roundMoney(costPerUnit + vatAmount);
  return { costPerUnit, costInclVat, vatAmount, vatRate };
}
