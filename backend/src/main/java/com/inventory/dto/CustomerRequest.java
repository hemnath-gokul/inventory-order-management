package com.inventory.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CustomerRequest(
        @Schema(example = "Acme Retail Corp")
        @NotBlank(message = "Customer name is required")
        @Size(max = 150, message = "Customer name must not exceed 150 characters")
        String name,

        @Schema(example = "purchasing@acmeretail.example")
        @Email(message = "Email must be valid")
        @Size(max = 150, message = "Email must not exceed 150 characters")
        String email,

        @Schema(example = "+1-555-0199")
        @Size(max = 30, message = "Phone must not exceed 30 characters")
        String phone,

        @Schema(example = "100 Commerce Way, Seattle, WA")
        @Size(max = 255, message = "Address must not exceed 255 characters")
        String address
) {
}
