import type { IpcMain } from 'electron';
import { db, nowIso, getDeviceId, withTx, getAppSetting, setAppSetting } from './db';
import { syncOnce } from './sync';
import { createHash } from 'node:crypto';

export function registerIpc(ipcMain: IpcMain) {
  ipcMain.handle('products:list', () => {
    const stmt = db.prepare('SELECT * FROM products ORDER BY updated_at DESC, name');
    return stmt.all();
  });

  ipcMain.handle('products:upsert', (_evt, product: any) => {
    const p = { ...product };
    if (!p.id) p.id = crypto.randomUUID();
    p.updated_at = nowIso();
    p.version = (p.version ?? 0) + 1;
    if (!p.origin_device) p.origin_device = getDeviceId();
    const stmt = db.prepare(`INSERT INTO products (id, sku, name, price, tax_rate, stock_qty, active, version, updated_at, origin_device, category, image_url)
      VALUES (@id, @sku, @name, @price, @tax_rate, @stock_qty, @active, @version, @updated_at, @origin_device, @category, @image_url)
      ON CONFLICT(id) DO UPDATE SET sku=excluded.sku, name=excluded.name, price=excluded.price, tax_rate=excluded.tax_rate, stock_qty=excluded.stock_qty, active=excluded.active, version=excluded.version, updated_at=excluded.updated_at, category=excluded.category, image_url=excluded.image_url`);
    stmt.run(p);
    return p;
  });

  ipcMain.handle('products:delete', (_evt, id: string) => {
    const stmt = db.prepare('DELETE FROM products WHERE id = ?');
    stmt.run(id);
  });

  ipcMain.handle('products:seed', (_evt, count: number = 50) => {
    const categories = ['Painkillers', 'Antibiotics', 'Vitamins', 'Cough & Cold', 'Dermatology', 'GI'];
    const names = [
      'Paracetamol', 'Ibuprofen', 'Aspirin', 'Amoxicillin', 'Ciprofloxacin', 'Azithromycin',
      'Vitamin C', 'Vitamin D3', 'Zinc Sulfate', 'Omeprazole', 'Loratadine', 'Cetirizine',
      'Metformin', 'Amlodipine', 'Atorvastatin', 'Salbutamol', 'Dextromethorphan', 'Hydrocortisone'
    ];
    const ins = db.prepare(`INSERT INTO products (id, sku, name, price, tax_rate, stock_qty, active, version, updated_at, origin_device, category, image_url)
      VALUES (@id, @sku, @name, @price, @tax_rate, @stock_qty, 1, @version, @updated_at, @origin_device, @category, @image_url)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name`);
    const device = getDeviceId();
    const now = nowIso();
    const tx = db.transaction(() => {
      for (let i = 0; i < count; i++) {
        const name = names[i % names.length] + ' ' + (100 + Math.floor(Math.random() * 900));
        const id = crypto.randomUUID();
        const sku = 'SKU-' + (Date.now() % 1e6).toString().padStart(6, '0') + '-' + (i + 1);
        const price = Number((5 + Math.random() * 45).toFixed(2));
        const tax_rate = 0.18;
        const stock_qty = Math.floor(Math.random() * 120);
        const category = categories[i % categories.length];
        const image_url = null; // can be set later
        ins.run({ id, sku, name, price, tax_rate, stock_qty, version: 1, updated_at: now, origin_device: device, category, image_url });
      }
    });
    tx();
    return { inserted: count };
  });

  ipcMain.handle('sync:status', () => {
    const state = db.prepare('SELECT device_id, last_server_checkpoint, last_push_at, last_pull_at FROM sync_state LIMIT 1').get() as any;
    const outbox = db.prepare('SELECT COUNT(*) as c FROM outbox').get() as { c: number };
    return {
      device_id: state?.device_id ?? null,
      last_server_checkpoint: state?.last_server_checkpoint ?? null,
      last_push_at: state?.last_push_at ?? null,
      last_pull_at: state?.last_pull_at ?? null,
      outbox_count: outbox?.c ?? 0
    };
  });

  ipcMain.handle('products:findBySku', (_evt, sku: string) => {
    const stmt = db.prepare('SELECT * FROM products WHERE sku = ? LIMIT 1');
    return stmt.get(sku);
  });

  ipcMain.handle('customers:list', () => {
    const stmt = db.prepare('SELECT id, name, phone FROM customers ORDER BY name');
    return stmt.all();
  });

  // Manual sync trigger
  ipcMain.handle('sync:runOnce', async () => {
    await syncOnce();
    return { ok: true };
  });

  // Sync configuration
  ipcMain.handle('sync:getBase', () => {
    return getAppSetting('sync.base') || (process.env.SYNC_BASE || 'http://localhost:8080/api/sync');
  });
  ipcMain.handle('sync:setBase', (_evt, url: string) => {
    const u = String(url || '').trim();
    if (!/^https?:\/\//i.test(u)) throw new Error('Invalid URL');
    setAppSetting('sync.base', u);
    return { ok: true, value: u };
  });

  ipcMain.handle('sales:create', (_evt, payload: { customer_id?: string | null, discount?: number, payment?: { method?: string, amount?: number }, lines: Array<{ product_id: string, qty: number }> }) => {
    const deviceId = getDeviceId();
    const now = nowIso();
    const { customer_id = null, discount = 0, lines } = payload || {} as any;
    if (!lines || !Array.isArray(lines) || lines.length === 0) {
      throw new Error('No sale lines provided');
    }
    return withTx(() => {
      const saleId = crypto.randomUUID();

      const getProduct = db.prepare('SELECT id, price, tax_rate, stock_qty FROM products WHERE id = ?');
      const updateStock = db.prepare('UPDATE products SET stock_qty = stock_qty - ?, version = version + 1, updated_at = ? WHERE id = ?');
      const insertLine = db.prepare(`INSERT INTO sale_lines (id, sale_id, product_id, qty, unit_price, tax_rate, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?)`);
      const insertMovement = db.prepare(`INSERT INTO inventory_movements (id, product_id, delta, reason, ref_id, created_at, origin_device)
        VALUES (?, ?, ?, 'sale', ?, ?, ?)`);
      const insertSaleOpen = db.prepare(`INSERT INTO sales (id, customer_id, total, paid, status, created_at, closed_at, origin_device, version, updated_at, payment_method)
        VALUES (?, ?, 0, 0, 'open', ?, NULL, ?, 1, ?, NULL)`);
      const closeSale = db.prepare(`UPDATE sales SET total = ?, paid = ?, status = 'closed', closed_at = ?, version = version + 1, updated_at = ?, payment_method = ? WHERE id = ?`);

      // Insert the sale first to satisfy immediate FK on sale_lines.sale_id
      insertSaleOpen.run(saleId, customer_id, now, deviceId, now);

      let subtotal = 0;
      let tax = 0;
      for (const l of lines) {
        const p = getProduct.get(l.product_id) as any;
        if (!p) throw new Error('Product not found: ' + l.product_id);
        if (p.stock_qty < l.qty) throw new Error('Insufficient stock for product ' + l.product_id);
        const unit = Number(p.price) || 0;
        const tr = Number(p.tax_rate) || 0;
        const lineSubtotal = unit * l.qty;
        const lineTax = lineSubtotal * tr;
        subtotal += lineSubtotal;
        tax += lineTax;
        const lineTotal = lineSubtotal + lineTax;
        insertLine.run(crypto.randomUUID(), saleId, l.product_id, l.qty, unit, tr, lineTotal);
        updateStock.run(l.qty, now, l.product_id);
        insertMovement.run(crypto.randomUUID(), l.product_id, -Math.abs(l.qty), saleId, now, deviceId);
      }

      const total = Math.max(0, subtotal + tax - (Number(discount) || 0));
      const paidAmount = Math.max(0, Number((payload as any)?.payment?.amount) || total);
      const method = (payload as any)?.payment?.method || 'cash';
      closeSale.run(total, paidAmount, now, now, method, saleId);

      return { sale_id: saleId, total, subtotal, tax, paid: paidAmount, discount: Number(discount) || 0, method };
    });
  });

  // Orders / Sales queries
  ipcMain.handle('sales:list', (_evt, filters: { from?: string, to?: string } = {}) => {
    const from = filters?.from || '1970-01-01T00:00:00.000Z';
    const to = filters?.to || '9999-12-31T23:59:59.999Z';
    const stmt = db.prepare(`
      SELECT id, total, paid, payment_method, created_at, closed_at
      FROM sales
      WHERE status = 'closed' AND closed_at BETWEEN ? AND ?
      ORDER BY datetime(closed_at) DESC
    `);
    const rows = stmt.all(from, to) as Array<any>;
    return rows.map(r => ({
      id: r.id,
      date: r.closed_at || r.created_at,
      total: Number(r.total) || 0,
      paid: Number(r.paid) || 0,
      change: Math.max(0, (Number(r.paid) || 0) - (Number(r.total) || 0)),
      method: r.payment_method || 'cash'
    }));
  });

  ipcMain.handle('sales:detail', (_evt, saleId: string) => {
    if (!saleId) return null;
    const sale = db.prepare('SELECT id, total, paid, payment_method, created_at, closed_at FROM sales WHERE id = ?').get(saleId) as any;
    if (!sale) return null;
    const lines = db.prepare(`
      SELECT sl.id, sl.qty, sl.unit_price, sl.tax_rate, sl.line_total, p.name, p.sku
      FROM sale_lines sl
      JOIN products p ON p.id = sl.product_id
      WHERE sl.sale_id = ?
      ORDER BY p.name
    `).all(saleId) as any[];
    return { sale, lines };
  });

  ipcMain.handle('sales:summary', (_evt, filters: { from?: string, to?: string } = {}) => {
    const from = filters?.from || '1970-01-01T00:00:00.000Z';
    const to = filters?.to || '9999-12-31T23:59:59.999Z';
    const totals = db.prepare(`SELECT COALESCE(SUM(total),0) AS sales, COUNT(*) AS tx
      FROM sales WHERE status='closed' AND closed_at BETWEEN ? AND ?`).get(from, to) as any;
    const items = db.prepare(`SELECT COALESCE(SUM(sl.qty),0) AS items
      FROM sale_lines sl
      WHERE sl.sale_id IN (SELECT id FROM sales WHERE status='closed' AND closed_at BETWEEN ? AND ?)`)
      .get(from, to) as any;
    const productsActive = db.prepare(`SELECT COUNT(*) AS c FROM products WHERE active = 1`).get() as any;
    const productStats = db.prepare(`
      SELECT p.id, p.name, COALESCE(SUM(sl.qty),0) AS sold, p.stock_qty AS available, COALESCE(SUM(sl.line_total),0) AS sales
      FROM products p
      LEFT JOIN sale_lines sl ON sl.product_id = p.id AND sl.sale_id IN (
        SELECT id FROM sales WHERE status='closed' AND closed_at BETWEEN ? AND ?
      )
      GROUP BY p.id
      HAVING sold > 0
      ORDER BY sold DESC
      LIMIT 200
    `).all(from, to) as any[];
    return {
      salesAmount: Number(totals?.sales) || 0,
      salesCount: Number(totals?.tx) || 0,
      itemsSold: Number(items?.items) || 0,
      productsCount: Number(productsActive?.c) || 0,
      productStats
    };
  });

  // Cashiers
  ipcMain.handle('cashiers:list', () => {
    return db.prepare('SELECT id, name, created_at FROM cashiers ORDER BY name').all();
  });

  ipcMain.handle('cashiers:create', (_evt, payload: { name: string, pin: string }) => {
    const name = (payload?.name || '').trim();
    const pin = String(payload?.pin || '').trim();
    if (!name) throw new Error('Name is required');
    if (!pin || pin.length < 4) throw new Error('PIN must be at least 4 digits');
    const pinHash = createHash('sha256').update(pin).digest('hex');
    const now = nowIso();
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO cashiers (id, name, pin_hash, created_at) VALUES (?, ?, ?, ?)').run(id, name, pinHash, now);
    return { id, name };
  });

  ipcMain.handle('cashiers:verify', (_evt, payload: { cashier_id: string, pin: string }) => {
    const cashierId = payload?.cashier_id;
    const pin = String(payload?.pin || '');
    if (!cashierId || !pin) return { ok: false };
    const row = db.prepare('SELECT id, name, pin_hash FROM cashiers WHERE id = ?').get(cashierId) as any;
    if (!row) return { ok: false };
    const pinHash = createHash('sha256').update(pin).digest('hex');
    const ok = pinHash === row.pin_hash;
    return { ok, name: row.name };
  });
}
