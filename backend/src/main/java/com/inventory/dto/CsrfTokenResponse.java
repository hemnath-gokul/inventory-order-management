package com.inventory.dto;

/** The browser sends {@code token} back in the header {@code headerName}. */
public record CsrfTokenResponse(String headerName, String token) {
}
