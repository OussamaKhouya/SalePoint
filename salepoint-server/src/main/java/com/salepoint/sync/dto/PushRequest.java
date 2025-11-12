package com.salepoint.sync.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public class PushRequest {
    @NotBlank
    private String deviceId;
    @NotNull
    private List<ChangeEnvelope> changes;

    public String getDeviceId() { return deviceId; }
    public void setDeviceId(String deviceId) { this.deviceId = deviceId; }
    public List<ChangeEnvelope> getChanges() { return changes; }
    public void setChanges(List<ChangeEnvelope> changes) { this.changes = changes; }
}

