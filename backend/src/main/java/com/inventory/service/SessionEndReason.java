package com.inventory.service;

/** Why a session ended before its time. The names are stored in {@code auth_sessions.revoke_reason}. */
public enum SessionEndReason {
    LOGOUT,
    /** Somebody signed in again in the same browser. */
    REPLACED,
    PASSWORD_CHANGE,
    ADMIN_RESET,
    ACCOUNT_DISABLED,
    /** A used renewal token came back, so somebody may have a copy. */
    REUSE
}
