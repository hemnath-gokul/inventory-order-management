package com.inventory.util;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class CsvTextTest {

    @ParameterizedTest
    @ValueSource(strings = {"=1+1", "+1", "-2+3", "@SUM(A1)", "\t=1+1", "  =1+1", "\uFF1D1+1", "\uFF0B1", "\uFF0D1", "\uFF20A"})
    void formulaLikeText_getsALeadingApostrophe(String value) {
        assertThat(CsvText.field(value)).isEqualTo("'" + value);
    }

    @Test
    void formulaWithSpecialCharacters_isNeutralizedAndQuoted() {
        assertThat(CsvText.field("=HYPERLINK(\"a\",\"b\")")).isEqualTo("\"'=HYPERLINK(\"\"a\"\",\"\"b\"\")\"");
        assertThat(CsvText.field("\r=1+1")).isEqualTo("\"'\r=1+1\"");
        assertThat(CsvText.field("\n=1+1")).isEqualTo("\"'\n=1+1\"");
    }

    @ParameterizedTest
    @ValueSource(strings = {"Basmati Rice - 5kg", "A=B", "user@example.com", "IN-GRO-001", "2026-12-23", "2026-W52", "चावल", " "})
    void ordinaryText_isUnchanged(String value) {
        assertThat(CsvText.field(value)).isEqualTo(value);
    }

    @Test
    void existingEscaping_isUnchanged() {
        assertThat(CsvText.field(null)).isEmpty();
        assertThat(CsvText.field("")).isEmpty();
        assertThat(CsvText.field("Salt, fine")).isEqualTo("\"Salt, fine\"");
        assertThat(CsvText.field("5\" pipe")).isEqualTo("\"5\"\" pipe\"");
        assertThat(CsvText.field("two\nlines")).isEqualTo("\"two\nlines\"");
    }
}
