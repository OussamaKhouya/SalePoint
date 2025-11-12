package com.salepoint.sync.dto;

import java.util.ArrayList;
import java.util.List;

public class PullResponse {
    private List<ChangeEnvelope> changes = new ArrayList<>();
    private String serverCheckpoint;

    public List<ChangeEnvelope> getChanges() { return changes; }
    public void setChanges(List<ChangeEnvelope> changes) { this.changes = changes; }
    public String getServerCheckpoint() { return serverCheckpoint; }
    public void setServerCheckpoint(String serverCheckpoint) { this.serverCheckpoint = serverCheckpoint; }
}

