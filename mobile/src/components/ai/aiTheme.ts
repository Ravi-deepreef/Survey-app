import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { appColorScheme } from '../../theme';

/**
 * AI-only accent tokens from the M07–M11 mockups (violet → fuchsia). Kept here, next to the
 * AI components, so the shared theme stays untouched. Dark values follow M04-dark.
 */
const light = {
  gradient: ['#7C3AED', '#C026D3'] as const,
  violet: '#7C3AED',
  purple: '#9333EA',
  fuchsia: '#C026D3',
  tint: '#FAF5FF',
  tintBorder: '#E9D5FF',
  text: '#6D28D9',
  glow: 'rgba(192,38,211,0.14)',
  ring: 'rgba(147,51,234,0.5)',
  screen: '#FAF5FF',
  amberBg: '#FFFBEB',
  amberBorder: '#FDE68A',
  amberIconBg: '#FEF3C7',
  amberIcon: '#D97706',
  amberText: '#B45309',
  greenBg: '#F0FDF4',
  greenBorder: '#BBF7D0',
  greenText: '#15803D',
  muteBorder: '#D4D4D8',
  muteFill: 'rgba(255,255,255,0.6)',
  stopBg: '#18181B',
  stopText: '#FFFFFF',
  recDot: '#DC2626',
  scrim: 'rgba(9,9,11,0.45)',
  handle: '#D4D4D8',
};

export type AiColors = Omit<typeof light, 'gradient'> & { gradient: readonly [string, string] };

const dark: AiColors = {
  gradient: ['#8B5CF6', '#D946EF'] as const,
  violet: '#A78BFA',
  purple: '#C084FC',
  fuchsia: '#E879F9',
  tint: 'rgba(167,139,250,0.12)',
  tintBorder: 'rgba(167,139,250,0.32)',
  text: '#C4B5FD',
  glow: 'rgba(217,70,239,0.18)',
  ring: 'rgba(192,132,252,0.5)',
  screen: 'rgba(167,139,250,0.06)',
  amberBg: 'rgba(251,191,36,0.10)',
  amberBorder: 'rgba(251,191,36,0.35)',
  amberIconBg: 'rgba(251,191,36,0.18)',
  amberIcon: '#FBBF24',
  amberText: '#FCD34D',
  greenBg: 'rgba(74,222,128,0.12)',
  greenBorder: 'rgba(74,222,128,0.35)',
  greenText: '#4ADE80',
  muteBorder: '#52525B',
  muteFill: 'rgba(24,24,27,0.6)',
  stopBg: '#FAFAFA',
  stopText: '#09090B',
  recDot: '#F87171',
  scrim: 'rgba(0,0,0,0.6)',
  handle: '#52525B',
};

export function useAiColors(): AiColors {
  return appColorScheme() === 'dark' ? dark : light;
}

/** Jest drives the screens with real timers; looping animations would never settle there. */
const IN_TEST = typeof process !== 'undefined' && !!process.env.JEST_WORKER_ID;

/**
 * True when decorative animation should run: off under "Reduce motion" and in tests.
 * One-shot transitions also respect it (they jump straight to the end state).
 */
export function useMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (IN_TEST) return;
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((r) => alive && setReduced(r))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced);
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return !IN_TEST && !reduced;
}
