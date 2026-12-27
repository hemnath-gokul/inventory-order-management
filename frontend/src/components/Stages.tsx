import { Box } from '@mui/material';

/** The way of something through its states, with the reached ones marked. */
export function Stages({ stages, current }: { stages: readonly string[]; current: number }) {
  return (
    <Box component="ol" aria-label="Progress" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', gap: 0.75 }}>
      {stages.map((stage, index) => (
        <Box
          component="li"
          key={stage}
          aria-current={index === current ? 'step' : undefined}
          sx={{
            flex: 1,
            pt: 0.75,
            borderTop: '4px solid',
            borderColor: index <= current ? 'primary.main' : 'chart.track',
            color: index <= current ? 'text.primary' : 'text.secondary',
            fontWeight: index === current ? 600 : 400,
            fontSize: '0.875rem',
          }}
        >
          {stage}
        </Box>
      ))}
    </Box>
  );
}
