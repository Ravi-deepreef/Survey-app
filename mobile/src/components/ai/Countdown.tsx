import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { fonts } from '../../theme';
import { useAiColors, useMotion } from './aiTheme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const SIZE = 40;
const R = 16;
const C = 2 * Math.PI * R;

/** Seconds left, rounded, at least 1 while running. */
export function useSecondsLeft(durationMs: number): number {
  const [left, setLeft] = useState(durationMs);
  useEffect(() => {
    const start = Date.now();
    const t = setInterval(() => setLeft(Math.max(0, durationMs - (Date.now() - start))), 200);
    return () => clearInterval(t);
  }, [durationMs]);
  return Math.max(1, Math.round(left / 1000));
}

/** M09: circular ring that empties over `durationMs`, with the seconds left in the middle. */
export function Countdown({ durationMs, seconds }: { durationMs: number; seconds: number }) {
  const ai = useAiColors();
  const motion = useMotion();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!motion) return;
    const a = Animated.timing(progress, { toValue: 1, duration: durationMs, easing: Easing.linear, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [motion, durationMs, progress]);

  const offset = progress.interpolate({ inputRange: [0, 1], outputRange: [0, C] });
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={SIZE} height={SIZE} viewBox="0 0 40 40" style={{ transform: [{ rotate: '-90deg' }] }}>
        <Defs>
          <LinearGradient id="cdGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={ai.gradient[0]} />
            <Stop offset="1" stopColor={ai.gradient[1]} />
          </LinearGradient>
        </Defs>
        <Circle cx={20} cy={20} r={R} fill="none" stroke={ai.tintBorder} strokeWidth={4} />
        <AnimatedCircle
          cx={20}
          cy={20}
          r={R}
          fill="none"
          stroke="url(#cdGrad)"
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={`${C}`}
          strokeDashoffset={offset as unknown as number}
        />
      </Svg>
      <View style={styles.center}>
        <Text style={[styles.num, { color: ai.text }]}>{seconds}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  num: { fontFamily: fonts.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
});
