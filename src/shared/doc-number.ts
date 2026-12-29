import type { PoolClient } from 'pg';

function bangkokDate() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const { year, month, day } = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { yymm: `${year}${month}`, yymmdd: `${year}${month}${day}` };
}

/**
 * The next number after the highest one already used with this prefix. The lock lasts until
 * the transaction ends, so two people saving at the same moment never get the same number.
 *
 * Longer numbers come first, because as text "1000" sorts before "999". Anything but digits
 * after the prefix is not one of our numbers: people can type their own reference for stock.
 */
async function nextNumber(
  client: PoolClient,
  source: 'tickets.ticket_no' | 'material_requests.request_no' | 'stock_transfer_docs.doc_no' | 'stock_movements.ref_doc' | 'stock_returns.doc_no',
  prefix: string,
  digits: number
) {
  const [table, column] = source.split('.');
  await client.query(`SELECT pg_advisory_xact_lock(hashtext($1)::bigint)`, [prefix]);
  const res = await client.query<{ no: string }>(
    `SELECT ${column} AS no FROM ${table}
     WHERE ${column} ~ $1
     ORDER BY length(${column}) DESC, ${column} DESC
     LIMIT 1`,
    [`^${prefix}[0-9]+$`]
  );
  const last = res.rows[0] ? Number.parseInt(res.rows[0].no.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(last + 1).padStart(digits, '0')}`;
}

export const nextTicketNo = (client: PoolClient) =>
  nextNumber(client, 'tickets.ticket_no', `MT-${bangkokDate().yymm}-`, 5);

export const nextMaterialRequestNo = (client: PoolClient) =>
  nextNumber(client, 'material_requests.request_no', `MR-${bangkokDate().yymm}-`, 3);

export const nextTransferDocNo = (client: PoolClient, prefix: string) =>
  nextNumber(client, 'stock_transfer_docs.doc_no', `${prefix}-${bangkokDate().yymmdd}-`, 4);

export const nextStockReceiveRef = (client: PoolClient) =>
  nextNumber(client, 'stock_movements.ref_doc', `GR-${bangkokDate().yymmdd}-`, 4);

export const nextReturnDocNo = (client: PoolClient, prefix: string) =>
  nextNumber(client, 'stock_returns.doc_no', `${prefix}-${bangkokDate().yymmdd}-`, 4);
