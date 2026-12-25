package com.inventory.config;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ext.javatime.ser.LocalDateTimeSerializer;
import tools.jackson.databind.module.SimpleModule;

/**
 * Timestamps are stored as UTC {@link LocalDateTime} values (the JVM runs in UTC, see
 * {@code InventoryManagementApplication}). Without an offset, browsers parse them as local time,
 * so an IST user saw every time 5.5 hours behind. Writing them with a trailing {@code Z} lets
 * the browser convert to the viewer's own time zone.
 */
@Configuration
public class JacksonConfig {

    static final DateTimeFormatter UTC_LOCAL_DATE_TIME = new DateTimeFormatterBuilder()
            .append(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
            .appendLiteral('Z')
            .toFormatter();

    @Bean
    public JsonMapperBuilderCustomizer utcLocalDateTimeCustomizer() {
        return builder -> builder.addModule(new SimpleModule().addSerializer(
                LocalDateTime.class, new LocalDateTimeSerializer(UTC_LOCAL_DATE_TIME)));
    }
}
