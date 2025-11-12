-- Create cashiers table and backfill change log

CREATE TABLE IF NOT EXISTS cashiers (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  pin_hash VARCHAR(128) NOT NULL,
  created_at TIMESTAMP NOT NULL
);

-- Backfill existing rows into server_change_log so new clients can pull/bootstrap
INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
SELECT
  UUID(),
  'cashier',
  c.id,
  'I',
  0,
  JSON_OBJECT(
    'id', c.id,
    'name', c.name,
    'pin_hash', c.pin_hash,
    'created_at', c.created_at
  ),
  'server',
  c.created_at
FROM cashiers c
WHERE NOT EXISTS (
  SELECT 1 FROM server_change_log l WHERE l.entity_type = 'cashier' AND l.entity_id = c.id
);

