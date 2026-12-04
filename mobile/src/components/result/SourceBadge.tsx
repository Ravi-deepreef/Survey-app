import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useI18n } from '../../i18n';
import type { AnswerSource } from '../../logic/aiMachine';
import { fonts, useColors } from '../../theme';
import { sourceBadge } from './helpers';
import { useMotionEnabled, useResultTokens } from './tokens';

/** "✦ AI" (violet gradient) / "✓ AI-confirmed" (amber) / "✋ Manual" (grey). */
export function SourceBadge({ source }: { source: AnswerSource | undefined }) {
  const colors = useColors();
  const t = useResultTokens();
  const { t: tr } = useI18n();
  const b = sourceBadge(source);
  const text = tr(`source.${b.tone}`);
  const fg = b.tone === 'ai' ? t.aiText : b.tone === 'confirmed' ? t.warningText : colors.textSecondary;
  const content = (
    <>
      <Ionicons name={b.icon} size={12} color={fg} />
      <Text style={[styles.text, { color: fg }]}>{text}</Text>
    </>
  );
  const label = tr('source.answeredBy', { label: text });
  if (b.tone === 'ai') {
    return (
      <LinearGradient
        accessible
        accessibilityLabel={label}
        colors={t.aiGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.badge, { borderColor: t.aiBorder }]}
      >
        {content}
      </LinearGradient>
    );
  }
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.badge,
        b.tone === 'confirmed'
          ? { backgroundColor: colors.warningTint, borderColor: t.warningBorder }
          : { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
      ]}
    >
      {content}
    </View>
  );
}

/** Fades and slides its child up into place after `delay` ms (instant when motion is off). */
export function FadeInUp({ delay = 0, children, style }: { delay?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const motion = useMotionEnabled();
  const v = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    if (!motion) {
      v.setValue(1);
      return;
    }
    const a = Animated.timing(v, { toValue: 1, duration: 320, delay, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [motion, delay, v]);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
  },
  text: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
});
