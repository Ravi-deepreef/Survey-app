import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { fonts, fontSizes, radius, sizes, spacing, type Colors, useColors } from '../theme';

/** Shared styles for the response flow screens, for a given palette. */
export const makeUi = (colors: Colors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.cardLg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
  },
  primaryBtn: {
    height: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  primaryText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.onPrimary },
  secondaryBtn: {
    height: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  secondaryText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.text },
  error: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.danger,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  chip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryTint,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  chipText: { fontFamily: fonts.medium, fontSize: fontSizes.sm, color: colors.primaryText },
  code: {
    fontFamily: fonts.semibold,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    overflow: 'hidden',
  },
});

/** Shared response-flow styles in the current (light/dark) palette. */
export function useUi() {
  const colors = useColors();
  return useMemo(() => makeUi(colors), [colors]);
}

export const formatDuration = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}m ${s % 60}s`;
};

export const formatMobile = (m: string) => `+91 ${m.slice(0, 5)} ${m.slice(5)}`;
