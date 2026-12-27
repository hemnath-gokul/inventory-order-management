import type { ReactNode } from 'react';
import { Alert, Box } from '@mui/material';
import type { ReportPeriod } from '../hooks/useReportPeriod';
import { SALES_RANGES, type SalesRange } from '../utils/salesPeriods';
import { Choice } from './Choice';
import { DateRange, FilterBar } from './FilterBar';

/** A ready period or two dates of your own. */
export function ReportPeriodBar({ period, children }: { period: ReportPeriod; children?: ReactNode }) {
  return (
    <>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: 1.5 }}>
        <Choice
          label="Period"
          value={period.isCustom ? ('' as SalesRange) : period.range}
          options={SALES_RANGES}
          onChange={period.setRange}
          sx={{ mb: 1.5 }}
        />
        <FilterBar active={period.isCustom ? 1 : 0}>
          <DateRange from={period.from} to={period.to} onChange={period.setDate} />
          {children}
        </FilterBar>
      </Box>
      {period.problem ? <Alert severity="warning" sx={{ mb: 1.5 }}>{period.problem}</Alert> : null}
    </>
  );
}
