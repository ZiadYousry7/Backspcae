// Design tokens shared by web (Tailwind CSS variables) and mobile (StyleSheet).
export const palette = {
  cream: '#FBF7EF', cream2: '#F4EEE1', white: '#FFFFFF',
  navy: '#1F2A44', navySoft: '#3A4663', slate: '#6B7280',
  yellow: '#F6D365', yellowSoft: '#FCEFC2',
  green: '#7FC8A9', greenSoft: '#DDF2E8',
  blue: '#6B8AFD', blueSoft: '#E1E8FF',
  lavender: '#B79CED', lavenderSoft: '#EEE6FC',
  coral: '#E76F6F', coralSoft: '#FBE2E2',
  amber: '#F4A261',
} as const;

export const themes = {
  light: { bg: palette.cream, surface: palette.white, surface2: palette.cream2, text: palette.navy, muted: palette.slate,
           border: '#E9E2D3', primary: palette.navy, accent: palette.yellow },
  dark: { bg: '#121726', surface: '#1B2236', surface2: '#232B42', text: '#EEF1F8', muted: '#9AA3B8',
          border: '#2C3550', primary: '#F6D365', accent: palette.yellow },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;
export const fontSize = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28, display: 36 } as const;

export const priorityColor = { urgent: palette.coral, high: palette.amber, medium: palette.blue, low: palette.green } as const;
export const statusColor = {
  backlog: '#9AA3B8', todo: palette.blue, in_progress: palette.lavender, waiting: palette.amber,
  under_review: palette.yellow, completed: palette.green, cancelled: '#C0C4CC',
} as const;
/** Categorical chart palette (light/dark safe) */
export const chartColors = [palette.blue, palette.green, palette.lavender, palette.amber, palette.yellow, palette.coral, '#8FD3C1', '#E58FB4'];
