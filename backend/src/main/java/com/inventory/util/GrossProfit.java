package com.inventory.util;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * The one place that calculates profit, so that the dashboard, the reports and the CSV cannot disagree.
 * Gross profit is net sales (after discount, without the collected tax) minus the cost at the time of
 * the sale. A loss is negative.
 */
public final class GrossProfit {

    private GrossProfit() {
    }

    public static BigDecimal of(BigDecimal netSales, BigDecimal cost) {
        return netSales.subtract(cost).setScale(2, RoundingMode.HALF_UP);
    }
}
