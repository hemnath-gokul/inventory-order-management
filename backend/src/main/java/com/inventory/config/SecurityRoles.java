package com.inventory.config;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Small helpers for role checks that are done in code rather than in {@code @PreAuthorize}. */
public final class SecurityRoles {

    public static final String ADMIN = "ROLE_ADMIN";
    public static final String DEMO = "ROLE_DEMO";

    private SecurityRoles() {
    }

    public static boolean hasRole(Authentication authentication, String role) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> role.equals(authority.getAuthority()));
    }

    /**
     * Admins and the read-only demo user see every record and admin-only figures (cost, profit).
     * Employees only see their own orders.
     */
    public static boolean canViewAllData(Authentication authentication) {
        return hasRole(authentication, ADMIN) || hasRole(authentication, DEMO);
    }

    /** The same for whoever sent the current request. Without a signed-in user the answer is no. */
    public static boolean currentUserCanViewAllData() {
        return canViewAllData(SecurityContextHolder.getContext().getAuthentication());
    }

    public static boolean isDemo(Authentication authentication) {
        return hasRole(authentication, DEMO);
    }
}
