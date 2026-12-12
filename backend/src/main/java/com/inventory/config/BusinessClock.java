package com.inventory.config;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The store's calendar. Timestamps are stored as UTC {@link LocalDateTime} values (see
 * {@code InventoryManagementApplication}), but "today", "this month" and the date in document
 * numbers follow the business time zone, which defaults to Asia/Kolkata.
 */
@Component
public class BusinessClock {

    private final Clock clock;
    private final ZoneId zone;

    @Autowired
    public BusinessClock(@Value("${app.business-time-zone:Asia/Kolkata}") String zoneId) {
        this(Clock.systemUTC(), ZoneId.of(zoneId));
    }

    public BusinessClock(Clock clock, ZoneId zone) {
        this.clock = clock;
        this.zone = zone;
    }

    public ZoneId zone() {
        return zone;
    }

    /** Today's date in the business time zone. */
    public LocalDate today() {
        return LocalDate.now(clock.withZone(zone));
    }

    /** The UTC timestamp at which the given business-zone date begins, for querying stored values. */
    public LocalDateTime startOfDayUtc(LocalDate date) {
        return date.atStartOfDay(zone).withZoneSameInstant(ZoneOffset.UTC).toLocalDateTime();
    }
}
