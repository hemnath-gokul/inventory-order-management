package com.inventory.dto;

public record UserSummaryResponse(
        Long id,
        String fullName,
        String email,
        String role
) {
}
