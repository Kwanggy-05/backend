import { expect, test } from 'bun:test';
import { FRESH_SPARE_PARTS } from '../scripts/fresh-data';

test('40 fresh spare parts across all 5 categories with plenty of stock', () => {
  expect(FRESH_SPARE_PARTS).toHaveLength(40);
  for (const code of ['PART-EL', 'PART-ASRS', 'PART-MECH', 'PART-UTIL', 'PART-IT']) {
    expect(FRESH_SPARE_PARTS.filter((p) => p.categoryCode === code)).toHaveLength(8);
  }
  expect(new Set(FRESH_SPARE_PARTS.map((p) => p.code)).size).toBe(40);
  expect(new Set(FRESH_SPARE_PARTS.map((p) => p.barcode)).size).toBe(40);
  for (const part of FRESH_SPARE_PARTS) {
    expect(part.stockQty).toBeGreaterThanOrEqual(200);
    expect(part.reorderPoint).toBeLessThan(part.stockQty);
    expect(part.costPerUnit).toBeGreaterThan(0);
    expect(part.name.length).toBeGreaterThan(0);
    expect(part.unit.length).toBeGreaterThan(0);
  }
});
