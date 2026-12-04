import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { appColorScheme } from '../../theme';

/**
 * Extra M12/M13 colours from docs/mockups/project/M12-review.dc.html and
 * M13-success.dc.html that aren't theme tokens (chip borders, badge text),
 * with dark equivalents in the X9 palette's spirit.
 */
type Pair = readonly [string, string];
type ColorKey =
  | 'successBorder' | 'successText' | 'warningBorder' | 'warningText' | 'aiBorder' | 'aiText'
  | 'divider' | 'skippedBg' | 'dashed' | 'todayBorder' | 'glow' | 'glowEnd' | 'ringOuter' | 'ringDash'
  | 'ringInner' | 'shadow' | 'primaryShadow';
export type ResultTokens = Record<ColorKey, string> & { aiGradient: Pair; check: Pair };

const light: ResultTokens = {
  successBorder: '#BBF7D0',
  successText: '#15803D',
  warningBorder: '#FDE68A',
  warningText: '#B45309',
  aiBorder: '#E9D5FF',
  aiText: '#6D28D9',
  aiGradient: ['#FAF5FF', '#EEF2FF'],
  divider: '#F4F4F5',
  skippedBg: '#FCFCFD',
  dashed: '#D4D4D8',
  todayBorder: '#C7D2FE',
  glow: 'rgba(187,247,208,0.55)',
  glowEnd: 'rgba(248,250,252,0)',
  ringOuter: '#F0FDF4',
  ringDash: '#BBF7D0',
  ringInner: '#DCFCE7',
  check: ['#4ADE80', '#16A34A'],
  shadow: 'rgba(16,24,40,0.08)',
  primaryShadow: 'rgba(79,70,229,0.45)',
};

const dark: ResultTokens = {
  successBorder: 'rgba(74,222,128,0.30)',
  successText: '#4ADE80',
  warningBorder: 'rgba(251,191,36,0.30)',
  warningText: '#FBBF24',
  aiBorder: 'rgba(167,139,250,0.35)',
  aiText: '#C4B5FD',
  aiGradient: ['rgba(167,139,250,0.18)', 'rgba(129,140,248,0.12)'],
  divider: '#27272A',
  skippedBg: 'rgba(255,255,255,0.02)',
  dashed: '#52525B',
  todayBorder: 'rgba(129,140,248,0.35)',
  glow: 'rgba(74,222,128,0.14)',
  glowEnd: 'rgba(9,9,11,0)',
  ringOuter: 'rgba(74,222,128,0.07)',
  ringDash: 'rgba(74,222,128,0.30)',
  ringInner: 'rgba(74,222,128,0.14)',
  check: ['#4ADE80', '#16A34A'],
  shadow: 'rgba(0,0,0,0.4)',
  primaryShadow: 'rgba(129,140,248,0.35)',
};

export function useResultTokens(): ResultTokens {
  return appColorScheme() === 'dark' ? dark : light;
}

export const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });

const IN_JEST = typeof process !== 'undefined' && !!process.env?.JEST_WORKER_ID;

/**
 * False when the user asked the OS to reduce motion (and under Jest, so tests
 * never wait on or leak animation loops). Decorative animation only.
 */
export function useMotionEnabled() {
  const [enabled, setEnabled] = useState(!IN_JEST);
  useEffect(() => {
    if (IN_JEST) return;
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((reduce) => alive && setEnabled(!reduce))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (reduce) => setEnabled(!reduce));
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return enabled;
}
