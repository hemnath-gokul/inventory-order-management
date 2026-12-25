package com.inventory.dto;

import tools.jackson.databind.annotation.JsonSerialize;
import java.time.LocalDateTime;

public record UserResponse(
        Long id,
        String fullName,
        @JsonSerialize(using = StaffEmailSerializer.class) String email,
        String role,
        boolean enabled,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
