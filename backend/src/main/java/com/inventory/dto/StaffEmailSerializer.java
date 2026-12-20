package com.inventory.dto;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.inventory.config.SecurityRoles;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.IOException;

/**
 * Masks staff email addresses ("owner@example.com" becomes "o****@example.com") when the
 * read-only demo account is the viewer, so the public demo never reveals real staff emails.
 * Everyone else, and the demo user looking at its own email, sees the real value.
 * Used on fields such as {@code createdByEmail} with {@code @JsonSerialize(using = ...)}.
 */
public class StaffEmailSerializer extends JsonSerializer<String> {

    @Override
    public void serialize(String email, JsonGenerator generator, SerializerProvider provider) throws IOException {
        Authentication viewer = SecurityContextHolder.getContext().getAuthentication();
        boolean mask = SecurityRoles.isDemo(viewer) && !email.equalsIgnoreCase(viewer.getName());
        generator.writeString(mask ? maskEmail(email) : email);
    }

    static String maskEmail(String email) {
        int at = email.indexOf('@');
        return at <= 0 ? "****" : email.charAt(0) + "****" + email.substring(at);
    }
}
