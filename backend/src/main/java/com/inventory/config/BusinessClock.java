package com.inventory.config;

import com.inventory.exception.BadRequestException;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoField;
import java.time.temporal.TemporalAccessor;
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
        return storableUtc(date.atStartOfDay(zone).toOffsetDateTime());
    }

    /** The current moment as a stored UTC value. */
    public LocalDateTime nowUtc() {
        return LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    /** Converts a wall-clock time in the business time zone to a stored UTC value. */
    public LocalDateTime toUtc(LocalDateTime businessTime) {
        return storableUtc(businessTime.atZone(zone).toOffsetDateTime());
    }

    /** MySQL dates end at the year 9999. A later one would fail inside the database. */
    public static void requireStorableYear(int year) {
        if (year < 0 || year > 9999) {
            throw new BadRequestException("Invalid date. The year must have four digits, like 2026-12-23");
        }
    }

    /** The change to UTC can move the last hours of 9999 into 10000, and the first hours of 0000 before it. */
    private static LocalDateTime storableUtc(OffsetDateTime moment) {
        LocalDateTime utc = moment.withOffsetSameInstant(ZoneOffset.UTC).toLocalDateTime();
        if (utc.getYear() < 0 || utc.getYear() > 9999) {
            throw new BadRequestException("Invalid date. Its year in UTC must be between 0000 and 9999");
        }
        return utc;
    }

    /**
     * Reads an ISO date-time filter as a stored UTC value. Text without a zone is business time.
     * Text ending in {@code Z} or an offset is that exact instant. Blank text means no filter.
     */
    public LocalDateTime parseFilterToUtc(String text) {
        if (text == null || text.isBlank()) {
            return null;
        }
        try {
            TemporalAccessor parsed = DateTimeFormatter.ISO_DATE_TIME.parseBest(
                    text.trim(), OffsetDateTime::from, LocalDateTime::from);
            requireStorableYear(parsed.get(ChronoField.YEAR));
            return parsed instanceof OffsetDateTime instant
                    ? storableUtc(instant)
                    : toUtc((LocalDateTime) parsed);
        } catch (DateTimeException ex) {
            throw new BadRequestException("Invalid date-time filter. Use a value like 2026-12-23T00:00:00");
        }
    }
}
