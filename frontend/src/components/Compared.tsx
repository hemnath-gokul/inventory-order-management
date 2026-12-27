import { Box } from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { compareWords } from '../utils/salesPeriods';

/** "7.1% more than all of last Friday". The arrow only repeats the word, so it has no color of its own. */
export function Compared({ now, before, than }: { now: number; before: number; than: string }) {
  const { direction, text } = compareWords(now, before, than);
  const Icon = direction === 'up' ? ExpandLessIcon : ExpandMoreIcon;
  return (
    <Box component="span">
      {direction === 'same' ? null : <Icon aria-hidden="true" sx={{ fontSize: 17, verticalAlign: '-4px', mr: 0.25 }} />}
      {text}
    </Box>
  );
}
