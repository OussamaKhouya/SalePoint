package com.salepoint.sync;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.salepoint.sync.dto.ChangeEnvelope;
import com.salepoint.sync.dto.PullRequest;
import com.salepoint.sync.dto.PullResponse;
import com.salepoint.sync.dto.PushRequest;
import com.salepoint.sync.dto.PushResponse;
import com.salepoint.sync.dto.ProductBootstrap;
import com.salepoint.sync.dto.CashierBootstrap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class SyncService {
    private static final Logger log = LoggerFactory.getLogger(SyncService.class);

    private static final int PULL_PAGE_SIZE = 500;
    private static final DateTimeFormatter LEGACY_TIMESTAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final String PRODUCT_UPSERT = """
        INSERT INTO products (id, sku, name, price, tax_rate, stock_qty, active, version, updated_at, origin_device)
        VALUES (:id, :sku, :name, :price, :tax_rate, :stock_qty, :active, :version, :updated_at, :origin_device)
        ON DUPLICATE KEY UPDATE
            sku = VALUES(sku),
            name = VALUES(name),
            price = VALUES(price),
            tax_rate = VALUES(tax_rate),
            stock_qty = VALUES(stock_qty),
            active = VALUES(active),
            version = VALUES(version),
            updated_at = VALUES(updated_at),
            origin_device = VALUES(origin_device)
        """;

    private static final String CUSTOMER_UPSERT = """
        INSERT INTO customers (id, name, email, phone, loyalty_points, version, updated_at, origin_device)
        VALUES (:id, :name, :email, :phone, :loyalty_points, :version, :updated_at, :origin_device)
        ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            email = VALUES(email),
            phone = VALUES(phone),
            loyalty_points = VALUES(loyalty_points),
            version = VALUES(version),
            updated_at = VALUES(updated_at),
            origin_device = VALUES(origin_device)
        """;

    private static final String SALE_UPSERT = """
        INSERT INTO sales (id, customer_id, total, paid, status, created_at, closed_at, origin_device, version, updated_at)
        VALUES (:id, :customer_id, :total, :paid, :status, :created_at, :closed_at, :origin_device, :version, :updated_at)
        ON DUPLICATE KEY UPDATE
            customer_id = VALUES(customer_id),
            total = VALUES(total),
            paid = VALUES(paid),
            status = VALUES(status),
            created_at = VALUES(created_at),
            closed_at = VALUES(closed_at),
            origin_device = VALUES(origin_device),
            version = VALUES(version),
            updated_at = VALUES(updated_at)
        """;

    private static final String INVENTORY_MOVEMENT_UPSERT = """
        INSERT INTO inventory_movements (id, product_id, delta, reason, ref_id, created_at, origin_device)
        VALUES (:id, :product_id, :delta, :reason, :ref_id, :created_at, :origin_device)
        ON DUPLICATE KEY UPDATE
            product_id = VALUES(product_id),
            delta = VALUES(delta),
            reason = VALUES(reason),
            ref_id = VALUES(ref_id),
            created_at = VALUES(created_at),
            origin_device = VALUES(origin_device)
        """;

    private static final String SALE_LINE_UPSERT = """
        INSERT INTO sale_lines (id, sale_id, product_id, qty, unit_price, tax_rate, line_total)
        VALUES (:id, :sale_id, :product_id, :qty, :unit_price, :tax_rate, :line_total)
        ON DUPLICATE KEY UPDATE
            sale_id = VALUES(sale_id),
            product_id = VALUES(product_id),
            qty = VALUES(qty),
            unit_price = VALUES(unit_price),
            tax_rate = VALUES(tax_rate),
            line_total = VALUES(line_total)
        """;

    private static final String CASHIER_UPSERT = """
        INSERT INTO cashiers (id, name, pin_hash, created_at)
        VALUES (:id, :name, :pin_hash, :created_at)
        ON DUPLICATE KEY UPDATE
            name = VALUES(name),
            pin_hash = VALUES(pin_hash),
            created_at = VALUES(created_at)
        """;

    private static final String INSERT_CHANGE_LOG = """
        INSERT INTO server_change_log (change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at)
        VALUES (:change_id, :entity_type, :entity_id, :op, :version, CAST(:payload AS JSON), :origin_device, :changed_at)
        """;

    private final NamedParameterJdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    public SyncService(NamedParameterJdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    public List<ProductBootstrap> bootstrapProducts() {
        String sql = "SELECT id, sku, name, price, tax_rate, stock_qty, active, version, updated_at, origin_device FROM products ORDER BY updated_at DESC, name";
        RowMapper<ProductBootstrap> mapper = (rs, rowNum) -> {
            ProductBootstrap p = new ProductBootstrap();
            p.setId(rs.getString("id"));
            p.setSku(rs.getString("sku"));
            p.setName(rs.getString("name"));
            p.setPrice(rs.getBigDecimal("price"));
            p.setTax_rate(rs.getBigDecimal("tax_rate"));
            p.setStock_qty(rs.getBigDecimal("stock_qty"));
            p.setActive(rs.getBoolean("active"));
            p.setVersion(rs.getInt("version"));
            p.setUpdated_at(rs.getTimestamp("updated_at").toInstant());
            p.setOrigin_device(rs.getString("origin_device"));
            return p;
        };
        return jdbcTemplate.getJdbcTemplate().query(sql, mapper);
    }

    public java.util.List<com.salepoint.sync.dto.CashierBootstrap> bootstrapCashiers() {
        String sql = "SELECT id, name, pin_hash, created_at FROM cashiers ORDER BY name";
        return jdbcTemplate.getJdbcTemplate().query(sql, (rs, rowNum) -> {
            com.salepoint.sync.dto.CashierBootstrap c = new com.salepoint.sync.dto.CashierBootstrap();
            c.setId(rs.getString("id"));
            c.setName(rs.getString("name"));
            c.setPin_hash(rs.getString("pin_hash"));
            c.setCreated_at(rs.getTimestamp("created_at").toInstant());
            return c;
        });
    }

    @Transactional
    public PushResponse applyChanges(PushRequest req) {
        PushResponse response = new PushResponse();
        if (req == null || req.getChanges() == null || req.getChanges().isEmpty()) {
            response.setServerCheckpoint(currentCheckpoint());
            return response;
        }

        final int total = req.getChanges().size();
        log.debug("[sync] push received: {} changes from device {}", total, req.getDeviceId());

        List<String> accepted = new ArrayList<>();
        List<PushResponse.Rejection> rejected = new ArrayList<>();

        // Apply in dependency-friendly order: products/customers -> sales -> inventory
        List<ChangeEnvelope> products = new ArrayList<>();
        List<ChangeEnvelope> customers = new ArrayList<>();
        List<ChangeEnvelope> cashiers = new ArrayList<>();
        List<ChangeEnvelope> sales = new ArrayList<>();
        List<ChangeEnvelope> saleLines = new ArrayList<>();
        List<ChangeEnvelope> inventory = new ArrayList<>();
        for (ChangeEnvelope c : req.getChanges()) {
            String t = c.getEntityType() == null ? "" : c.getEntityType().toLowerCase();
            switch (t) {
                case "product" -> products.add(c);
                case "customer" -> customers.add(c);
                case "cashier" -> cashiers.add(c);
                case "sale" -> sales.add(c);
                case "sale_line" -> saleLines.add(c);
                case "inventory_movement" -> inventory.add(c);
                default -> products.add(c); // treat unknown early
            }
        }

        applyBatch(req.getDeviceId(), products, accepted, rejected);
        applyBatch(req.getDeviceId(), customers, accepted, rejected);
        applyBatch(req.getDeviceId(), cashiers, accepted, rejected);
        applyBatch(req.getDeviceId(), sales, accepted, rejected);
        applyBatch(req.getDeviceId(), saleLines, accepted, rejected);
        applyBatch(req.getDeviceId(), inventory, accepted, rejected);

        if (!rejected.isEmpty()) {
            int cap = Math.min(3, rejected.size());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < cap; i++) {
                PushResponse.Rejection r = rejected.get(i);
                sb.append("[").append(r.getChangeId()).append("] ").append(r.getReason());
                if (i < cap - 1) sb.append("; ");
            }
            log.debug("[sync] push summary: accepted={}, rejected={} (sample: {})", accepted.size(), rejected.size(), sb.toString());
        } else {
            log.debug("[sync] push summary: accepted={}, rejected=0", accepted.size());
        }

        response.setAccepted(accepted);
        response.setRejected(rejected);
        response.setServerCheckpoint(currentCheckpoint());
        return response;
    }

    private void applyBatch(String deviceId, List<ChangeEnvelope> list, List<String> accepted, List<PushResponse.Rejection> rejected) {
        for (ChangeEnvelope change : list) {
            try {
                boolean applied = handleChange(deviceId, change);
                if (applied) {
                    accepted.add(change.getChangeId().toString());
                } else {
                    rejected.add(new PushResponse.Rejection(
                            change.getChangeId().toString(),
                            "Superseded by newer version"));
                }
            } catch (Exception ex) {
                String id = change.getChangeId() != null ? change.getChangeId().toString() : "unknown";
                String reason = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
                rejected.add(new PushResponse.Rejection(id, reason));
                log.debug("[sync] reject change {} type={} reason={}", id, change.getEntityType(), reason);
            }
        }
    }

    public PullResponse getChangesSince(PullRequest req) {
        long since = parseCheckpoint(req != null ? req.getSince() : null);
        String sql = """
            SELECT id, change_id, entity_type, entity_id, op, version, payload, origin_device, changed_at
            FROM server_change_log
            WHERE id > :since
            ORDER BY id ASC
            LIMIT :limit
            """;

        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("since", since)
                .addValue("limit", PULL_PAGE_SIZE);

        List<ChangeEnvelope> changes = new ArrayList<>();
        final long[] lastSeenId = {since};

        jdbcTemplate.query(sql, params, rs -> {
            ChangeEnvelope env = new ChangeEnvelope();
            env.setChangeId(UUID.fromString(rs.getString("change_id")));
            env.setEntityType(rs.getString("entity_type"));
            env.setEntityId(UUID.fromString(rs.getString("entity_id")));
            env.setOp(rs.getString("op"));
            env.setVersion(rs.getInt("version"));
            String payload = rs.getString("payload");
            if (payload != null) {
                try {
                    env.setPayload(objectMapper.readTree(payload));
                } catch (JsonProcessingException e) {
                    throw new RuntimeException(e);
                }
            }
            env.setChangedAt(rs.getTimestamp("changed_at").toInstant());
            changes.add(env);
            lastSeenId[0] = rs.getLong("id");
        });

        PullResponse response = new PullResponse();
        response.setChanges(changes);
        response.setServerCheckpoint(Long.toString(lastSeenId[0]));
        return response;
    }

    private boolean handleChange(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        if (change == null || change.getEntityType() == null) {
            return false;
        }
        String type = change.getEntityType().toLowerCase();
        return switch (type) {
            case "product" -> upsertProduct(deviceId, change);
            case "customer" -> upsertCustomer(deviceId, change);
            case "sale" -> upsertSale(deviceId, change);
            case "sale_line" -> upsertSaleLine(deviceId, change);
            case "inventory_movement" -> upsertInventoryMovement(deviceId, change);
            case "cashier" -> upsertCashier(deviceId, change);
            default -> false;
        };
    }

    private boolean upsertProduct(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        Integer existingVersion = fetchVersion("products", change.getEntityId());
        if (!isNewer(change.getVersion(), existingVersion)) {
            return false;
        }

        if (isDelete(change)) {
            deleteEntity("products", change.getEntityId());
            recordChange(deviceId, change, null);
            return true;
        }

        JsonNode payload = requirePayload(change);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("sku", text(payload, "sku"))
                .addValue("name", text(payload, "name"))
                .addValue("price", decimal(payload, "price"))
                .addValue("tax_rate", decimal(payload, "tax_rate"))
                .addValue("stock_qty", decimal(payload, "stock_qty"))
                .addValue("active", payload.path("active").asBoolean(true))
                .addValue("version", change.getVersion())
                .addValue("updated_at", instant(payload, "updated_at", change.getChangedAt()))
                .addValue("origin_device", resolveOriginDevice(deviceId, payload));

        jdbcTemplate.update(PRODUCT_UPSERT, params);
        recordChange(deviceId, change, payload);
        return true;
    }

    private boolean upsertCustomer(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        Integer existingVersion = fetchVersion("customers", change.getEntityId());
        if (!isNewer(change.getVersion(), existingVersion)) {
            return false;
        }

        if (isDelete(change)) {
            deleteEntity("customers", change.getEntityId());
            recordChange(deviceId, change, null);
            return true;
        }

        JsonNode payload = requirePayload(change);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("name", text(payload, "name"))
                .addValue("email", text(payload, "email"))
                .addValue("phone", text(payload, "phone"))
                .addValue("loyalty_points", integer(payload, "loyalty_points"))
                .addValue("version", change.getVersion())
                .addValue("updated_at", instant(payload, "updated_at", change.getChangedAt()))
                .addValue("origin_device", resolveOriginDevice(deviceId, payload));

        jdbcTemplate.update(CUSTOMER_UPSERT, params);
        recordChange(deviceId, change, payload);
        return true;
    }

    private boolean upsertSale(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        Integer existingVersion = fetchVersion("sales", change.getEntityId());
        if (!isNewer(change.getVersion(), existingVersion)) {
            return false;
        }

        if (isDelete(change)) {
            // Remove dependent lines first to satisfy FK constraint
            MapSqlParameterSource params = new MapSqlParameterSource().addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null);
            jdbcTemplate.update("DELETE FROM sale_lines WHERE sale_id = :id", params);
            jdbcTemplate.update("DELETE FROM sales WHERE id = :id", params);
            recordChange(deviceId, change, null);
            return true;
        }

        JsonNode payload = requirePayload(change);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("customer_id", uuid(payload, "customer_id") != null ? uuid(payload, "customer_id").toString() : null)
                .addValue("total", decimal(payload, "total"))
                .addValue("paid", decimal(payload, "paid"))
                .addValue("status", text(payload, "status"))
                .addValue("created_at", instant(payload, "created_at", change.getChangedAt()))
                .addValue("closed_at", instant(payload, "closed_at", null))
                .addValue("origin_device", resolveOriginDevice(deviceId, payload))
                .addValue("version", change.getVersion())
                .addValue("updated_at", instant(payload, "updated_at", change.getChangedAt()));

        jdbcTemplate.update(SALE_UPSERT, params);
        recordChange(deviceId, change, payload);
        return true;
    }

    private boolean upsertInventoryMovement(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        if (isDelete(change)) {
            deleteEntity("inventory_movements", change.getEntityId());
            recordChange(deviceId, change, null);
            return true;
        }

        JsonNode payload = requirePayload(change);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("product_id", uuid(payload, "product_id") != null ? uuid(payload, "product_id").toString() : null)
                .addValue("delta", decimal(payload, "delta"))
                .addValue("reason", text(payload, "reason"))
                .addValue("ref_id", uuid(payload, "ref_id") != null ? uuid(payload, "ref_id").toString() : null)
                .addValue("created_at", instant(payload, "created_at", change.getChangedAt()))
                .addValue("origin_device", resolveOriginDevice(deviceId, payload));

        jdbcTemplate.update(INVENTORY_MOVEMENT_UPSERT, params);
        recordChange(deviceId, change, payload);
        return true;
    }

    private boolean upsertSaleLine(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        if (isDelete(change)) {
            deleteEntity("sale_lines", change.getEntityId());
            recordChange(deviceId, change, null);
            return true;
        }

        JsonNode payload = requirePayload(change);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("sale_id", uuid(payload, "sale_id") != null ? uuid(payload, "sale_id").toString() : null)
                .addValue("product_id", uuid(payload, "product_id") != null ? uuid(payload, "product_id").toString() : null)
                .addValue("qty", decimal(payload, "qty"))
                .addValue("unit_price", decimal(payload, "unit_price"))
                .addValue("tax_rate", decimal(payload, "tax_rate"))
                .addValue("line_total", decimal(payload, "line_total"));

        jdbcTemplate.update(SALE_LINE_UPSERT, params);
        recordChange(deviceId, change, payload);
        return true;
    }

    private boolean upsertCashier(String deviceId, ChangeEnvelope change) throws JsonProcessingException {
        if (isDelete(change)) {
            deleteEntity("cashiers", change.getEntityId());
            recordChange(deviceId, change, null);
            return true;
        }
        JsonNode payload = requirePayload(change);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("name", text(payload, "name"))
                .addValue("pin_hash", text(payload, "pin_hash"))
                .addValue("created_at", instant(payload, "created_at", change.getChangedAt()));
        jdbcTemplate.update(CASHIER_UPSERT, params);
        recordChange(deviceId, change, payload);
        return true;
    }

    private void deleteEntity(String table, UUID id) {
        MapSqlParameterSource params = new MapSqlParameterSource().addValue("id", id != null ? id.toString() : null);
        jdbcTemplate.update("DELETE FROM " + table + " WHERE id = :id", params);
    }

    private Integer fetchVersion(String table, UUID id) {
        MapSqlParameterSource params = new MapSqlParameterSource().addValue("id", id != null ? id.toString() : null);
        List<Integer> versions = jdbcTemplate.query(
                "SELECT version FROM " + table + " WHERE id = :id",
                params,
                (rs, rowNum) -> rs.getInt("version"));
        return versions.isEmpty() ? null : versions.getFirst();
    }

    private boolean isNewer(Integer incoming, Integer existing) {
        if (incoming == null) {
            return true;
        }
        return existing == null || incoming >= existing;
    }

    private boolean isDelete(ChangeEnvelope change) {
        return "D".equalsIgnoreCase(change.getOp());
    }

    private JsonNode requirePayload(ChangeEnvelope change) {
        if (change.getPayload() == null) {
            throw new IllegalArgumentException("Payload required for non-delete change");
        }
        return change.getPayload();
    }

    private void recordChange(String defaultDevice, ChangeEnvelope change, JsonNode payload) throws JsonProcessingException {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("change_id", change.getChangeId() != null ? change.getChangeId().toString() : null)
                .addValue("entity_type", change.getEntityType())
                .addValue("entity_id", change.getEntityId() != null ? change.getEntityId().toString() : null)
                .addValue("op", change.getOp())
                .addValue("version", Optional.ofNullable(change.getVersion()).orElse(0))
                .addValue("payload", payload == null ? null : objectMapper.writeValueAsString(payload), Types.OTHER)
                .addValue("origin_device", resolveOriginDevice(defaultDevice, payload))
                .addValue("changed_at", Optional.ofNullable(change.getChangedAt()).orElse(Instant.now()));
        jdbcTemplate.update(INSERT_CHANGE_LOG, params);
    }

    private String resolveOriginDevice(String fallback, JsonNode payload) {
        if (payload != null && payload.hasNonNull("origin_device")) {
            return payload.get("origin_device").asText();
        }
        return fallback != null ? fallback : "unknown";
    }

    private BigDecimal decimal(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return BigDecimal.ZERO;
        }
        return node.get(field).decimalValue();
    }

    private Integer integer(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return null;
        }
        return node.get(field).asInt();
    }

    private String text(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return null;
        }
        return node.get(field).asText();
    }

    private UUID uuid(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return null;
        }
        return UUID.fromString(node.get(field).asText());
    }

    private Instant instant(JsonNode node, String field, Instant fallback) {
        if (node != null && node.has(field) && !node.get(field).isNull()) {
            String value = node.get(field).asText();
            try {
                return Instant.parse(value);
            } catch (DateTimeParseException primary) {
                try {
                    LocalDateTime legacy = LocalDateTime.parse(value, LEGACY_TIMESTAMP);
                    return legacy.toInstant(ZoneOffset.UTC);
                } catch (DateTimeParseException ignore) {
                    // fall through to fallback
                }
            }
        }
        return fallback;
    }

    private String currentCheckpoint() {
        Long value = jdbcTemplate.getJdbcTemplate()
                .queryForObject("SELECT COALESCE(MAX(id), 0) FROM server_change_log", Long.class);
        return Long.toString(value == null ? 0L : value);
    }

    private long parseCheckpoint(String checkpoint) {
        if (checkpoint == null || checkpoint.isBlank()) {
            return 0L;
        }
        try {
            return Long.parseLong(checkpoint);
        } catch (NumberFormatException ex) {
            return 0L;
        }
    }
}
