// The stock report: what is in stock, and what came in or went out during a period.
import type { StockReportData, StockReportFilters, StockReportRow } from './types';

import pool from '../../db/client';
import { bangkokToday } from '../../shared/format';
import { text, type Loose } from '../../shared/input';
import { toMovementReportRow, toStockReportRow } from './mapper';
import * as repo from './report.repository';

const isDate = (value: unknown): value is string => /^\d{4}-\d{2}-\d{2}$/.test(text(value));
const isMonth = (value: unknown): value is string => /^\d{4}-\d{2}$/.test(text(value));

/** First and last day of the period. Missing or odd values fall back to today's. */
function resolveRange(filters: Loose<StockReportFilters>) {
  const today = bangkokToday();
  const month = isMonth(filters.month) ? filters.month : today.slice(0, 7);

  if (filters.period === 'day') {
    const date = isDate(filters.date) ? filters.date : today;
    return { from: date, to: date };
  }
  if (filters.period === 'monthly') {
    const [year, monthNo] = month.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year!, monthNo!, 0)).getUTCDate();
    return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` };
  }
  if (filters.period === 'years') {
    const year = month.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31` };
  }
  const from = isDate(filters.from) ? filters.from : `${today.slice(0, 7)}-01`;
  const to = isDate(filters.to) ? filters.to : today;
  return from <= to ? { from, to } : { from: to, to: from };
}

export async function getStockReport(filters: Loose<StockReportFilters>): Promise<StockReportData> {
  const search = text(filters.search);
  const range = resolveRange(filters);

  const listRows = async (): Promise<StockReportRow[]> => {
    if (filters.tab === 'stock') return (await repo.listStock(pool, search)).map(toStockReportRow);
    const outgoing = filters.tab === 'out';
    const types = outgoing ? repo.OUTGOING : filters.tab === 'in' ? (['receive'] as const) : null;
    const rows = await repo.listMovementsInRange(pool, range, search, types && [...types]);
    return rows.map((row) =>
      toMovementReportRow(row, outgoing ? Math.abs(row.quantity_change) : row.quantity_change)
    );
  };

  const [stock, moved, rows] = await Promise.all([
    repo.sumStock(pool, search),
    repo.sumMovements(pool, range, search),
    listRows(),
  ]);
  return {
    range,
    summary: {
      skuCount: stock.sku_count,
      totalStockQty: stock.qty,
      receivedQty: moved.received,
      issuedQty: moved.issued,
      totalStockValue: Number(stock.value),
    },
    rows,
  };
}
