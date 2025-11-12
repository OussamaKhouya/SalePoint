package com.salepoint.sync.dto;

import java.math.BigDecimal;
import java.time.Instant;

public class ProductBootstrap {
    private String id;
    private String sku;
    private String name;
    private BigDecimal price;
    private BigDecimal tax_rate;
    private BigDecimal stock_qty;
    private boolean active;
    private int version;
    private Instant updated_at;
    private String origin_device;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getPrice() { return price; }
    public void setPrice(BigDecimal price) { this.price = price; }
    public BigDecimal getTax_rate() { return tax_rate; }
    public void setTax_rate(BigDecimal tax_rate) { this.tax_rate = tax_rate; }
    public BigDecimal getStock_qty() { return stock_qty; }
    public void setStock_qty(BigDecimal stock_qty) { this.stock_qty = stock_qty; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public int getVersion() { return version; }
    public void setVersion(int version) { this.version = version; }
    public Instant getUpdated_at() { return updated_at; }
    public void setUpdated_at(Instant updated_at) { this.updated_at = updated_at; }
    public String getOrigin_device() { return origin_device; }
    public void setOrigin_device(String origin_device) { this.origin_device = origin_device; }
}

