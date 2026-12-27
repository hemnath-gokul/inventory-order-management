/** An older server sends no net sales, and its profit follows an older rule, so nothing is explained then. */
export function haveNetSales(rows: { netSales?: number }[]): boolean {
  return rows.length > 0 && rows.every((row) => row.netSales !== undefined);
}
