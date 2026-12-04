import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useMotionEnabled, useResultTokens } from './tokens';

// Geometry from docs/mockups/project/M13-success.dc.html (260×196 viewBox).
const W = 260;
const H = 196;
const CX = 130;
const CY = 98;

type Piece =
  | { kind: 'dot'; x: number; y: number; r: number; color: string; opacity?: number }
  | { kind: 'pill'; x: number; y: number; w: number; h: number; color: string; rotate: number; radius?: number }
  | { kind: 'sparkle'; x: number; y: number; size: number; color: string }
  | { kind: 'squiggle'; x: number; y: number; color: string };

const PIECES: Piece[] = [
  { kind: 'pill', x: 28, y: 38, w: 12, h: 6, color: '#4F46E5', rotate: -28 },
  { kind: 'dot', x: 58, y: 18, r: 4, color: '#F59E0B' },
  { kind: 'sparkle', x: 29, y: 75, size: 18, color: '#6366F1' },
  { kind: 'squiggle', x: 31, y: 108, color: '#7C3AED' },
  { kind: 'dot', x: 40, y: 160, r: 5, color: '#16A34A', opacity: 0.7 },
  { kind: 'pill', x: 62, y: 176, w: 10, h: 10, color: '#F59E0B', rotate: 20, radius: 2 },
  { kind: 'dot', x: 12, y: 74, r: 3, color: '#4F46E5', opacity: 0.6 },
  { kind: 'pill', x: 208, y: 30, w: 12, h: 6, color: '#16A34A', rotate: 32 },
  { kind: 'dot', x: 190, y: 12, r: 3.5, color: '#7C3AED' },
  { kind: 'sparkle', x: 226, y: 98, size: 24, color: '#F59E0B' },
  { kind: 'dot', x: 248, y: 56, r: 4, color: '#C026D3', opacity: 0.75 },
  { kind: 'pill', x: 188, y: 182, w: 10, h: 5, color: '#7C3AED', rotate: -18 },
  { kind: 'dot', x: 246, y: 138, r: 3, color: '#16A34A' },
  { kind: 'squiggle', x: 218, y: 156, color: '#4F46E5' },
];

/** Centre (x, y) of a piece and its own size, for absolute positioning. */
function box(p: Piece) {
  switch (p.kind) {
    case 'dot':
      return { w: p.r * 2, h: p.r * 2 };
    case 'pill':
      return { w: p.w, h: p.h };
    case 'sparkle':
      return { w: p.size, h: p.size };
    case 'squiggle':
      return { w: 28, h: 12 };
  }
}

function Shape({ p }: { p: Piece }) {
  switch (p.kind) {
    case 'dot':
      return <View style={{ width: p.r * 2, height: p.r * 2, borderRadius: p.r, backgroundColor: p.color, opacity: p.opacity ?? 1 }} />;
    case 'pill':
      return (
        <View
          style={{
            width: p.w,
            height: p.h,
            borderRadius: p.radius ?? p.h / 2,
            backgroundColor: p.color,
            transform: [{ rotate: `${p.rotate}deg` }],
          }}
        />
      );
    case 'sparkle':
      return (
        <Svg width={p.size} height={p.size} viewBox="0 0 24 24">
          <Path d="M12 0C12 7 17 12 24 12C17 12 12 17 12 24C12 17 7 12 0 12C7 12 12 7 12 0Z" fill={p.color} />
        </Svg>
      );
    case 'squiggle':
      return (
        <Svg width={28} height={12} viewBox="0 0 28 12">
          <Path d="M2 7c3-5 5-5 8 0s5 5 8 0 5-5 8 0" stroke={p.color} strokeWidth={2.5} strokeLinecap="round" fill="none" />
        </Svg>
      );
  }
}

/**
 * M13 illustration: green check that springs in, rings, and confetti drifting
 * out from the centre. Purely decorative, so hidden from screen readers; with
 * reduce-motion it renders in its final state.
 */
export function SuccessHero() {
  const t = useResultTokens();
  const motion = useMotionEnabled();
  const check = useRef(new Animated.Value(motion ? 0 : 1)).current;
  const rings = useRef(new Animated.Value(motion ? 0 : 1)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const bits = useRef(PIECES.map(() => new Animated.Value(motion ? 0 : 1))).current;

  useEffect(() => {
    if (!motion) {
      [check, rings, ...bits].forEach((v) => v.setValue(1));
      drift.setValue(0);
      return;
    }
    const intro = Animated.parallel([
      Animated.timing(rings, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(check, { toValue: 1, delay: 120, friction: 5, tension: 140, useNativeDriver: true }),
      Animated.stagger(
        35,
        bits.map((v) =>
          Animated.timing(v, { toValue: 1, delay: 220, duration: 650, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
        ),
      ),
    ]);
    const float = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(drift, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    intro.start(({ finished }) => finished && float.start());
    return () => {
      intro.stop();
      float.stop();
    };
  }, [motion, check, rings, drift, bits]);

  const driftY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });

  return (
    <View
      style={styles.wrap}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID="success-hero"
    >
      <Animated.View style={[styles.canvas, { transform: [{ translateY: driftY }] }]}>
        <Animated.View
          style={[
            styles.circle(172),
            {
              backgroundColor: t.ringOuter,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: t.ringDash,
              opacity: rings,
              transform: [{ scale: rings.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.circle(128),
            {
              backgroundColor: t.ringInner,
              opacity: rings,
              transform: [{ scale: rings.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
            },
          ]}
        />
        <Animated.View
          style={[
            styles.circle(88),
            {
              opacity: check.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
              transform: [{ scale: check.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
            },
          ]}
        >
          <LinearGradient colors={t.check} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={styles.checkFill}>
            <Svg width={44} height={44} viewBox="0 0 24 24">
              <Path d="M20 6 9 17l-5-5" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </Svg>
          </LinearGradient>
        </Animated.View>

        {PIECES.map((p, i) => {
          const { w, h } = box(p);
          const v = bits[i];
          // Start nearer the centre and burst outwards.
          const dx = (CX - p.x) * 0.55;
          const dy = (CY - p.y) * 0.55;
          return (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: p.x - w / 2,
                top: p.y - h / 2,
                opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                transform: [
                  { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
                  { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1], extrapolate: 'clamp' }) },
                ],
              }}
            >
              <Shape p={p} />
            </Animated.View>
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = {
  wrap: { alignItems: 'center' as const, justifyContent: 'center' as const, height: H },
  canvas: { width: W, height: H },
  circle: (d: number) => ({
    position: 'absolute' as const,
    left: CX - d / 2,
    top: CY - d / 2,
    width: d,
    height: d,
    borderRadius: d / 2,
    overflow: 'hidden' as const,
  }),
  checkFill: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const },
};

/** Soft green glow behind the hero (absolute, decorative). */
export function SuccessGlow() {
  const t = useResultTokens();
  return (
    <LinearGradient
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      colors={[t.glow, t.glowEnd]}
      style={StyleSheet.absoluteFill}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
    />
  );
}
