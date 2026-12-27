import { Fragment } from 'react';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import ViewSidebarOutlinedIcon from '@mui/icons-material/ViewSidebarOutlined';
import { Link, useLocation } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { useAuth } from '../hooks/useAuth';
import { entryOf, NAVIGATION } from './navigation';

interface SideMenuProps {
  narrow?: boolean;
  /** Without it, the menu cannot be narrowed, as in the menu of a phone. */
  onToggle?: () => void;
  onNavigate?: () => void;
}

const HIDDEN = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' } as const;

const row = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-start',
  gap: 1.4,
  width: '100%',
  minHeight: 34,
  px: 1.25,
  borderRadius: 1,
  color: 'side.ink',
  fontSize: '0.906rem',
  fontWeight: 520,
  position: 'relative',
  '&:hover': { bgcolor: 'side.on', color: 'common.white' },
  '&:focus-visible': { outlineColor: '#fff' },
};

export function SideMenu({ narrow = false, onToggle, onNavigate }: SideMenuProps) {
  const { hasRole } = useAuth();
  const { pathname } = useLocation();
  const chosen = entryOf(pathname);
  const entries = NAVIGATION.filter((entry) => !entry.roles || hasRole(entry.roles));

  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: '12px 12px 8px', bgcolor: 'side.bg', color: 'side.ink', overflowY: 'auto' }}
    >
      <Box
        component={Link}
        to="/"
        onClick={onNavigate}
        sx={{ color: 'common.white', textDecoration: 'none', px: narrow ? 0.9 : 1, pt: 0.5, pb: 1.5, '&:focus-visible': { outlineColor: '#fff' } }}
      >
        <Brand nameHidden={narrow} />
      </Box>
      {entries.map((entry, index) => {
        const isChosen = entry === chosen;
        const newGroup = entry.group && entry.group !== entries[index - 1]?.group;
        return (
          <Fragment key={entry.to}>
            {newGroup ? (
              narrow ? (
                <Box aria-hidden="true" sx={{ height: '1px', flex: 'none', bgcolor: 'side.line', m: '9px 8px' }} />
              ) : (
                <Typography component="h2" sx={{ fontSize: '0.78rem', color: 'side.soft', p: '12px 10px 3px' }}>
                  {entry.group}
                </Typography>
              )
            ) : null}
            <Tooltip title={narrow ? entry.label : ''} placement="right">
              <ButtonBase
                component={Link}
                to={entry.to}
                aria-current={isChosen ? 'page' : undefined}
                onClick={onNavigate}
                sx={{
                  ...row,
                  flex: 'none',
                  ...(isChosen
                    ? {
                        bgcolor: 'side.on',
                        color: 'common.white',
                        fontWeight: 600,
                        '&::before': { content: '""', position: 'absolute', left: -12, top: 7, bottom: 7, width: 3, bgcolor: 'side.mark' },
                      }
                    : {}),
                }}
              >
                <entry.icon aria-hidden="true" sx={{ fontSize: 19 }} />
                <Box component="span" sx={narrow ? HIDDEN : undefined}>
                  {entry.label}
                </Box>
              </ButtonBase>
            </Tooltip>
          </Fragment>
        );
      })}
      {onToggle ? (
        <Box sx={{ mt: 'auto', pt: 1.25 }}>
          <Tooltip title={narrow ? 'Widen the menu' : ''} placement="right">
            <ButtonBase onClick={onToggle} sx={row}>
              <ViewSidebarOutlinedIcon aria-hidden="true" sx={{ fontSize: 19, transform: 'scaleX(-1)' }} />
              <Box component="span" sx={narrow ? HIDDEN : undefined}>
                {narrow ? 'Widen the menu' : 'Narrow the menu'}
              </Box>
            </ButtonBase>
          </Tooltip>
        </Box>
      ) : null}
    </Box>
  );
}
