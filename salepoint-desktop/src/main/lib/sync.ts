import axios from 'axios';
import { db, getDeviceId, getAppSetting } from './db';

function getSyncBase(): string {
  const cfg = getAppSetting('sync.base');
  if (cfg && /^https?:\/\//i.test(cfg)) return cfg.replace(/\/$/, '');
  const envBase = process.env.SYNC_BASE || 'http://localhost:8080/api/sync';
  return envBase.replace(/\/$/, '');
}

export function startSyncScheduler() {
  // naive timer for demo purposes
  setInterval(() => {
    void syncOnce();
  }, 10_000);
  // run immediately once
  void syncOnce();
}

export async function syncOnce() {
  try {
    const deviceId = getDeviceId();
    await bootstrapCashiersIfEmpty();
    await bootstrapIfEmpty();
    const outbox = db.prepare('SELECT * FROM outbox ORDER BY id LIMIT 500').all();
    if (outbox.length > 0) {
      const payload = {
        deviceId,
        changes: outbox.map((o: any) => ({
          changeId: o.change_id,
          entityType: o.entity_type,
          entityId: o.entity_id,
          op: o.op,
          version: o.version,
          payload: o.payload ? JSON.parse(o.payload) : null,
          changedAt: o.created_at
        }))
      };
      const base = getSyncBase();
      const res = await axios.post(`${base}/push`, payload);
      const accepted: string[] = res.data?.accepted ?? [];
      if (accepted.length) {
        const del = db.prepare('DELETE FROM outbox WHERE change_id = ?');
        const tx = db.transaction(() => {
          for (const id of accepted) del.run(id);
          db.prepare('UPDATE sync_state SET last_push_at = ?').run(new Date().toISOString());
        });
        tx();
      }
      // TODO: handle rejections
    }

    const state = db.prepare('SELECT last_server_checkpoint FROM sync_state LIMIT 1').get() as any;
    let since = state?.last_server_checkpoint ?? null;
    let page = 0;
    while (true) {
      const base = getSyncBase();
      const pullRes = await axios.post(`${base}/pull`, { deviceId, since });
      const changes: any[] = pullRes.data?.changes ?? [];
      const checkpoint: string | null = pullRes.data?.serverCheckpoint ?? since;
      if (!changes.length) {
        // still update last_pull_at and checkpoint (may advance even with 0 changes)
        db.prepare('UPDATE sync_state SET last_pull_at = ?, last_server_checkpoint = ?')
          .run(new Date().toISOString(), checkpoint);
        break;
      }
      const tx = db.transaction(() => {
        for (const c of changes) applyChange(c);
        db.prepare('UPDATE sync_state SET last_pull_at = ?, last_server_checkpoint = ?')
          .run(new Date().toISOString(), checkpoint);
      });
      tx();
      since = checkpoint;
      page += 1;
      if (page > 100) break; // safety guard
    }
  } catch (e) {
    // Network errors are expected when offline
  }
}

async function bootstrapIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) AS c FROM products').get() as { c: number };
  const existing = row?.c ?? 0;
  if (existing > 0) {
    console.log('[bootstrap] skip: products already present =', existing);
    return;
  }
  try {
    const base = getSyncBase();
    const url = `${base}/bootstrap/products`;
    console.log('[bootstrap] fetching from', url);
    const res = await axios.get(url);
    const products = Array.isArray(res.data) ? res.data : [];
    console.log('[bootstrap] fetched count =', products.length);
    if (!products.length) {
      console.warn('[bootstrap] server returned 0 products');
      return;
    }

    const toIso = (v: any): string => {
      try {
        if (!v) return new Date().toISOString();
        if (typeof v === 'string') return v;
        if (typeof v === 'number') return new Date(v).toISOString();
        return new Date(v).toISOString();
      } catch {
        return new Date().toISOString();
      }
    };

    const normalize = (p: any) => ({
      id: String(p.id),
      sku: p.sku != null ? String(p.sku) : null,
      name: p.name != null ? String(p.name) : '',
      price: Number(p.price) || 0,
      tax_rate: Number(p.tax_rate) || 0,
      stock_qty: Number(p.stock_qty) || 0,
      active: p.active ? 1 : 0,
      version: Number(p.version) || 0,
      updated_at: toIso(p.updated_at),
      origin_device: p.origin_device ? String(p.origin_device) : 'server'
    });

    const insert = db.prepare(`INSERT INTO products (id, sku, name, price, tax_rate, stock_qty, active, version, updated_at, origin_device)
      VALUES (@id, @sku, @name, @price, @tax_rate, @stock_qty, @active, @version, @updated_at, @origin_device)
      ON CONFLICT(id) DO UPDATE SET sku=excluded.sku, name=excluded.name, price=excluded.price, tax_rate=excluded.tax_rate, stock_qty=excluded.stock_qty, active=excluded.active, version=excluded.version, updated_at=excluded.updated_at, origin_device=excluded.origin_device`);

    let inserted = 0;
    let failed = 0;
    const tx = db.transaction(() => {
      for (let i = 0; i < products.length; i++) {
        const raw = products[i];
        if (!raw || raw.id == null) {
          failed++;
          console.warn('[bootstrap] skip row without id at index', i, raw);
          continue;
        }
        const row = normalize(raw);
        try {
          insert.run(row);
          inserted++;
        } catch (err: any) {
          failed++;
          console.error('[bootstrap] insert failed for id=', row.id, 'message=', err?.message || err);
        }
      }
      // Fresh machine only: clear any outbox created by these imports
      db.prepare('DELETE FROM outbox').run();
    });
    tx();
    console.log('[bootstrap] done. inserted=', inserted, 'failed=', failed);
  } catch (e: any) {
    if (e?.response) {
      console.error('[bootstrap] http error', e.response.status, e.response.statusText, e.response.data);
    } else {
      console.error('[bootstrap] error', e?.message || e);
    }
  }
}

async function bootstrapCashiersIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) AS c FROM cashiers').get() as { c: number };
  const existing = row?.c ?? 0;
  if (existing > 0) {
    console.log('[bootstrap-cashiers] skip: cashiers present =', existing);
    return;
  }
  try {
    const base = getSyncBase();
    const url = `${base}/bootstrap/cashiers`;
    console.log('[bootstrap-cashiers] fetching from', url);
    const res = await axios.get(url);
    const list = Array.isArray(res.data) ? res.data : [];
    console.log('[bootstrap-cashiers] fetched count =', list.length);
    if (!list.length) return;
    const toIso = (v: any) => {
      try { return v ? (typeof v === 'string' ? v : new Date(v).toISOString()) : new Date().toISOString(); } catch { return new Date().toISOString(); }
    };
    const ins = db.prepare(`INSERT INTO cashiers (id, name, pin_hash, created_at)
      VALUES (@id, @name, @pin_hash, @created_at)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name, pin_hash=excluded.pin_hash, created_at=excluded.created_at`);
    const tx = db.transaction(() => {
      for (const c of list) {
        try {
          ins.run({ id: String(c.id), name: String(c.name || ''), pin_hash: String(c.pin_hash || ''), created_at: toIso(c.created_at) });
        } catch (err: any) {
          console.error('[bootstrap-cashiers] insert failed id=', c?.id, 'message=', err?.message || err);
        }
      }
    });
    tx();
  } catch (e: any) {
    if (e?.response) {
      console.error('[bootstrap-cashiers] http error', e.response.status, e.response.statusText);
    } else {
      console.error('[bootstrap-cashiers] error', e?.message || e);
    }
  }
}

function applyChange(c: any) {
  switch (c.entityType) {
    case 'product':
      applyProductChange(c);
      break;
    case 'cashier':
      applyCashierChange(c);
      break;
    case 'customer':
      applyCustomerChange(c);
      break;
    case 'sale':
      applySaleChange(c);
      break;
    case 'sale_line':
      applySaleLineChange(c);
      break;
    case 'inventory_movement':
      applyInventoryMovementChange(c);
      break;
    default:
      break;
  }
}

function applyProductChange(c: any) {
  if (c.op === 'D') {
    db.prepare('DELETE FROM products WHERE id = ?').run(c.entityId);
    return;
  }
  const p = c.payload;
  db.prepare(`INSERT INTO products (id, sku, name, price, tax_rate, stock_qty, active, version, updated_at, origin_device)
    VALUES (@id, @sku, @name, @price, @tax_rate, @stock_qty, @active, @version, @updated_at, @origin_device)
    ON CONFLICT(id) DO UPDATE SET sku=excluded.sku, name=excluded.name, price=excluded.price, tax_rate=excluded.tax_rate, stock_qty=excluded.stock_qty, active=excluded.active, version=excluded.version, updated_at=excluded.updated_at, origin_device=excluded.origin_device`)
    .run(p);
}

function applyCustomerChange(c: any) {
  if (c.op === 'D') {
    db.prepare('DELETE FROM customers WHERE id = ?').run(c.entityId);
    return;
  }
  const payload = c.payload;
  db.prepare(`INSERT INTO customers (id, name, email, phone, loyalty_points, version, updated_at, origin_device)
    VALUES (@id, @name, @email, @phone, @loyalty_points, @version, @updated_at, @origin_device)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, email=excluded.email, phone=excluded.phone, loyalty_points=excluded.loyalty_points, version=excluded.version, updated_at=excluded.updated_at, origin_device=excluded.origin_device`)
    .run(payload);
}

function applySaleChange(c: any) {
  if (c.op === 'D') {
    db.prepare('DELETE FROM sale_lines WHERE sale_id = ?').run(c.entityId);
    db.prepare('DELETE FROM sales WHERE id = ?').run(c.entityId);
    return;
  }
  const payload = c.payload;
  db.prepare(`INSERT INTO sales (id, customer_id, total, paid, status, created_at, closed_at, origin_device, version, updated_at)
    VALUES (@id, @customer_id, @total, @paid, @status, @created_at, @closed_at, @origin_device, @version, @updated_at)
    ON CONFLICT(id) DO UPDATE SET customer_id=excluded.customer_id, total=excluded.total, paid=excluded.paid, status=excluded.status, created_at=excluded.created_at, closed_at=excluded.closed_at, origin_device=excluded.origin_device, version=excluded.version, updated_at=excluded.updated_at`)
    .run(payload);
}

function applyInventoryMovementChange(c: any) {
  if (c.op === 'D') {
    db.prepare('DELETE FROM inventory_movements WHERE id = ?').run(c.entityId);
    return;
  }
  const payload = c.payload;
  db.prepare(`INSERT INTO inventory_movements (id, product_id, delta, reason, ref_id, created_at, origin_device)
    VALUES (@id, @product_id, @delta, @reason, @ref_id, @created_at, @origin_device)
    ON CONFLICT(id) DO UPDATE SET product_id=excluded.product_id, delta=excluded.delta, reason=excluded.reason, ref_id=excluded.ref_id, created_at=excluded.created_at, origin_device=excluded.origin_device`)
    .run(payload);
}

function applySaleLineChange(c: any) {
  if (c.op === 'D') {
    db.prepare('DELETE FROM sale_lines WHERE id = ?').run(c.entityId);
    return;
  }
  const payload = c.payload;
  db.prepare(`INSERT INTO sale_lines (id, sale_id, product_id, qty, unit_price, tax_rate, line_total)
    VALUES (@id, @sale_id, @product_id, @qty, @unit_price, @tax_rate, @line_total)
    ON CONFLICT(id) DO UPDATE SET sale_id=excluded.sale_id, product_id=excluded.product_id, qty=excluded.qty, unit_price=excluded.unit_price, tax_rate=excluded.tax_rate, line_total=excluded.line_total`)
    .run(payload);
}

function applyCashierChange(c: any) {
  if (c.op === 'D') {
    db.prepare('DELETE FROM cashiers WHERE id = ?').run(c.entityId);
    return;
  }
  const p = c.payload;
  db.prepare(`INSERT INTO cashiers (id, name, pin_hash, created_at)
    VALUES (@id, @name, @pin_hash, @created_at)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, pin_hash=excluded.pin_hash, created_at=excluded.created_at`)
    .run({ id: p.id, name: p.name, pin_hash: p.pin_hash, created_at: p.created_at });
}
