import type { McUser } from '../../types';
import type { AssetRow } from './repository';
import type { SettingsAsset } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { text, textOrNull } from '../../shared/input';
import { resolveEntry } from '../master-data/service';
import * as repo from './repository';

const toAsset = (row: AssetRow): SettingsAsset => ({
  id: row.id,
  code: row.asset_code,
  name: row.name,
  model: row.model ?? '',
  serial: row.serial_no ?? '',
  location: row.location_name ?? '',
  zone: row.zone_name ?? '',
  warrantyEnd: row.warranty_end ?? '',
});

export async function getAssets(): Promise<SettingsAsset[]> {
  return (await repo.listAssets(pool)).map(toAsset);
}

export type NewAsset = {
  code?: unknown;
  name?: unknown;
  model?: unknown;
  serial?: unknown;
  /** A place chosen from the list, or typed as free text. The same goes for the zone. */
  locationId?: unknown;
  location?: unknown;
  zoneId?: unknown;
  zone?: unknown;
  warrantyEnd?: unknown;
};

export async function createAsset(user: McUser | null, input: NewAsset) {
  const actor = requireRole(user, ['admin']);
  const code = text(input.code);
  const name = text(input.name);
  if (!code || !name) throw new AppError('กรุณากรอกรหัสทรัพย์สินและชื่ออุปกรณ์');
  const warrantyEnd = textOrNull(input.warrantyEnd);
  if (warrantyEnd && !/^\d{4}-\d{2}-\d{2}$/.test(warrantyEnd)) {
    throw new AppError('วันที่สิ้นสุดประกันไม่ถูกต้อง');
  }
  const model = textOrNull(input.model);
  const serial = textOrNull(input.serial);

  const item = await withTransaction(async (client) => {
    const location = await resolveEntry(
      client,
      'location',
      { id: input.locationId, name: input.location },
      'ไม่พบสถานที่ที่เลือก'
    );
    const zone = await resolveEntry(
      client,
      'zone',
      { id: input.zoneId, name: input.zone },
      'ไม่พบโซนที่เลือก'
    );
    const locationId = location?.id ?? null;
    const zoneId = zone?.id ?? null;
    const id = await repo.insertAsset(client, {
      code,
      name,
      model,
      serial,
      locationId,
      zoneId,
      warrantyEnd,
    });
    if (!id) throw new AppError('รหัสทรัพย์สินนี้มีอยู่แล้ว');
    await audit(client, actor, 'asset.create', 'asset', code, { locationId, zoneId, model, serial });
    return toAsset((await repo.findAsset(client, id))!);
  });
  return { item };
}
