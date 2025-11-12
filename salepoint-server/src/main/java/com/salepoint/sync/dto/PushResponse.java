package com.salepoint.sync.dto;

import java.util.ArrayList;
import java.util.List;

public class PushResponse {
    private List<String> accepted = new ArrayList<>();
    private List<Rejection> rejected = new ArrayList<>();
    private String serverCheckpoint;

    public List<String> getAccepted() { return accepted; }
    public void setAccepted(List<String> accepted) { this.accepted = accepted; }
    public List<Rejection> getRejected() { return rejected; }
    public void setRejected(List<Rejection> rejected) { this.rejected = rejected; }
    public String getServerCheckpoint() { return serverCheckpoint; }
    public void setServerCheckpoint(String serverCheckpoint) { this.serverCheckpoint = serverCheckpoint; }

    public static class Rejection {
        private String changeId;
        private String reason;

        public Rejection() {}
        public Rejection(String changeId, String reason) { this.changeId = changeId; this.reason = reason; }
        public String getChangeId() { return changeId; }
        public void setChangeId(String changeId) { this.changeId = changeId; }
        public String getReason() { return reason; }
        public void setReason(String reason) { this.reason = reason; }
    }
}

