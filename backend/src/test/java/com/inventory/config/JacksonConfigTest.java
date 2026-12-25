package com.inventory.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.inventory.dto.AdjustStockRequest;
import com.inventory.dto.CategoryRequest;
import com.inventory.dto.CategoryResponse;
import com.inventory.dto.CreateProductRequest;
import com.inventory.dto.CreatePurchaseOrderRequest;
import com.inventory.dto.PageResponse;
import com.inventory.dto.UpdateUserStatusRequest;
import com.inventory.entity.OrderStatus;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class JacksonConfigTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(JacksonAutoConfiguration.class))
            .withUserConfiguration(JacksonConfig.class)
            .withInitializer(new ConfigDataApplicationContextInitializer());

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

    @Test
    void answerKeepsItsFieldOrderNullsAndBooleans() {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);
            CategoryResponse category = new CategoryResponse(7L, "Cables", null, true,
                    LocalDateTime.of(2026, 12, 11, 23, 34, 5), null);

            assertThat(mapper.writeValueAsString(new PageResponse<>(List.of(category), 0, 20, 1, 1))).isEqualTo(
                    "{\"content\":[{\"id\":7,\"name\":\"Cables\",\"description\":null,\"active\":true,"
                            + "\"createdAt\":\"2026-12-11T23:34:05Z\",\"updatedAt\":null}],"
                            + "\"page\":0,\"size\":20,\"totalElements\":1,\"totalPages\":1}");
        });
    }

    @Test
    void enumIsWrittenAndReadByItsName() {
        contextRunner.run(context -> {
            ObjectMapper mapper = context.getBean(ObjectMapper.class);

            for (OrderStatus status : OrderStatus.values()) {
                String json = "\"" + status.name() + "\"";
                assertThat(mapper.writeValueAsString(status)).isEqualTo(json);
                assertThat(mapper.readValue(json, OrderStatus.class)).isEqualTo(status);
            }
            assertThatThrownBy(() -> mapper.readValue("\"SOLD\"", OrderStatus.class)).isNotNull();
        });
    }

    @Test
    void unknownFieldIsIgnored() {
        contextRunner.run(context -> assertThat(context.getBean(ObjectMapper.class)
                .readValue("{\"name\":\"Cables\",\"colour\":\"red\"}", CategoryRequest.class).name())
                .isEqualTo("Cables"));
    }

    @Test
    void textAfterTheRequestIsIgnored() {
        contextRunner.run(context -> assertThat(context.getBean(ObjectMapper.class)
                .readValue("{\"name\":\"Cables\"} and more", CategoryRequest.class).name())
                .isEqualTo("Cables"));
    }

    @ParameterizedTest
    @CsvSource(quoteCharacter = '\'', nullValues = "none", value = {
            "5, 5", "-5, -5", "\"5\", 5", "\"\", none", "null, none"})
    void wholeNumberIsRead(String json, Integer expected) {
        contextRunner.run(context -> assertThat(context.getBean(ObjectMapper.class)
                .readValue("{\"delta\":" + json + "}", AdjustStockRequest.class).delta())
                .isEqualTo(expected));
    }

    @ParameterizedTest
    @ValueSource(strings = {"1.7", "1.0", "2147483648", "true", "\"abc\"", "[1]"})
    void otherValuesAreRefusedForAWholeNumber(String json) {
        contextRunner.run(context -> assertThatThrownBy(() -> context.getBean(ObjectMapper.class)
                .readValue("{\"delta\":" + json + "}", AdjustStockRequest.class)).isNotNull());
    }

    @ParameterizedTest
    @CsvSource(quoteCharacter = '\'', nullValues = "none", value = {
            "true, true", "false, false", "\"true\", true", "1, true", "0, false", "null, none"})
    void booleanIsRead(String json, Boolean expected) {
        contextRunner.run(context -> assertThat(context.getBean(ObjectMapper.class)
                .readValue("{\"enabled\":" + json + "}", UpdateUserStatusRequest.class).enabled())
                .isEqualTo(expected));
    }
}
