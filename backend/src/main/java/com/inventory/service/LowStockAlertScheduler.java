package com.inventory.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@ConditionalOnProperty(name = "app.inventory.low-stock-job.enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class LowStockAlertScheduler {

    private final NotificationService notificationService;

    @Scheduled(cron = "${app.inventory.low-stock-job.cron:0 0 2 * * *}")
    public void rebuildMissingLowStockAlerts() {
        int created = notificationService.rebuildMissingAlerts();
        if (created > 0) {
            log.info("Low-stock daily job created {} missing notification(s)", created);
        }
    }
}
