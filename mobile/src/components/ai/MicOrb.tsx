import { Feather } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View } from 'react-native';

import { AiGradient, Glow } from './AiGradient';
import { useAiColors, useMotion } from './aiTheme';

const ORB = 140;

type Props = {
  /** Live mic level 0..1 from expo-audio metering; null = no metering, just pulse. */
  level: number | null;
  /** Waiting for /ai/interpret: spinner instead of the mic, no rings. */
  processing?: boolean;
};

/** M08: gradient mic orb with expanding halo rings; follows the mic level when metering works. */
export function MicOrb({ level, processing }: Props) {
  const ai = useAiColors();
  const motion = useMotion();
  const breathe = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(1)).current;
  const rings = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const bars = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(1))).current;
  const metered = level !== null && !processing;

  // Expanding rings (every 0.8 s) + glow, unless reduced motion / processing.
  useEffect(() => {
    if (!motion || processing) {
      rings.forEach((r) => r.setValue(0));
      return;
    }
    const anims = [
      ...rings.map((r, i) =>
        Animated.sequence([
          Animated.delay(i * 800),
          Animated.loop(
            Animated.timing(r, { toValue: 1, duration: 2400, easing: Easing.bezier(0.2, 0.6, 0.3, 1), useNativeDriver: true }),
          ),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, { toValue: 1.05, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(glow, { toValue: 0.95, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ),
      ...bars.map((b, i) =>
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.loop(
            Animated.sequence([
              Animated.timing(b, { toValue: 0.4, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
              Animated.timing(b, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            ]),
          ),
        ]),
      ),
    ];
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [motion, processing, rings, glow, bars]);

  // Breathing pulse when there is no metering.
  useEffect(() => {
    if (!motion || metered) return;
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1.045, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [motion, metered, breathe]);

  // Follow the mic level.
  useEffect(() => {
    if (!metered) return;
    const target = 1 + (level ?? 0) * 0.14;
    if (!motion) return breathe.setValue(target);
    Animated.timing(breathe, { toValue: target, duration: 100, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [metered, level, motion, breathe]);

  const glowScale = metered ? Animated.multiply(glow, breathe) : glow;

  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.glow, { transform: [{ scale: glowScale }] }]}>
        <Glow width={220} height={220} />
      </Animated.View>
      {rings.map((r, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            {
              borderColor: [ai.purple, ai.fuchsia, ai.violet][i],
              opacity: r.interpolate({ inputRange: [0, 1], outputRange: [motion && !processing ? 0.55 : 0, 0] }),
              transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [1, 1.75] }) }],
            },
          ]}
        />
      ))}
      <Animated.View style={[styles.orbHalo, { backgroundColor: ai.glow, transform: [{ scale: breathe }] }]}>
        <AiGradient style={styles.orb}>
          <View style={styles.sheen} />
          {processing ? (
            <ActivityIndicator color="#FFFFFF" size="large" />
          ) : (
            <>
              <Feather name="mic" size={38} color="#FFFFFF" />
              <View style={styles.levels}>
                {bars.map((b, i) => (
                  <Animated.View key={i} style={[styles.level, { transform: [{ scaleY: b }] }]} />
                ))}
              </View>
            </>
          )}
        </AiGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 216, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 220, height: 220 },
  ring: { position: 'absolute', width: ORB, height: ORB, borderRadius: ORB / 2, borderWidth: 2 },
  orbHalo: { width: ORB + 16, height: ORB + 16, borderRadius: (ORB + 16) / 2, alignItems: 'center', justifyContent: 'center' },
  orb: {
    width: ORB,
    height: ORB,
    borderRadius: ORB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: 10,
    left: 26,
    width: 60,
    height: 30,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  levels: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 12 },
  level: { width: 3, height: 12, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.9)' },
});
