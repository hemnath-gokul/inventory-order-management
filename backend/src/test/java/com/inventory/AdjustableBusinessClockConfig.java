package com.inventory;

import com.inventory.config.BusinessClock;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Lets a test choose the current moment for the store's calendar. Logins still use real time. */
@TestConfiguration(proxyBeanMethods = false)
class AdjustableBusinessClockConfig {

    static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

    private static volatile Instant now = Instant.parse("2026-12-23T06:30:00Z");

    static void setNow(String utcInstant) {
        now = Instant.parse(utcInstant);
    }

    @Bean
    @Primary
    BusinessClock adjustableBusinessClock() {
        return new BusinessClock(new AdjustableClock(ZoneOffset.UTC), INDIA);
    }

    private static final class AdjustableClock extends Clock {

        private final ZoneId zone;

        private AdjustableClock(ZoneId zone) {
            this.zone = zone;
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId newZone) {
            return new AdjustableClock(newZone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
