package com.inventory.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class JacksonConfigTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(JacksonAutoConfiguration.class))
            .withUserConfiguration(JacksonConfig.class);

    @Test
    void localDateTimeIsWrittenAsUtcWithZSuffix() {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            String json = mapper.writeValueAsString(
                    Map.of("createdAt", LocalDateTime.of(2026, 12, 11, 23, 34, 5, 123_000_000)));

            assertThat(json).isEqualTo("{\"createdAt\":\"2026-12-11T23:34:05.123Z\"}");
        });
    }

    @Test
    void localDateIsUnchanged() {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            String json = mapper.writeValueAsString(Map.of("expected", LocalDate.of(2026, 12, 20)));

            assertThat(json).isEqualTo("{\"expected\":\"2026-12-20\"}");
        });
    }
}
