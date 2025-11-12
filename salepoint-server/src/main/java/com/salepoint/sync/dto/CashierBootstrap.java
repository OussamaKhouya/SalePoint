package com.salepoint.sync.dto;

import java.time.Instant;

public class CashierBootstrap {
    private String id;
    private String name;
    private String pin_hash;
    private Instant created_at;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getPin_hash() { return pin_hash; }
    public void setPin_hash(String pin_hash) { this.pin_hash = pin_hash; }
    public Instant getCreated_at() { return created_at; }
    public void setCreated_at(Instant created_at) { this.created_at = created_at; }
}

