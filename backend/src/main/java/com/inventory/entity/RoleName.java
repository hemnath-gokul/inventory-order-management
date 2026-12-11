package com.inventory.entity;

import com.inventory.exception.BadRequestException;

import java.util.Locale;

public enum RoleName {
    ROLE_ADMIN,
    ROLE_EMPLOYEE;

    public static RoleName fromInput(String input) {
        if (input == null || input.isBlank()) {
            throw new BadRequestException("Role is required");
        }
        String normalized = input.trim().toUpperCase(Locale.ROOT);
        if (!normalized.startsWith("ROLE_")) {
            normalized = "ROLE_" + normalized;
        }
        try {
            return RoleName.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid role '" + input + "'. Allowed values: ADMIN, EMPLOYEE");
        }
    }
}
