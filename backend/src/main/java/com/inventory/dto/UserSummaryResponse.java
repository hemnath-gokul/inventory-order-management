package com.inventory.dto;

import tools.jackson.databind.annotation.JsonSerialize;
public record UserSummaryResponse(
        Long id,
        String fullName,
        @JsonSerialize(using = StaffEmailSerializer.class) String email,
        String role
) {
}
