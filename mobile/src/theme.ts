/**
 * Design tokens from docs/PROJECT_CONTEXT.md ("Design tokens") and the
 * mobile mockups in docs/mockups/project/M*.dc.html.
 */

export const colors = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F4F4F5',

  text: '#18181B',
  textSecondary: '#3F3F46',
  textTertiary: '#52525B',
  muted: '#71717A',
  placeholder: '#A1A1AA',

  border: '#E4E4E7',
  borderStrong: '#D4D4D8',

  primary: '#4F46E5',
  primaryHover: '#4338CA',
  primaryTint: '#EEF2FF',
  primaryText: '#3730A3',
  primaryRing: 'rgba(79,70,229,0.15)',
  onPrimary: '#FFFFFF',

  // AI mode accent (M07–M11)
  ai: '#7C3AED',
  aiTint: '#FAF5FF',

  success: '#16A34A',
  successTint: '#F0FDF4',
  warning: '#D97706',
  warningTint: '#FFFBEB',
  danger: '#DC2626',
} as const;

export const radius = {
  sm: 6,
  md: 12,
  button: 14,
  card: 16,
  cardLg: 20,
  pill: 999,
} as const;

export const sizes = {
  buttonHeight: 56,
  inputHeight: 48,
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Inter font family names, as registered by useFonts in app/_layout.tsx. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const fontSizes = {
  xs: 12,
  sm: 13,
  md: 14,
  base: 15,
  lg: 17,
  xl: 20,
  xxl: 22,
  title: 26,
} as const;

export const theme = { colors, radius, sizes, spacing, fonts, fontSizes } as const;
export type Theme = typeof theme;
