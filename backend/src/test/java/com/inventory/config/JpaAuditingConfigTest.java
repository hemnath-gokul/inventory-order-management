package com.inventory.config;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.TimeZone;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class JpaAuditingConfigTest {

    private TimeZone original;

    @BeforeEach
    void rememberTimeZone() {
        original = TimeZone.getDefault();
    }

    @AfterEach
    void restoreTimeZone() {
        TimeZone.setDefault(original);
    }

    // CI runs in UTC, so this is what catches a return to the computer's own time zone there.
    @ParameterizedTest
    @ValueSource(strings = {"UTC", "Asia/Kolkata", "America/New_York"})
    void auditTimestamps_areUtcInEveryComputerTimeZone(String zone) {
        TimeZone.setDefault(TimeZone.getTimeZone(zone));

        LocalDateTime saved = LocalDateTime.from(
                new JpaAuditingConfig().utcDateTimeProvider().getNow().orElseThrow());

        assertThat(Duration.between(saved, LocalDateTime.now(ZoneOffset.UTC)).abs())
                .isLessThan(Duration.ofMinutes(1));
    }
}
