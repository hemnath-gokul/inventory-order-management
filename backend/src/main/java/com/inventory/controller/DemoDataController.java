package com.inventory.controller;

import com.inventory.dto.DemoDataStatusResponse;
import com.inventory.dto.DemoDataSummaryResponse;
import com.inventory.service.DemoDataService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/demo-data")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Sample Data", description = "Load a sample Indian store data set (ADMIN only)")
public class DemoDataController {

    private final DemoDataService demoDataService;

    @GetMapping
    @Operation(summary = "Sample data status", description = "Reports whether the sample data set has been loaded.")
    public ResponseEntity<DemoDataStatusResponse> status() {
        return ResponseEntity.ok(demoDataService.status());
    }

    @PostMapping
    @Operation(summary = "Load sample data",
            description = "Adds sample categories, suppliers, products (INR prices), customers, 90 days of orders "
                    + "and purchase orders. Can only be run once; returns 409 if already loaded.")
    public ResponseEntity<DemoDataSummaryResponse> load(Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(demoDataService.load(authentication.getName()));
    }
}
