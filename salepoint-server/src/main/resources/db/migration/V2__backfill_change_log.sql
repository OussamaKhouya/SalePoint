-- Backfill server_change_log with current table contents so fresh clients can pull everything
-- MySQL-compatible syntax

-- Products
INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
SELECT
  UUID() AS change_id,
  'product' AS entity_type,
  p.id AS entity_id,
  'I' AS op,
  p.version,
  JSON_OBJECT(
    'id', p.id,
    'sku', p.sku,
    'name', p.name,
    'price', p.price,
    'tax_rate', p.tax_rate,
    'stock_qty', p.stock_qty,
    'active', p.active,
    'version', p.version,
    'updated_at', p.updated_at,
    'origin_device', p.origin_device
  ) AS payload,
  p.origin_device AS origin_device,
  p.updated_at AS changed_at
FROM products p
WHERE NOT EXISTS (
  SELECT 1 FROM server_change_log l WHERE l.entity_type = 'product' AND l.entity_id = p.id
);

-- Customers
INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
SELECT
  UUID(),
  'customer',
  c.id,
  'I',
  c.version,
  JSON_OBJECT(
    'id', c.id,
    'name', c.name,
    'email', c.email,
    'phone', c.phone,
    'loyalty_points', c.loyalty_points,
    'version', c.version,
    'updated_at', c.updated_at,
    'origin_device', c.origin_device
  ),
  c.origin_device,
  c.updated_at
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM server_change_log l WHERE l.entity_type = 'customer' AND l.entity_id = c.id
);

-- Sales
INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
SELECT
  UUID(),
  'sale',
  s.id,
  'I',
  s.version,
  JSON_OBJECT(
    'id', s.id,
    'customer_id', s.customer_id,
    'total', s.total,
    'paid', s.paid,
    'status', s.status,
    'created_at', s.created_at,
    'closed_at', s.closed_at,
    'origin_device', s.origin_device,
    'version', s.version,
    'updated_at', s.updated_at
  ),
  s.origin_device,
  s.updated_at
FROM sales s
WHERE NOT EXISTS (
  SELECT 1 FROM server_change_log l WHERE l.entity_type = 'sale' AND l.entity_id = s.id
);

-- Sale lines (no timestamps/origin_device column in table)
INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
SELECT
  UUID(),
  'sale_line',
  sl.id,
  'I',
  0,
  JSON_OBJECT(
    'id', sl.id,
    'sale_id', sl.sale_id,
    'product_id', sl.product_id,
    'qty', sl.qty,
    'unit_price', sl.unit_price,
    'tax_rate', sl.tax_rate,
    'line_total', sl.line_total
  ),
  'server',
  NOW()
FROM sale_lines sl
WHERE NOT EXISTS (
  SELECT 1 FROM server_change_log l WHERE l.entity_type = 'sale_line' AND l.entity_id = sl.id
);

-- Inventory movements
INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
SELECT
  UUID(),
  'inventory_movement',
  im.id,
  'I',
  0,
  JSON_OBJECT(
    'id', im.id,
    'product_id', im.product_id,
    'delta', im.delta,
    'reason', im.reason,
    'ref_id', im.ref_id,
    'created_at', im.created_at,
    'origin_device', im.origin_device
  ),
  im.origin_device,
  im.created_at
FROM inventory_movements im
WHERE NOT EXISTS (
  SELECT 1 FROM server_change_log l WHERE l.entity_type = 'inventory_movement' AND l.entity_id = im.id
);

