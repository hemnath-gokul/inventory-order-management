package com.inventory.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SessionPropertiesTest {

    @Test
    void approvedValuesAreTheDefaults_andTheFeatureIsOff() {
        SessionProperties properties = new SessionProperties();

        assertThatCode(properties::validate).doesNotThrowAnyException();
        assertThat(properties.isEnabled()).isFalse();
        assertThat(properties.getAccessSeconds()).isEqualTo(15 * 60);
        assertThat(properties.getIdleSeconds()).isEqualTo(24 * 60 * 60);
        assertThat(properties.getMaxSeconds()).isEqualTo(7 * 24 * 60 * 60);
        assertThat(properties.getRecoverySeconds()).isEqualTo(10);
    }

    @ParameterizedTest
    @CsvSource({"0, true", "30, true", "-1, false", "31, false"})
    void recoveryWindowIsLimited(long seconds, boolean allowed) {
        SessionProperties properties = new SessionProperties();
        properties.setRecoverySeconds(seconds);

        if (allowed) {
            assertThatCode(properties::validate).doesNotThrowAnyException();
        } else {
            assertThatThrownBy(properties::validate).hasMessageContaining("REFRESH_RECOVERY_SECONDS");
        }
    }

    @ParameterizedTest
    @CsvSource({"0, 100, 200", "101, 100, 200", "50, 201, 200"})
    void timesMustFitTogether(long access, long idle, long max) {
        SessionProperties properties = new SessionProperties();
        properties.setAccessSeconds(access);
        properties.setIdleSeconds(idle);
        properties.setMaxSeconds(max);

        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }
}
