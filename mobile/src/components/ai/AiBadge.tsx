import { Feather } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { fonts } from '../../theme';
import { AiGradient, Sparkle } from './AiGradient';
import { useAiColors, useMotion } from './aiTheme';

/** Gradient "✦ AI" tag on an option the AI picked (M09, M11). */
export function AiBadge() {
  return (
    <AiGradient style={styles.badge}>
      <Sparkle size={12} />
      <Text style={styles.badgeText}>AI</Text>
    </AiGradient>
  );
}

type ChipProps = { label: string; icon: 'volume-2' | 'mic' | 'refresh-cw'; dots?: boolean; small?: boolean };

/** "AI is speaking ···" / "AI is listening" / "Re-asking" status chip. */
export function AiChip({ label, icon, dots, small }: ChipProps) {
  const ai = useAiColors();
  return (
    <View
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={[
        styles.chip,
        small && styles.chipSmall,
        { backgroundColor: ai.tint, borderColor: ai.tintBorder },
      ]}
    >
      {small ? (
        <Feather name={icon} size={12} color={ai.text} />
      ) : (
        <AiGradient style={styles.chipIcon}>
          <Feather name={icon} size={11} color="#FFFFFF" />
        </AiGradient>
      )}
      <Text style={[styles.chipText, small && { fontSize: 12 }, { color: ai.text }]}>{label}</Text>
      {dots && <SpeakingDots />}
    </View>
  );
}

/** Three dots fading in turn. */
export function SpeakingDots() {
  const ai = useAiColors();
  const motion = useMotion();
  const vals = useRef([0, 1, 2].map(() => new Animated.Value(motion ? 0.35 : 1))).current;
  useEffect(() => {
    if (!motion) return;
    const loops = vals.map((v, i) =>
      Animated.sequence([
        Animated.delay(i * 200),
        Animated.loop(
          Animated.sequence([
            Animated.timing(v, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            Animated.timing(v, { toValue: 0.35, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          ]),
        ),
      ]),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [motion, vals]);
  const tones = [ai.violet, ai.purple, ai.fuchsia];
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {vals.map((v, i) => (
        <Animated.View key={i} style={[styles.dot, { backgroundColor: tones[i], opacity: v }]} />
      ))}
    </View>
  );
}

/** "✓ 92% confidence" (green) or "● Low · 48%" (amber). */
export function ConfidencePill({ label, low }: { label: string; low: boolean }) {
  const ai = useAiColors();
  return (
    <View
      style={[
        styles.pill,
        low
          ? { backgroundColor: ai.amberBg, borderColor: ai.amberBorder }
          : { backgroundColor: ai.greenBg, borderColor: ai.greenBorder },
      ]}
    >
      {low ? (
        <View style={[styles.lowDot, { backgroundColor: ai.amberIcon }]} />
      ) : (
        <Feather name="check" size={12} color={ai.greenText} />
      )}
      <Text style={[styles.pillText, { color: low ? ai.amberText : ai.greenText }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 6,
  },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, color: '#FFFFFF' },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 30,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipSmall: { height: 24, paddingLeft: 8, paddingRight: 8, gap: 4 },
  chipIcon: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  dots: { flexDirection: 'row', gap: 3, marginLeft: 2 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  lowDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12, fontVariant: ['tabular-nums'] },
});
