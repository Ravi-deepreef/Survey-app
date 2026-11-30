import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { AiGradient, Glow } from './AiGradient';
import { useAiColors, useMotion } from './aiTheme';

// Bar heights and delays from M07 (20 bars, 1.1 s wave, scaleY .32 → 1).
const BIG: [number, number][] = [
  [16, 0], [26, 120], [38, 280], [28, 50], [52, 360], [66, 180], [46, 440], [78, 80], [60, 320], [84, 220],
  [70, 500], [50, 140], [74, 400], [40, 20], [58, 260], [44, 480], [30, 100], [36, 340], [22, 200], [14, 420],
];
// M10 mini wave (8 bars).
const MINI: [number, number][] = [
  [10, 100], [18, 300], [26, 500], [16, 200], [22, 600], [12, 400], [20, 700], [8, 150],
];

type Props = { size?: 'big' | 'mini'; active?: boolean };

/** Vertical rounded gradient bars with a staggered looping height animation (native driver). */
export function SoundWave({ size = 'big', active = true }: Props) {
  const motion = useMotion();
  const bars = size === 'big' ? BIG : MINI;
  const min = size === 'big' ? 0.32 : 0.45;
  const width = size === 'big' ? 6 : 4;
  const gap = size === 'big' ? 5 : 3;
  const run = motion && active;
  const vals = useRef(bars.map(() => new Animated.Value(1))).current;

  useEffect(() => {
    if (!run) {
      vals.forEach((v) => v.setValue(1));
      return;
    }
    const half = 550;
    const loops = vals.map((v, i) => {
      v.setValue(min);
      return Animated.sequence([
        Animated.delay(bars[i][1]),
        Animated.loop(
          Animated.sequence([
            Animated.timing(v, { toValue: 1, duration: half, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            Animated.timing(v, { toValue: min, duration: half, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          ]),
        ),
      ]);
    });
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [run, vals, bars, min]);

  return (
    <View
      style={[styles.row, { gap, height: size === 'big' ? 84 : 28 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {bars.map(([h], i) => (
        <Animated.View
          key={i}
          style={{ width, height: h, borderRadius: width / 2, overflow: 'hidden', transform: [{ scaleY: vals[i] }] }}
        >
          <AiGradient direction="vertical" style={StyleSheet.absoluteFill} />
        </Animated.View>
      ))}
    </View>
  );
}

/** M07 wave with its halo, inner ring and slowly orbiting dashed ring. */
export function SpeakingVisual({ active = true }: { active?: boolean }) {
  const ai = useAiColors();
  const motion = useMotion();
  const halo = useRef(new Animated.Value(1)).current;
  const orbit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!motion || !active) return;
    const h = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, { toValue: 1.06, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(halo, { toValue: 0.96, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    const o = Animated.loop(Animated.timing(orbit, { toValue: 1, duration: 18000, easing: Easing.linear, useNativeDriver: true }));
    h.start();
    o.start();
    return () => {
      h.stop();
      o.stop();
    };
  }, [motion, active, halo, orbit]);

  const rotate = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={styles.visual} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.halo, { transform: [{ scale: halo }] }]}>
        <Glow width={300} height={160} />
      </Animated.View>
      <View style={[styles.inner, { borderColor: ai.tintBorder }]} />
      <Animated.View style={[styles.orbit, { borderColor: ai.ring, transform: [{ rotate }] }]} />
      <SoundWave active={active} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  visual: { height: 184, marginTop: 12, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 300, height: 160 },
  inner: { position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 1 },
  orbit: { position: 'absolute', width: 184, height: 184, borderRadius: 92, borderWidth: 1, borderStyle: 'dashed', opacity: 0.5 },
});
