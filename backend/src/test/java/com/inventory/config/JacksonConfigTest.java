package com.inventory.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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

    @ParameterizedTest
    @CsvSource(quoteCharacter = '\'', value = {
            "0, 0",
            "0.01, 0.01",
            "19.90, 19.90",
            "9999999999.99, 9999999999.99",
            "\"19.90\", 19.90",
            "\"9999999999.99\", 9999999999.99"})
    void moneyIsReadWithEveryDigit(String json, String expected) {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            CreateProductRequest request = mapper.readValue(
                    "{\"unitPrice\":" + json + "}", CreateProductRequest.class);

            assertThat(request.unitPrice()).isEqualTo(new BigDecimal(expected));
        });
    }

    @ParameterizedTest
    @CsvSource({"0.00", "0.01", "19.90", "9999999999.99"})
    void moneyIsWrittenAsANumberWithEveryDigit(String amount) {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);

            assertThat(mapper.writeValueAsString(Map.of("total", new BigDecimal(amount))))
                    .isEqualTo("{\"total\":" + amount + "}");
        });
    }

    @Test
    void dateIsReadWithoutATimeZoneShift() {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            CreatePurchaseOrderRequest request = mapper.readValue(
                    "{\"expectedDate\":\"2026-12-20\"}", CreatePurchaseOrderRequest.class);

            assertThat(request.expectedDate()).isEqualTo(LocalDate.of(2026, 12, 20));
        });
    }
}
