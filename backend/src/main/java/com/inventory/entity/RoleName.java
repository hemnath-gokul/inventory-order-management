package com.inventory.entity;

import com.inventory.exception.BadRequestException;

import java.util.Locale;

public enum RoleName {
    ROLE_ADMIN,
    ROLE_EMPLOYEE,
    /** Read-only account for the public "Try demo" login. Managed by the server, never assignable. */
    ROLE_DEMO;

    public static RoleName fromInput(String input) {
        if (input == null || input.isBlank()) {
            throw new BadRequestException("Role is required");
        }
        String normalized = input.trim().toUpperCase(Locale.ROOT);
        if (!normalized.startsWith("ROLE_")) {
            normalized = "ROLE_" + normalized;
        }
        RoleName roleName;
        try {
            roleName = RoleName.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            roleName = null;
        }
        if (roleName == null || roleName == ROLE_DEMO) {
            throw new BadRequestException("Invalid role '" + input + "'. Allowed values: ADMIN, EMPLOYEE");
        }
        return roleName;
    }
}
