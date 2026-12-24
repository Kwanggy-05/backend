import { Pool } from 'pg';

const targetDb = process.argv[2];
const url = process.env.DATABASE_URL?.trim();
let config: any;
if (url) {
  const u = new URL(url);
  if (targetDb) u.pathname = '/' + targetDb;
  config = { connectionString: u.toString() };
} else {
  config = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: targetDb || process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  };
}
const pool = new Pool(config);
console.log('database:', targetDb || '(url default)');
const docs = await pool.query(
  `SELECT id, doc_no, mode::text AS mode, status::text AS status, created_at, total_qty
   FROM stock_transfer_docs ORDER BY created_at DESC, id DESC`
);
console.log('doc count:', docs.rowCount);
for (const row of docs.rows) {
  const items = await pool.query(
    `SELECT ti.part_code, ti.qty,
            COALESCE((SELECT SUM(ri.qty) FROM stock_return_items ri JOIN stock_returns r ON r.id = ri.return_id
                      WHERE r.ref_doc_id = ti.doc_id AND ri.part_id = ti.part_id), 0) AS returned,
            COALESCE((SELECT string_agg(r.return_type::text, ',') FROM stock_returns r WHERE r.ref_doc_id = ti.doc_id), '') AS returns
     FROM stock_transfer_items ti WHERE ti.doc_id = $1 ORDER BY ti.id`,
    [row.id]
  );
  console.log(
    row.doc_no,
    row.mode,
    row.status,
    row.created_at.toISOString(),
    'qty=' + row.total_qty,
    JSON.stringify(items.rows.map((i) => ({ code: i.part_code, qty: i.qty, returned: i.returned, returns: i.returns })))
  );
}
await pool.end();
