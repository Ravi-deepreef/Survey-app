import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

import { useAiColors } from './aiTheme';

type Props = {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** 'diagonal' = the mockups' 135deg; 'vertical' = top → bottom (wave bars). */
  direction?: 'diagonal' | 'vertical';
};

/** The AI accent: violet → fuchsia. Used only on AI elements. */
export function AiGradient({ style, children, direction = 'diagonal' }: Props) {
  const ai = useAiColors();
  return (
    <LinearGradient
      colors={ai.gradient}
      start={{ x: 0, y: 0 }}
      end={direction === 'vertical' ? { x: 0, y: 1 } : { x: 1, y: 1 }}
      style={style}
    >
      {children}
    </LinearGradient>
  );
}

/** Lucide-style "sparkles" (the mockups' AI glyph; Feather has no equivalent). */
export function Sparkle({ size = 14, color = '#FFFFFF', strokeWidth = 2 }: { size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <Path d="M20 3v4" />
      <Path d="M22 5h-4" />
    </Svg>
  );
}

let glowSeq = 0;

/** Soft radial violet/fuchsia glow (the mockups' radial-gradient halos). */
export function Glow({ width, height }: { width: number; height: number }) {
  const ai = useAiColors();
  const [id] = useState(() => `aiGlow${++glowSeq}`);
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={ai.fuchsia} stopOpacity={0.22} />
          <Stop offset="0.58" stopColor={ai.violet} stopOpacity={0.1} />
          <Stop offset="1" stopColor={ai.violet} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill={`url(#${id})`} />
    </Svg>
  );
}
