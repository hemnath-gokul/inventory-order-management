package com.inventory.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@ConditionalOnProperty(name = "app.inventory.low-stock-job.enabled", havingValue = "true", matchIfMissing = true)
public class LowStockAlertScheduler {

    private final NotificationService notificationService;
    private final boolean runOnStartup;

    public LowStockAlertScheduler(
            NotificationService notificationService,
            @Value("${app.inventory.low-stock-job.run-on-startup:false}") boolean runOnStartup) {
        this.notificationService = notificationService;
        this.runOnStartup = runOnStartup;
    }

    /** A server that sleeps is rarely awake at 02:00, but it starts again each time it wakes. */
    @EventListener(ApplicationReadyEvent.class)
    public void catchUpOnStartup() {
        if (!runOnStartup) {
            return;
        }
        try {
            rebuildMissingLowStockAlerts();
        } catch (RuntimeException ex) {
            // An exception here would stop the server.
            log.warn("Low-stock check at start-up failed", ex);
        }
    }

    @Scheduled(cron = "${app.inventory.low-stock-job.cron:0 0 2 * * *}")
    public void rebuildMissingLowStockAlerts() {
        int created = notificationService.rebuildMissingAlerts();
        if (created > 0) {
            log.info("Low-stock job created {} missing notification(s)", created);
        }
    }
}
