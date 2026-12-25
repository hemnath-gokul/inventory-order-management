package com.inventory.dto;

import com.inventory.config.SecurityRoles;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;

import java.math.BigDecimal;

/**
 * Writes cost and purchase amounts for viewers of admin-only figures, and {@code null} for everyone else.
 * Used with {@code @JsonSerialize(using = ...)} on every such amount in an answer employees can also request.
 */
public class AdminAmountSerializer extends ValueSerializer<BigDecimal> {

    @Override
    public void serialize(BigDecimal amount, JsonGenerator generator, SerializationContext provider) {
        if (SecurityRoles.currentUserCanViewAllData()) {
            generator.writeNumber(amount);
        } else {
            generator.writeNull();
        }
    }
}
