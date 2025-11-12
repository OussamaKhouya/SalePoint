package com.salepoint.sync;

import com.salepoint.sync.dto.*;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

@RestController
@RequestMapping("/api/sync")
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @PostMapping("/push")
    public ResponseEntity<PushResponse> push(@Valid @RequestBody PushRequest req) {
        System.out.println("sync push ....");
        return ResponseEntity.ok(syncService.applyChanges(req));
    }

    @PostMapping("/pull")
    public ResponseEntity<PullResponse> pull(@Valid @RequestBody PullRequest req) {
        System.out.println("sync pull ....");
        return ResponseEntity.ok(syncService.getChangesSince(req));
    }

    @GetMapping("/bootstrap/products")
    public ResponseEntity<java.util.List<com.salepoint.sync.dto.ProductBootstrap>> bootstrapProducts() {
        return ResponseEntity.ok(syncService.bootstrapProducts());
    }

    @GetMapping("/bootstrap/cashiers")
    public ResponseEntity<java.util.List<com.salepoint.sync.dto.CashierBootstrap>> bootstrapCashiers() {
        return ResponseEntity.ok(syncService.bootstrapCashiers());
    }
}
