package com.inventory.config;

import com.inventory.exception.BadRequestException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BusinessClockTest {

    private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");

    private static BusinessClock at(String instant) {
        return new BusinessClock(Clock.fixed(Instant.parse(instant), ZoneOffset.UTC), INDIA);
    }

    @ParameterizedTest
    @CsvSource({
            "2026-12-22T18:29:59.999999Z, 2026-12-22",
            "2026-12-22T18:30:00Z,        2026-12-23",
            "2026-11-30T18:29:59.999999Z, 2026-11-30",
            "2026-11-30T18:30:00Z,        2026-12-01",
            "2028-02-28T18:30:00Z,        2028-02-29",
            "2026-12-31T18:29:59.999999Z, 2026-12-31",
            "2026-12-31T18:30:00Z,        2027-01-01",
    })
    void today_changesAtIndianMidnight(String instant, LocalDate expected) {
        assertThat(at(instant).today()).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({
            "2026-12-23T00:00:00,             2026-12-22T18:30:00",
            "2026-12-23T23:59:59.999999,      2026-12-23T18:29:59.999999",
            "2026-12-23T00:00:00Z,            2026-12-23T00:00:00",
            "2026-12-23T00:00:00+05:30,       2026-12-22T18:30:00",
            "2027-01-01T00:00:00,             2026-12-31T18:30:00",
    })
    void parseFilterToUtc_readsPlainTextAsBusinessTime(String text, LocalDateTime expected) {
        assertThat(at("2026-12-23T00:00:00Z").parseFilterToUtc(text)).isEqualTo(expected);
    }

    @Test
    void parseFilterToUtc_treatsBlankAsNoFilter() {
        assertThat(at("2026-12-23T00:00:00Z").parseFilterToUtc(null)).isNull();
        assertThat(at("2026-12-23T00:00:00Z").parseFilterToUtc(" ")).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"yesterday", "2026-12-23", "2026-02-30T00:00:00", "2026-12-23T25:00:00",
            "+10000-01-01T00:00:00", "+999999999-12-31T00:00:00", "-0001-01-01T00:00:00"})
    void parseFilterToUtc_rejectsInvalidText(String text) {
        assertThatThrownBy(() -> at("2026-12-23T00:00:00Z").parseFilterToUtc(text))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void nowUtc_isTheUtcWallClock() {
        assertThat(at("2026-12-22T18:30:00Z").nowUtc()).isEqualTo(LocalDateTime.of(2026, 12, 22, 18, 30));
    }

    @Test
    void parseFilterToUtc_acceptsTheLastDayTheDatabaseCanHold() {
        assertThat(at("2026-12-23T00:00:00Z").parseFilterToUtc("9999-12-31T23:59:59"))
                .isEqualTo(LocalDateTime.of(9999, 12, 31, 18, 29, 59));
    }

    /** In a zone behind UTC, or in UTC itself, the last day does not fit, because its end is in the year 10000. */
    @ParameterizedTest
    @CsvSource({
            "Asia/Kolkata,     9999-12-31T23:59:59, true",
            "UTC,              9999-12-31T23:59:59, true",
            "America/New_York, 9999-12-31T18:59:59, true",
            "America/New_York, 9999-12-31T19:00:00, false",
            "Etc/GMT+12,       9999-12-31T12:00:00, false",
            "Pacific/Kiritimati, 9999-12-31T23:59:59, true",
            "UTC,              0000-01-01T00:00:00, true",
            "Asia/Kolkata,     0000-01-01T00:00:00, false",
            "America/New_York, 0000-01-01T00:00:00, true",
    })
    void theYearIsCheckedAfterTheChangeToUtc(String zone, LocalDateTime text, boolean fits) {
        BusinessClock clock = new BusinessClock(Clock.systemUTC(), ZoneId.of(zone));
        if (fits) {
            assertThat(clock.parseFilterToUtc(text.toString()).getYear()).isBetween(0, 9999);
        } else {
            assertThatThrownBy(() -> clock.parseFilterToUtc(text.toString()))
                    .isInstanceOf(BadRequestException.class).hasMessageContaining("year in UTC");
        }
    }

    @Test
    void startOfDayUtc_refusesADayThatStartsAfterTheYear9999() {
        LocalDate first = LocalDate.of(10000, 1, 1);
        assertThat(at("2026-12-23T00:00:00Z").startOfDayUtc(first)).isEqualTo(LocalDateTime.of(9999, 12, 31, 18, 30));
        BusinessClock utc = new BusinessClock(Clock.systemUTC(), ZoneOffset.UTC);
        assertThatThrownBy(() -> utc.startOfDayUtc(first)).isInstanceOf(BadRequestException.class);
    }
}
