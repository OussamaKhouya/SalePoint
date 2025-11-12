package com.salepoint.sync.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.salepoint.sync.support.FlexibleInstantDeserializer;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.UUID;

public class ChangeEnvelope {
    @NotNull
    private UUID changeId;
    @NotBlank
    private String entityType;
    @NotNull
    private UUID entityId;
    @NotBlank
    private String op; // I/U/D
    @NotNull
    private Integer version;
    private JsonNode payload;
    @NotNull
    @JsonDeserialize(using = FlexibleInstantDeserializer.class)
    private Instant changedAt;

    public UUID getChangeId() { return changeId; }
    public void setChangeId(UUID changeId) { this.changeId = changeId; }
    public String getEntityType() { return entityType; }
    public void setEntityType(String entityType) { this.entityType = entityType; }
    public UUID getEntityId() { return entityId; }
    public void setEntityId(UUID entityId) { this.entityId = entityId; }
    public String getOp() { return op; }
    public void setOp(String op) { this.op = op; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public JsonNode getPayload() { return payload; }
    public void setPayload(JsonNode payload) { this.payload = payload; }
    public Instant getChangedAt() { return changedAt; }
    public void setChangedAt(Instant changedAt) { this.changedAt = changedAt; }
}
