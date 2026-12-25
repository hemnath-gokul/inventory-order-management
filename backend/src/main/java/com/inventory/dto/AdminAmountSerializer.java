package com.inventory.dto;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.inventory.config.SecurityRoles;

import java.io.IOException;
import java.math.BigDecimal;

/**
 * Writes cost and purchase amounts for viewers of admin-only figures, and {@code null} for everyone else.
 * Used with {@code @JsonSerialize(using = ...)} on every such amount in an answer employees can also request.
 */
public class AdminAmountSerializer extends JsonSerializer<BigDecimal> {

    @Override
    public void serialize(BigDecimal amount, JsonGenerator generator, SerializerProvider provider) throws IOException {
        if (SecurityRoles.currentUserCanViewAllData()) {
            generator.writeNumber(amount);
        } else {
            generator.writeNull();
        }
    }
}
