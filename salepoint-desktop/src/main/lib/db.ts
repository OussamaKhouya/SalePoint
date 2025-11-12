import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DB_DIR, 'salepoint.db');

export let db: Database.Database;

export function getDeviceId(): string {
  // Very simple device id persistence inside DB; could be strengthened later.
  const row = db.prepare('SELECT device_id FROM sync_state LIMIT 1').get() as { device_id?: string } | undefined;
  if (row?.device_id) return row.device_id;
  const id = crypto.randomUUID();
  db.prepare('INSERT OR REPLACE INTO sync_state (device_id, last_server_checkpoint, last_push_at, last_pull_at) VALUES (?, COALESCE((SELECT last_server_checkpoint FROM sync_state LIMIT 1), NULL), NULL, NULL)')
    .run(id);
  return id;
}

export async function initDb() {
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.exec(schemaSql);
  ensureProductExtraColumns();
  ensureSalesExtraColumns();
  ensureAppSettingsTable();
}

const schemaSql = `
BEGIN;

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT UNIQUE,
  name TEXT,
  price REAL,
  tax_rate REAL,
  stock_qty REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  origin_device TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cashiers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT,
  phone TEXT,
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  origin_device TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  total REAL NOT NULL DEFAULT 0,
  paid REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  closed_at TEXT,
  origin_device TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE TABLE IF NOT EXISTS sale_lines (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  qty REAL NOT NULL,
  unit_price REAL NOT NULL,
  tax_rate REAL NOT NULL,
  line_total REAL NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES sales(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  delta REAL NOT NULL,
  reason TEXT NOT NULL,
  ref_id TEXT,
  created_at TEXT NOT NULL,
  origin_device TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS change_log (
  change_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL,
  version INTEGER NOT NULL,
  payload TEXT,
  origin_device TEXT NOT NULL,
  changed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  change_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  op TEXT NOT NULL,
  version INTEGER NOT NULL,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  device_id TEXT PRIMARY KEY,
  last_server_checkpoint TEXT,
  last_push_at TEXT,
  last_pull_at TEXT
);

-- App-level settings (key/value)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- Triggers for products
CREATE TRIGGER IF NOT EXISTS trg_products_insert AFTER INSERT ON products
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'product', NEW.id, 'I', NEW.version, json_object('id', NEW.id, 'sku', NEW.sku, 'name', NEW.name, 'price', NEW.price, 'tax_rate', NEW.tax_rate, 'stock_qty', NEW.stock_qty, 'active', NEW.active, 'updated_at', NEW.updated_at, 'origin_device', NEW.origin_device), NEW.origin_device, NEW.updated_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_products_update AFTER UPDATE ON products
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'product', NEW.id, 'U', NEW.version, json_object('id', NEW.id, 'sku', NEW.sku, 'name', NEW.name, 'price', NEW.price, 'tax_rate', NEW.tax_rate, 'stock_qty', NEW.stock_qty, 'active', NEW.active, 'updated_at', NEW.updated_at, 'origin_device', NEW.origin_device), NEW.origin_device, NEW.updated_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_products_delete AFTER DELETE ON products
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'product', OLD.id, 'D', OLD.version, NULL, OLD.origin_device, datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

-- Triggers for customers
CREATE TRIGGER IF NOT EXISTS trg_customers_insert AFTER INSERT ON customers
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'customer', NEW.id, 'I', NEW.version, json_object('id', NEW.id, 'name', NEW.name, 'email', NEW.email, 'phone', NEW.phone, 'loyalty_points', NEW.loyalty_points, 'version', NEW.version, 'updated_at', NEW.updated_at, 'origin_device', NEW.origin_device), NEW.origin_device, NEW.updated_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

-- Triggers for cashiers
CREATE TRIGGER IF NOT EXISTS trg_cashiers_insert AFTER INSERT ON cashiers
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'cashier', NEW.id, 'I', 0, json_object('id', NEW.id, 'name', NEW.name, 'pin_hash', NEW.pin_hash, 'created_at', NEW.created_at), (SELECT device_id FROM sync_state LIMIT 1), NEW.created_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_cashiers_update AFTER UPDATE ON cashiers
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'cashier', NEW.id, 'U', 0, json_object('id', NEW.id, 'name', NEW.name, 'pin_hash', NEW.pin_hash, 'created_at', NEW.created_at), (SELECT device_id FROM sync_state LIMIT 1), datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_cashiers_delete AFTER DELETE ON cashiers
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'cashier', OLD.id, 'D', 0, NULL, (SELECT device_id FROM sync_state LIMIT 1), datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_customers_update AFTER UPDATE ON customers
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'customer', NEW.id, 'U', NEW.version, json_object('id', NEW.id, 'name', NEW.name, 'email', NEW.email, 'phone', NEW.phone, 'loyalty_points', NEW.loyalty_points, 'version', NEW.version, 'updated_at', NEW.updated_at, 'origin_device', NEW.origin_device), NEW.origin_device, NEW.updated_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_customers_delete AFTER DELETE ON customers
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'customer', OLD.id, 'D', OLD.version, NULL, OLD.origin_device, datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

-- Triggers for sales
CREATE TRIGGER IF NOT EXISTS trg_sales_insert AFTER INSERT ON sales
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'sale', NEW.id, 'I', NEW.version, json_object('id', NEW.id, 'customer_id', NEW.customer_id, 'total', NEW.total, 'paid', NEW.paid, 'status', NEW.status, 'created_at', NEW.created_at, 'closed_at', NEW.closed_at, 'origin_device', NEW.origin_device, 'version', NEW.version, 'updated_at', NEW.updated_at), NEW.origin_device, NEW.updated_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

-- Triggers for sale_lines
CREATE TRIGGER IF NOT EXISTS trg_sale_lines_insert AFTER INSERT ON sale_lines
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'sale_line', NEW.id, 'I', 0, json_object('id', NEW.id, 'sale_id', NEW.sale_id, 'product_id', NEW.product_id, 'qty', NEW.qty, 'unit_price', NEW.unit_price, 'tax_rate', NEW.tax_rate, 'line_total', NEW.line_total), (SELECT device_id FROM sync_state LIMIT 1), datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_sale_lines_update AFTER UPDATE ON sale_lines
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'sale_line', NEW.id, 'U', 0, json_object('id', NEW.id, 'sale_id', NEW.sale_id, 'product_id', NEW.product_id, 'qty', NEW.qty, 'unit_price', NEW.unit_price, 'tax_rate', NEW.tax_rate, 'line_total', NEW.line_total), (SELECT device_id FROM sync_state LIMIT 1), datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_sale_lines_delete AFTER DELETE ON sale_lines
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'sale_line', OLD.id, 'D', 0, NULL, (SELECT device_id FROM sync_state LIMIT 1), datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_sales_update AFTER UPDATE ON sales
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'sale', NEW.id, 'U', NEW.version, json_object('id', NEW.id, 'customer_id', NEW.customer_id, 'total', NEW.total, 'paid', NEW.paid, 'status', NEW.status, 'created_at', NEW.created_at, 'closed_at', NEW.closed_at, 'origin_device', NEW.origin_device, 'version', NEW.version, 'updated_at', NEW.updated_at), NEW.origin_device, NEW.updated_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_sales_delete AFTER DELETE ON sales
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'sale', OLD.id, 'D', OLD.version, NULL, OLD.origin_device, datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

-- Triggers for inventory movements
CREATE TRIGGER IF NOT EXISTS trg_inventory_movements_insert AFTER INSERT ON inventory_movements
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'inventory_movement', NEW.id, 'I', 0, json_object('id', NEW.id, 'product_id', NEW.product_id, 'delta', NEW.delta, 'reason', NEW.reason, 'ref_id', NEW.ref_id, 'created_at', NEW.created_at, 'origin_device', NEW.origin_device), NEW.origin_device, NEW.created_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_inventory_movements_update AFTER UPDATE ON inventory_movements
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'inventory_movement', NEW.id, 'U', 0, json_object('id', NEW.id, 'product_id', NEW.product_id, 'delta', NEW.delta, 'reason', NEW.reason, 'ref_id', NEW.ref_id, 'created_at', NEW.created_at, 'origin_device', NEW.origin_device), NEW.origin_device, NEW.created_at);
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

CREATE TRIGGER IF NOT EXISTS trg_inventory_movements_delete AFTER DELETE ON inventory_movements
BEGIN
  INSERT INTO change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
  VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random()) % 4 + 1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
          'inventory_movement', OLD.id, 'D', 0, NULL, OLD.origin_device, datetime('now'));
  INSERT INTO outbox (change_id, entity_type, entity_id, op, version, payload, created_at)
  SELECT change_id, entity_type, entity_id, op, version, payload, changed_at FROM change_log WHERE rowid = last_insert_rowid();
END;

COMMIT;`;

export function nowIso() {
  return new Date().toISOString();
}

export function withTx<T>(fn: () => T): T {
  const tx = db.transaction(fn);
  return tx();
}

export function getAppSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value?: string } | undefined;
  return row?.value ?? null;
}

export function setAppSetting(key: string, value: string | null | undefined): void {
  if (value == null) {
    db.prepare('DELETE FROM app_settings WHERE key = ?').run(key);
  } else {
    db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, String(value));
  }
}

function ensureProductExtraColumns() {
  const cols = db.prepare("PRAGMA table_info(products)").all() as Array<{ name: string }>;
  const names = new Set(cols.map(c => c.name));
  if (!names.has('category')) {
    db.exec("ALTER TABLE products ADD COLUMN category TEXT");
  }
  if (!names.has('image_url')) {
    db.exec("ALTER TABLE products ADD COLUMN image_url TEXT");
  }
}

function ensureSalesExtraColumns() {
  const cols = db.prepare("PRAGMA table_info(sales)").all() as Array<{ name: string }>;
  const names = new Set(cols.map(c => c.name));
  if (!names.has('payment_method')) {
    db.exec("ALTER TABLE sales ADD COLUMN payment_method TEXT");
  }
}

function ensureAppSettingsTable() {
  // Table is created in schemaSql; no-op here, but kept for symmetry and possible migrations later.
}
