import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../src/api/client';
import { formatDuration, useUi } from '../src/components/ui';
import { getCurrentResponse, getCurrentSurvey, getLastSubmit } from '../src/survey/store';
import { fonts, fontSizes, spacing, type Colors, useColors } from '../src/theme';

// M13: submitted. Shows duration, response id and today's count.
export default function DoneScreen() {
  const colors = useColors();
  const ui = useUi();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const result = getLastSubmit();
  const loaded = getCurrentSurvey();
  const respondent = getCurrentResponse();
  const [today, setToday] = useState<number | null>(null);

  useEffect(() => {
    api<{ responses_today: number }>('/mobile/stats/today')
      .then((s) => setToday(s.responses_today))
      .catch(() => setToday(null));
  }, []);

  if (!result || !loaded) return <Redirect href="/" />;

  const date = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <SafeAreaView style={ui.safe}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.lg }}>
        <View style={styles.badge}>
          <Text style={styles.check}>✓</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          Response submitted
        </Text>
        <Text style={styles.sub}>
          {respondent?.respondent_name ? `${respondent.respondent_name}’s response was saved.` : 'The response was saved.'}
        </Text>

        <View style={[ui.card, { gap: spacing.lg }]}>
          <View style={styles.row}>
            <Text style={styles.label}>Survey</Text>
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
              <Text style={ui.code}>{loaded.survey.code}</Text>
              <Text style={styles.value}>{loaded.version.version_name}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Duration</Text>
            <Text style={styles.value}>{formatDuration(result.duration_seconds)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Answers</Text>
            <Text style={styles.value}>{result.answers_count}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Response ID</Text>
            <Text style={styles.value}>{result.public_id}</Text>
          </View>
        </View>

        {today !== null && (
          <View style={styles.today}>
            <Text style={styles.todayText}>Today: {today} responses collected</Text>
            <Text style={styles.todayText}>{date}</Text>
          </View>
        )}
      </ScrollView>

      <View style={{ padding: spacing.xl, gap: spacing.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New respondent"
          onPress={() => router.replace('/respondent')}
          style={[ui.primaryBtn, { flex: 0 }]}
        >
          <Text style={ui.primaryText}>+ New respondent</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change survey"
          onPress={() => router.replace('/')}
          style={[ui.secondaryBtn, { flex: 0 }]}
        >
          <Text style={ui.secondaryText}>Change survey</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  badge: {
    alignSelf: 'center',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xxxl,
    borderWidth: 16,
    borderColor: colors.successTint,
  },
  check: { color: colors.onPrimary, fontSize: 36, fontFamily: fonts.bold },
  title: { textAlign: 'center', fontFamily: fonts.bold, fontSize: fontSizes.title, color: colors.text },
  sub: { textAlign: 'center', fontFamily: fonts.regular, fontSize: fontSizes.lg, color: colors.textTertiary },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.textTertiary },
  value: { fontFamily: fonts.semibold, fontSize: fontSizes.base, color: colors.text },
  today: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.primaryTint,
    borderRadius: 16,
    padding: spacing.lg,
  },
  todayText: { fontFamily: fonts.medium, fontSize: fontSizes.base, color: colors.primaryText },
});
