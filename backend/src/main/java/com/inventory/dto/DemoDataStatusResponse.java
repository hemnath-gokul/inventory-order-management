package com.inventory.dto;

public record DemoDataStatusResponse(
        boolean loaded,
        boolean loading
) {
}
