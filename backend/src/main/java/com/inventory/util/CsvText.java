package com.inventory.util;

/** Writes text fields for CSV exports. Numbers do not go through here, so they stay numbers. */
public final class CsvText {

    /**
     * Characters that make a spreadsheet treat a cell as a formula, including the full-width forms
     * some programs accept. See the OWASP page on CSV injection.
     */
    private static final String FORMULA_STARTERS = "=+-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20";

    private CsvText() {
    }

    /** Adds a leading apostrophe to formula-like text, then quotes the field when CSV requires it. */
    public static String field(String value) {
        if (value == null) {
            return "";
        }
        String safe = startsLikeFormula(value) ? "'" + value : value;
        boolean needsQuotes = safe.contains(",") || safe.contains("\"")
                || safe.contains("\n") || safe.contains("\r");
        return needsQuotes ? "\"" + safe.replace("\"", "\"\"") + "\"" : safe;
    }

    private static boolean startsLikeFormula(String value) {
        if (value.isEmpty()) {
            return false;
        }
        // Spaces in front do not make a formula safe: some programs trim them on import.
        String trimmed = value.stripLeading();
        return FORMULA_STARTERS.indexOf(value.charAt(0)) >= 0
                || (!trimmed.isEmpty() && FORMULA_STARTERS.indexOf(trimmed.charAt(0)) >= 0);
    }
}
