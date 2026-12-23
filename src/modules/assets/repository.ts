// SQL about machines and equipment.
import type { Queryable } from '../../db/client';

export type AssetRow = {
  id: string;
  asset_code: string;
  name: string;
  model: string | null;
  serial_no: string | null;
  location_name: string | null;
  zone_name: string | null;
  /** As YYYY-MM-DD, because a date without a time has no time zone. */
  warranty_end: string | null;
};

const SELECT_ASSET = `
  SELECT a.id, a.asset_code, a.name, a.model, a.serial_no,
         loc.name AS location_name,
         z.name AS zone_name,
         to_char(a.warranty_end, 'YYYY-MM-DD') AS warranty_end
  FROM assets a
  LEFT JOIN master_data loc ON loc.id = a.location_id
  LEFT JOIN master_data z ON z.id = a.zone_id`;

export async function listAssets(db: Queryable) {
  return (await db.query<AssetRow>(`${SELECT_ASSET} ORDER BY a.asset_code`)).rows;
}

export async function findAsset(db: Queryable, id: number | string) {
  return (await db.query<AssetRow>(`${SELECT_ASSET} WHERE a.id = $1`, [id])).rows[0] ?? null;
}

/** Returns the new id, or null when the code is already taken. */
export async function insertAsset(
  db: Queryable,
  a: {
    code: string;
    name: string;
    model: string | null;
    serial: string | null;
    locationId: string | null;
    zoneId: string | null;
    warrantyEnd: string | null;
  }
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO assets (asset_code, name, model, serial_no, location_id, zone_id, warranty_end)
     VALUES ($1, $2, $3, $4, $5, $6, $7::date)
     ON CONFLICT (asset_code) DO NOTHING
     RETURNING id`,
    [a.code, a.name, a.model, a.serial, a.locationId, a.zoneId, a.warrantyEnd]
  );
  return res.rows[0]?.id ?? null;
}
