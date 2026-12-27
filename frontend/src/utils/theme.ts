import { createTheme } from '@mui/material/styles';

/** A meaning is never shown by its color alone, always with a word. */
interface Tone {
  text: string;
  bar: string;
  wash: string;
}

export type ToneName = 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface Tokens {
  tone: Record<ToneName, Tone>;
  /** Quiet areas and lines inside a card. */
  surface: { sunk: string; head: string; control: string; chosen: string };
  /** The dark menu. */
  side: { bg: string; on: string; ink: string; soft: string; line: string; mark: string };
  /** The dark strip with the figures of the dashboard, and the sign-in page. */
  band: { bg: string; ink: string; soft: string; line: string };
  chart: { bar: string; track: string; mark: string };
  accent: { ink: string; wash: string };
  focus: string;
  shadow: { menu: string; dialog: string };
}

declare module '@mui/material/styles' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Palette extends Tokens {}
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface PaletteOptions extends Tokens {}
}

/** The choice of the person, kept in the browser. `index.html` reads it before the first picture. */
export const LOOK_KEY = 'stockledger_look';

export const light = {
  primary: { main: '#1561B8', dark: '#11539E', light: '#E5EFFA', contrastText: '#FFFFFF' },
  secondary: { main: '#4F6073' },
  success: { main: '#17633D' },
  warning: { main: '#8A4604' },
  error: { main: '#A8201A' },
  info: { main: '#11539E' },
  background: { default: '#F3F6F9', paper: '#FFFFFF' },
  text: { primary: '#122033', secondary: '#4F6073' },
  divider: '#E0E6ED',
  tone: {
    success: { text: '#17633D', bar: '#2B8A5A', wash: '#E4F3EA' },
    warning: { text: '#8A4604', bar: '#C26A0E', wash: '#FCF0DE' },
    error: { text: '#A8201A', bar: '#C93A32', wash: '#FBEAE8' },
    info: { text: '#11539E', bar: '#1561B8', wash: '#E5EFFA' },
    neutral: { text: '#4F6073', bar: '#7F8EA1', wash: '#EEF2F6' },
  },
  surface: { sunk: '#EEF2F6', head: '#F7F9FB', control: '#7C8A9C', chosen: '#FFFFFF' },
  side: { bg: '#0B1D36', on: '#1D3A60', ink: '#BACADC', soft: '#8FA5BF', line: '#1C3453', mark: '#6FA8FF' },
  band: { bg: '#0B1D36', ink: '#FFFFFF', soft: '#B1C3D8', line: '#26405F' },
  chart: { bar: '#1561B8', track: '#E3E9F1', mark: '#122033' },
  accent: { ink: '#11539E', wash: '#E5EFFA' },
  focus: '#1561B8',
  shadow: {
    menu: '0 12px 32px -8px rgba(18,32,51,.26), 0 2px 6px rgba(18,32,51,.08)',
    dialog: '0 24px 60px -12px rgba(9,18,32,.42)',
  },
};

export const dark: typeof light = {
  primary: { main: '#2467B8', dark: '#3B7BCB', light: '#1B3155', contrastText: '#FFFFFF' },
  secondary: { main: '#A3B4C8' },
  success: { main: '#7FD3A4' },
  warning: { main: '#F2B366' },
  error: { main: '#FF9C93' },
  info: { main: '#A5C4FF' },
  background: { default: '#0B1420', paper: '#121E2E' },
  text: { primary: '#E8EEF6', secondary: '#A3B4C8' },
  divider: '#24344A',
  tone: {
    success: { text: '#7FD3A4', bar: '#3C9A68', wash: '#12321F' },
    warning: { text: '#F2B366', bar: '#D98425', wash: '#382711' },
    error: { text: '#FF9C93', bar: '#C93A32', wash: '#3E1A1A' },
    info: { text: '#A5C4FF', bar: '#4F93DE', wash: '#1B3155' },
    neutral: { text: '#A3B4C8', bar: '#64788F', wash: '#18273A' },
  },
  surface: { sunk: '#18273A', head: '#162435', control: '#6F839B', chosen: '#2B3F5A' },
  side: { bg: '#071120', on: '#1B3155', ink: '#BACADC', soft: '#8FA5BF', line: '#1E2D41', mark: '#6FA8FF' },
  band: { bg: '#0F1D31', ink: '#FFFFFF', soft: '#A3B4C8', line: '#24344A' },
  chart: { bar: '#4F93DE', track: '#24364D', mark: '#F2F6FB' },
  accent: { ink: '#A5C4FF', wash: '#1B3155' },
  focus: '#8DB4FF',
  shadow: {
    menu: '0 16px 40px -8px rgba(0,0,0,.7), 0 0 0 1px #2B3D55',
    dialog: '0 24px 60px -12px rgba(0,0,0,.8), 0 0 0 1px #2B3D55',
  },
};

/** Where the keyboard is. A navy area sets `--ring` to a light color. */
const ring = (color: string) => ({ outline: `2px solid var(--ring, ${color})`, outlineOffset: 2 });

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: '[data-look="%s"]' },
  colorSchemes: { light: { palette: light }, dark: { palette: dark } },
  // The menu is narrow below lg, and at the bottom of the window below md.
  breakpoints: { values: { xs: 0, sm: 600, md: 761, lg: 1101, xl: 1536 } },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: "'Geist Variable', system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontSize: 14,
    fontWeightMedium: 550,
    fontWeightBold: 650,
    h4: { fontSize: '1.875rem', fontWeight: 650, letterSpacing: '-0.028em', lineHeight: 1.18 },
    h5: { fontSize: '1.5625rem', fontWeight: 650, letterSpacing: '-0.018em', lineHeight: 1.2 },
    h6: { fontSize: '1.25rem', fontWeight: 650, letterSpacing: '-0.015em', lineHeight: 1.3 },
    subtitle1: { fontSize: '1rem', fontWeight: 650, letterSpacing: '-0.006em', lineHeight: 1.3 },
    subtitle2: { fontSize: '0.906rem', fontWeight: 620, lineHeight: 1.4 },
    body1: { fontSize: '0.906rem' },
    body2: { fontSize: '0.875rem' },
    caption: { fontSize: '0.8125rem' },
    button: { fontSize: '0.906rem', textTransform: 'none', fontWeight: 550 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: (t) => ({
        ':focus-visible': ring(t.vars.palette.focus),
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' },
        },
      }),
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: ({ theme: t }) => ({
          border: `1px solid ${t.vars.palette.divider}`,
          borderRadius: 8,
          backgroundImage: 'none',
        }),
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      // The library takes the outline away and counts on the ripple instead. A button does not take the font by itself.
      styleOverrides: { root: ({ theme: t }) => ({ fontFamily: 'inherit', '&:focus-visible': ring(t.vars.palette.focus) }) },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme: t }) => ({ minHeight: 36, whiteSpace: 'nowrap', [t.breakpoints.down('md')]: { minHeight: 42 } }),
        sizeSmall: ({ theme: t }) => ({ minHeight: 30, [t.breakpoints.down('md')]: { minHeight: 38 } }),
        outlined: ({ theme: t }) => ({
          color: t.vars.palette.text.primary,
          borderColor: t.vars.palette.surface.control,
          backgroundColor: t.vars.palette.background.paper,
          '&:hover': { backgroundColor: t.vars.palette.surface.sunk, borderColor: t.vars.palette.surface.control },
        }),
        textPrimary: ({ theme: t }) => ({
          color: t.vars.palette.accent.ink,
          '&:hover': { backgroundColor: t.vars.palette.accent.wash },
        }),
        containedError: { backgroundColor: '#A8201A', color: '#FFFFFF', '&:hover': { backgroundColor: '#8E1813' } },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: ({ theme: t }) => ({ borderRadius: 6, [t.breakpoints.down('md')]: { minWidth: 40, minHeight: 40 } }) },
    },
    MuiLink: { styleOverrides: { root: ({ theme: t }) => ({ color: t.vars.palette.accent.ink, fontWeight: 550, textUnderlineOffset: 3, '&:focus-visible, &.Mui-focusVisible': ring(t.vars.palette.focus) }) } },
    MuiTablePagination: { styleOverrides: { select: ({ theme: t }) => ({ '&:focus-visible': ring(t.vars.palette.focus) }) } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          backgroundColor: t.vars.palette.background.paper,
          [t.breakpoints.down('md')]: { fontSize: 16 },
          '&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline': { borderColor: t.vars.palette.focus },
        }),
        // The label stands above the field, so the edge needs no gap for it.
        notchedOutline: ({ theme: t }) => ({ borderColor: t.vars.palette.surface.control, top: 0, '& legend': { display: 'none' } }),
      },
    },
    MuiInputLabel: {
      defaultProps: { shrink: true },
      styleOverrides: {
        root: ({ theme: t }) => ({
          position: 'static',
          transform: 'none',
          maxWidth: 'none',
          marginBottom: 5,
          whiteSpace: 'normal',
          fontSize: '0.875rem',
          fontWeight: 550,
          lineHeight: 1.45,
          color: t.vars.palette.text.primary,
        }),
      },
    },
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 0, marginRight: 0, fontSize: '0.8125rem' } } },
    MuiFormLabel: { styleOverrides: { root: ({ theme: t }) => ({ '&.Mui-focused': { color: t.vars.palette.accent.ink } }) } },
    MuiAutocomplete: { styleOverrides: { paper: ({ theme: t }) => ({ boxShadow: t.vars.palette.shadow.menu }) } },
    MuiMenu: { styleOverrides: { paper: ({ theme: t }) => ({ boxShadow: t.vars.palette.shadow.menu }) } },
    MuiPopover: { styleOverrides: { paper: ({ theme: t }) => ({ boxShadow: t.vars.palette.shadow.menu }) } },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme: t }) => ({
          borderRadius: 10,
          boxShadow: t.vars.palette.shadow.dialog,
          [t.breakpoints.down('sm')]: { margin: 14, width: 'calc(100% - 28px)' },
        }),
      },
    },
    MuiDialogTitle: { defaultProps: { variant: 'h6' }, styleOverrides: { root: { padding: '20px 24px 12px' } } },
    MuiDialogActions: {
      styleOverrides: { root: ({ theme: t }) => ({ padding: '14px 24px', borderTop: `1px solid ${t.vars.palette.divider}` }) },
    },
    MuiBackdrop: { styleOverrides: { root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(9,18,32,.46)' } } } },
    MuiTableCell: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          padding: '7px 10px',
          fontSize: '0.844rem',
          borderBottomColor: t.vars.palette.divider,
          '&:first-of-type': { paddingLeft: 16 },
          '&:last-of-type': { paddingRight: 16 },
        }),
        head: ({ theme: t }) => ({
          backgroundColor: t.vars.palette.surface.head,
          color: t.vars.palette.text.secondary,
          fontWeight: 550,
          fontSize: '0.8125rem',
          whiteSpace: 'nowrap',
        }),
      },
    },
    MuiTableRow: { styleOverrides: { root: { '&:last-of-type > td': { borderBottom: 0 } } } },
    MuiTab: { styleOverrides: { root: { minHeight: 40, padding: '7px 1px 9px', minWidth: 0, marginRight: 22 } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 40 } } },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: ({ theme: t }) => ({ boxShadow: t.vars.palette.shadow.menu, backgroundColor: '#122033', color: '#FFFFFF', fontSize: '0.8125rem', fontWeight: 400, lineHeight: 1.5, padding: '6px 10px' }),
        arrow: { color: '#122033' },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          border: 0,
          padding: '4px 11px',
          // The row cuts off what is outside of it.
          '&:focus-visible': { outlineOffset: -2 },
          minHeight: 32,
          color: t.vars.palette.text.secondary,
          textTransform: 'none',
          whiteSpace: 'nowrap',
          '&.Mui-selected, &.Mui-selected:hover': {
            backgroundColor: t.vars.palette.surface.chosen,
            color: t.vars.palette.text.primary,
            boxShadow: '0 1px 2px rgba(18,32,51,.16)',
          },
        }),
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          backgroundColor: t.vars.palette.surface.sunk,
          border: `1px solid ${t.vars.palette.divider}`,
          padding: 2,
          maxWidth: '100%',
          overflowX: 'auto',
        }),
        grouped: { borderRadius: '4px !important', margin: '0 !important', border: '0 !important' },
      },
    },
  },
});

/** Codes and numbers of orders. The font of the text has figures of equal width. */
export const MONO_FONT_FAMILY = 'inherit';
