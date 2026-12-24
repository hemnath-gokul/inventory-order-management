package com.inventory.exception;

import lombok.Getter;

@Getter
public class BadRequestException extends RuntimeException {

    /** The request field to correct, such as {@code items[0].quantity}, or null when no single field is wrong. */
    private final String field;

    public BadRequestException(String message) {
        this(null, message);
    }

    /** Answered like a failed DTO validation, so the caller finds the field in {@code fieldErrors}. */
    public BadRequestException(String field, String message) {
        super(message);
        this.field = field;
    }
}
