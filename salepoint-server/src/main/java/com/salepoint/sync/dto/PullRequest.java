package com.salepoint.sync.dto;

import jakarta.validation.constraints.NotBlank;

public class PullRequest {
    @NotBlank
    private String deviceId;
    private String since; // opaque checkpoint

    public String getDeviceId() { return deviceId; }
    public void setDeviceId(String deviceId) { this.deviceId = deviceId; }
    public String getSince() { return since; }
    public void setSince(String since) { this.since = since; }
}

