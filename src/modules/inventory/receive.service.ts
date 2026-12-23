// Receiving parts into stock.
import type { McUser } from '../../types';

import { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole, STOCK_STAFF } from '../../shared/auth-guard';
import { nextStockReceiveRef } from '../../shared/doc-number';
import { AppError } from '../../shared/errors';
import { positiveInteger, text } from '../../shared/input';
import { toMovement, toPart } from './mapper';
import { lockPartByCode, moveStock } from './parts.repository';

async function receive(
  actor: McUser,
  code: string,
  qty: number,
  mode: 'single' | 'batch',
  givenRef = ''
) {
  return withTransaction(async (client) => {
    const part = await lockPartByCode(client, code);
    if (!part) throw new AppError('ไม่พบบาร์โค้ดหรือรหัสอะไหล่');

    const refDoc = givenRef || (await nextStockReceiveRef(client));
    const movement = (await moveStock(client, {
      partId: part.id,
      partName: part.name,
      type: 'receive',
      change: qty,
      refDoc,
      by: actor,
    }))!;
    await audit(client, actor, 'stock.receive', 'spare_part', part.code, {
      mode,
      qty,
      refDoc,
      balanceAfter: movement.balance_after,
    });
    return {
      part: toPart({ ...part, stock_qty: movement.balance_after }),
      movement: toMovement(movement),
    };
  });
}

function requiredCode(value: unknown) {
  const code = text(value);
  if (!code) throw new AppError('กรุณาระบุบาร์โค้ดหรือรหัสอะไหล่');
  return code;
}

/** One scan is one piece. */
export async function receiveStockByBarcode(user: McUser | null, barcode: unknown) {
  const actor = requireRole(user, STOCK_STAFF);
  return receive(actor, requiredCode(barcode), 1, 'single');
}

export async function receiveStockBatch(
  user: McUser | null,
  input: { barcode?: unknown; qty?: unknown; refDoc?: unknown }
) {
  const actor = requireRole(user, STOCK_STAFF);
  const code = requiredCode(input.barcode);
  const qty = positiveInteger(input.qty, 'จำนวนต้องมากกว่า 0');
  return receive(actor, code, qty, 'batch', text(input.refDoc));
}
