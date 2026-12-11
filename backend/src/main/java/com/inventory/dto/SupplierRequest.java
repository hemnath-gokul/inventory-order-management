package com.inventory.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SupplierRequest(
        @Schema(example = "Acme Hardware Ltd.")
        @NotBlank(message = "Supplier name is required")
        @Size(max = 150, message = "Supplier name must not exceed 150 characters")
        String name,

        @Schema(example = "Sarah Connor")
        @Size(max = 100, message = "Contact person must not exceed 100 characters")
        String contactPerson,

        @Schema(example = "orders@acmehardware.example")
        @Email(message = "Email must be valid")
        @Size(max = 150, message = "Email must not exceed 150 characters")
        String email,

        @Schema(example = "+1-555-0142")
        @Size(max = 30, message = "Phone must not exceed 30 characters")
        String phone,

        @Schema(example = "742 Evergreen Terrace, Austin, TX")
        @Size(max = 255, message = "Address must not exceed 255 characters")
        String address
) {
}
