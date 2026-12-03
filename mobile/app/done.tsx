import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../src/api/client';
import { formatDuration, formatShortDate, getSubmitSummary } from '../src/components/result/helpers';
import { FadeInUp, SourceBadge } from '../src/components/result/SourceBadge';
import { SuccessGlow, SuccessHero } from '../src/components/result/SuccessHero';
import { mono, type ResultTokens, useResultTokens } from '../src/components/result/tokens';
import { useUi } from '../src/components/ui';
import { useI18n } from '../src/i18n';
import { getCurrentResponse, getCurrentSurvey, getLastSubmit } from '../src/survey/store';
import { fonts, fontSizes, radius, sizes, spacing, type Colors, useColors } from '../src/theme';

// M13: submitted. Shows duration, AI share, response id and today's count.
export default function DoneScreen() {
  const colors = useColors();
  const t = useResultTokens();
  const ui = useUi();
  const { t: tr, lang } = useI18n();
  const styles = useMemo(() => makeStyles(colors, t), [colors, t]);
  const router = useRouter();
  const result = getLastSubmit();
  const loaded = getCurrentSurvey();
  const respondent = getCurrentResponse();
  const summary = getSubmitSummary();
  const [today, setToday] = useState<number | null>(null);

  useEffect(() => {
    api<{ responses_today: number }>('/mobile/stats/today')
      .then((s) => setToday(s.responses_today))
      .catch(() => setToday(null));
  }, []);

  if (!result || !loaded) return <Redirect href="/" />;

  const name = respondent?.respondent_name;
  const rows: { label: string; value: ReactNode }[] = [
    {
      label: tr('done.survey'),
      value: (
        <View style={styles.inline}>
          <Text style={styles.code}>{loaded.survey.code}</Text>
          <Text style={styles.valueMedium} numberOfLines={1}>
            {loaded.version.version_name}
          </Text>
        </View>
      ),
    },
    { label: tr('done.duration'), value: <Text style={styles.value}>{formatDuration(result.duration_seconds)}</Text> },
    ...(summary
      ? [
          {
            label: tr('done.aiCaptured'),
            value: (
              <View style={styles.inline}>
                <SourceBadge source="ai" />
                <Text style={styles.value}>{tr('done.aiOf', { ai: summary.ai, answered: summary.answered })}</Text>
              </View>
            ),
          },
        ]
      : []),
    { label: tr('done.responseId'), value: <Text style={styles.responseId}>{result.public_id}</Text> },
  ];

  return (
    <SafeAreaView style={ui.safe}>
      <View style={styles.glow}>
        <SuccessGlow />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <SuccessHero />
        <FadeInUp delay={250}>
          <Text accessibilityRole="header" style={styles.title}>
            {tr('done.title')}
          </Text>
          <Text style={styles.sub}>{name ? tr('done.savedNamed', { name }) : tr('done.saved')}</Text>
        </FadeInUp>

        <FadeInUp delay={380} style={styles.card}>
          <View accessibilityLabel={tr('done.summary')}>
            {rows.map((r, i) => (
              <View key={r.label} style={[styles.row, i < rows.length - 1 && styles.rowDivider]}>
                <Text style={styles.label}>{r.label}</Text>
                {r.value}
              </View>
            ))}
          </View>
        </FadeInUp>

        {today !== null && (
          <FadeInUp delay={460}>
            <View style={styles.today}>
              <View style={styles.todayIcon}>
                <Feather name="users" size={18} color={colors.primary} />
              </View>
              <Text style={styles.todayText}>
                {tr('done.todayPrefix')}
                <Text style={{ fontFamily: fonts.bold }}>{today}</Text>
                {tr('done.todaySuffix')}
              </Text>
              <Text style={styles.todayDate}>{formatShortDate(new Date(), lang)}</Text>
            </View>
          </FadeInUp>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('done.newRespondent')}
          onPress={() => router.replace('/respondent')}
          style={({ pressed }) => [styles.primary, pressed && { opacity: 0.9 }]}
        >
          <Feather name="plus" size={20} color={colors.onPrimary} />
          <Text style={ui.primaryText}>{tr('done.newRespondent')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('done.changeSurvey')}
          onPress={() => router.replace('/')}
          style={({ pressed }) => [styles.secondary, pressed && { backgroundColor: colors.surfaceMuted }]}
        >
          <Feather name="clipboard" size={20} color={colors.text} />
          <Text style={ui.secondaryText}>{tr('done.changeSurvey')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors, t: ResultTokens) =>
  StyleSheet.create({
    glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 420 },
    scroll: { paddingHorizontal: spacing.xl, paddingTop: spacing.xxl, paddingBottom: spacing.xl, alignItems: 'stretch' },
    title: {
      marginTop: spacing.xl,
      textAlign: 'center',
      fontFamily: fonts.semibold,
      fontSize: fontSizes.title,
      lineHeight: 34,
      letterSpacing: -0.26,
      color: colors.text,
    },
    sub: {
      marginTop: spacing.sm,
      alignSelf: 'center',
      maxWidth: 320,
      textAlign: 'center',
      fontFamily: fonts.regular,
      fontSize: 16,
      lineHeight: 24,
      color: colors.textTertiary,
    },
    card: {
      marginTop: spacing.xxl,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.lg,
      paddingVertical: 4,
      shadowColor: t.shadow,
      shadowOpacity: 1,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, minHeight: 44 },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: t.divider },
    label: { fontFamily: fonts.regular, fontSize: fontSizes.md, lineHeight: 20, color: colors.textTertiary },
    inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
    value: { fontFamily: fonts.semibold, fontSize: fontSizes.md, lineHeight: 20, color: colors.text, fontVariant: ['tabular-nums'] },
    valueMedium: { fontFamily: fonts.medium, fontSize: fontSizes.md, lineHeight: 20, color: colors.text, flexShrink: 1 },
    code: {
      fontFamily: mono,
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '600',
      color: colors.textSecondary,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      paddingHorizontal: 6,
      paddingVertical: 2,
      overflow: 'hidden',
    },
    responseId: { fontFamily: mono, fontSize: fontSizes.sm, lineHeight: 18, fontWeight: '600', color: colors.text },
    today: {
      marginTop: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: 10,
      paddingHorizontal: 14,
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: t.todayBorder,
      borderRadius: radius.button,
    },
    todayIcon: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    todayText: { flex: 1, fontFamily: fonts.regular, fontSize: fontSizes.md, lineHeight: 20, color: colors.primaryText },
    todayDate: { fontFamily: fonts.medium, fontSize: fontSizes.sm, lineHeight: 18, color: colors.primaryText },
    footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
    primary: {
      height: sizes.buttonHeight,
      borderRadius: radius.button,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      shadowColor: t.primaryShadow,
      shadowOpacity: 1,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 8 },
      elevation: 4,
    },
    secondary: {
      height: sizes.buttonHeight,
      borderRadius: radius.button,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
  });
