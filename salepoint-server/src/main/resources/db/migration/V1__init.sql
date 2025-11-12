-- Core entities (MySQL)
CREATE TABLE IF NOT EXISTS products (
  id CHAR(36) PRIMARY KEY,
  sku VARCHAR(255) UNIQUE,
  name VARCHAR(255),
  price DECIMAL(10,2),
  tax_rate DECIMAL(5,4),
  stock_qty DECIMAL(12,3) NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL,
  origin_device VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(64),
  loyalty_points INT NOT NULL DEFAULT 0,
  version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL,
  origin_device VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id CHAR(36) PRIMARY KEY,
  customer_id CHAR(36) NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid DECIMAL(12,2) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMP NOT NULL,
  closed_at TIMESTAMP NULL,
  origin_device VARCHAR(255) NOT NULL,
  version INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL,
  CONSTRAINT fk_sales_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE TABLE IF NOT EXISTS sale_lines (
  id CHAR(36) PRIMARY KEY,
  sale_id CHAR(36) NOT NULL,
  product_id CHAR(36) NOT NULL,
  qty DECIMAL(12,3) NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  tax_rate DECIMAL(5,4) NOT NULL,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_lines_sale FOREIGN KEY (sale_id) REFERENCES sales(id),
  CONSTRAINT fk_lines_product FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id CHAR(36) PRIMARY KEY,
  product_id CHAR(36) NOT NULL,
  delta DECIMAL(12,3) NOT NULL,
  reason VARCHAR(64) NOT NULL,
  ref_id CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL,
  origin_device VARCHAR(255) NOT NULL,
  CONSTRAINT fk_mov_product FOREIGN KEY (product_id) REFERENCES products(id)
);

-- Server change log for pull operations and delete tombstones
CREATE TABLE IF NOT EXISTS server_change_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  change_id CHAR(36) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id CHAR(36) NOT NULL,
  op VARCHAR(1) NOT NULL,
  version INT NOT NULL,
  payload JSON,
  origin_device VARCHAR(255) NOT NULL,
  changed_at TIMESTAMP NOT NULL,
  KEY idx_server_change_log_changed_at (changed_at),
  KEY idx_server_change_log_entity (entity_type, entity_id)
);
