// Shared design tokens — kept in sync with the wireframe canvas
// (docs/design/wireframes/*.dc.html) so the running app matches the pitch deck.
export const colors = {
  ink: '#201d18',
  paper: '#faf8f3',
  line: '#c9c2b3',
  muted: '#7a7468',
  accent: '#d6531c',
  accentDark: '#a83f15',
  accentInk: '#ffffff',
  panel: '#f1ede2',
  panelLine: '#ddd6c6',
  canvas: '#e9e4d8',
  signal: '#1f9d63',
  danger: '#c4321f',
};

// Sol design typefaces, loaded in App.tsx. Unregistered (e.g. a failed
// load) falls back to the system font.
export const fonts = {
  display: 'Archivo_800ExtraBold',
  displayBold: 'Archivo_700Bold',
  body: 'IBMPlexSans_400Regular',
  bodySemi: 'IBMPlexSans_600SemiBold',
  bodyBold: 'IBMPlexSans_700Bold',
  mono: 'IBMPlexMono_600SemiBold',
};

export const radii = { sm: 10, md: 14, lg: 18, xl: 28, pill: 999 };

export const spacing = (n: number) => n * 4;

export const shadow = {
  hard: {
    shadowColor: colors.ink,
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  // Floating map controls / sheets (mockup --float).
  float: {
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 6,
  },
};
