package com.inventory.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class LowStockAlertSchedulerTest {

    private final NotificationService notifications = mock(NotificationService.class);

    @Test
    void checksStockOnStartupOnlyWhenSwitchedOn() {
        new LowStockAlertScheduler(notifications, false).catchUpOnStartup();
        verifyNoInteractions(notifications);

        new LowStockAlertScheduler(notifications, true).catchUpOnStartup();
        verify(notifications).rebuildMissingAlerts();
    }

    @Test
    void failedCheckDoesNotStopTheServer() {
        when(notifications.rebuildMissingAlerts()).thenThrow(new IllegalStateException("database error"));

        assertThatNoException().isThrownBy(new LowStockAlertScheduler(notifications, true)::catchUpOnStartup);
    }
}
