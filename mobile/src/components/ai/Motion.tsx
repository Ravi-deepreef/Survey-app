import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';

import { useMotion } from './aiTheme';

type Props = {
  children: ReactNode;
  /** Start offset in px: positive slides up into place, negative slides down from the top. */
  from?: number;
  duration?: number;
  delay?: number;
  style?: StyleProp<ViewStyle>;
};

/** Fade + short slide on mount; used for the 150–250 ms state transitions. */
export function FadeIn({ children, from = 8, duration = 220, delay = 0, style }: Props) {
  const motion = useMotion();
  const v = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    if (!motion) return v.setValue(1);
    const a = Animated.timing(v, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
  }, [motion, v, duration, delay]);
  return (
    <Animated.View
      style={[
        style,
        { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** One-shot "pop" (scale .6 → 1.08 → 1) for the captured icon. */
export function Pop({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const motion = useMotion();
  const v = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    if (!motion) return v.setValue(1);
    const a = Animated.spring(v, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [motion, v]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Looping pulse helper: value goes `from` → `to` → `from` every `period` ms. */
export function usePulse(from: number, to: number, period: number, enabled = true) {
  const motion = useMotion();
  const v = useRef(new Animated.Value(from)).current;
  useEffect(() => {
    if (!motion || !enabled) return v.setValue(from);
    const a = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: to, duration: period / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: from, duration: period / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    a.start();
    return () => a.stop();
  }, [motion, enabled, v, from, to, period]);
  return v;
}
