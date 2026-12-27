import { useMediaQuery } from '@mui/material';

/** The same limits as `breakpoints` in the theme. */
export function useWindowSize() {
  return {
    /** Up to 760 px: menu at the bottom, tables become rows. */
    isPhone: useMediaQuery('(max-width:760.95px)'),
    /** Up to 1100 px: narrow menu, and less important columns leave. */
    isNarrow: useMediaQuery('(max-width:1100.95px)'),
  };
}
