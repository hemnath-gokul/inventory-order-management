package com.inventory.dto;

import com.inventory.util.ValidPassword;
import jakarta.validation.constraints.NotBlank;

public record ResetPasswordRequest(
        @NotBlank(message = "New password is required")
        @ValidPassword
        String newPassword
) {
}
