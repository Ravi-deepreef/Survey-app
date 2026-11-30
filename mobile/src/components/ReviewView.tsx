import Feather from '@expo/vector-icons/Feather';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { answerLabel, isVisible, skipReason, type Answers } from '../logic/visibility';
import type { AnswerSource } from '../logic/aiMachine';
import type { LoadedSurvey } from '../survey/store';
import { fonts, fontSizes, radius, sizes, spacing, type Colors, useColors } from '../theme';
import { formatDuration, setSubmitSummary, shortSkipReason, summaryCounts } from './result/helpers';
import { FadeInUp, SourceBadge } from './result/SourceBadge';
import { mono, type ResultTokens, useResultTokens } from './result/tokens';
import { useUi } from './ui';

type Props = {
  survey: LoadedSurvey;
  respondentName: string;
  startedAt: string | null;
  answers: Answers;
  sources: Record<number, AnswerSource>;
  error: string | null;
  submitting: boolean;
  onBack: () => void;
  onEdit: (index: number) => void;
  onSubmit: () => void;
};

/** M12: every answer, skipped questions, then Submit (locks the response). */
export function ReviewView({ survey, respondentName, startedAt, answers, sources, error, submitting, onBack, onEdit, onSubmit }: Props) {
  const colors = useColors();
  const t = useResultTokens();
  const ui = useUi();
  const styles = useMemo(() => makeStyles(colors, t), [colors, t]);
  const qs = survey.questions;
  const counts = summaryCounts(qs, answers, sources);
  const elapsed = startedAt ? (Date.now() - new Date(startedAt).getTime()) / 1000 : 0;

  const submit = () => {
    // M13 shows "AI-captured n of m"; the submit API doesn't return sources.
    setSubmitSummary({ answered: counts.answered, ai: counts.ai });
    onSubmit();
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to questions"
          onPress={onBack}
          hitSlop={8}
          style={({ pressed }) => [styles.backBtn, pressed && { backgroundColor: colors.surfaceMuted }]}
        >
          <Feather name="chevron-left" size={24} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={styles.title}>
            Review answers
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {respondentName} · <Text style={styles.code}>{survey.survey.code}</Text> · {formatDuration(elapsed)}
          </Text>
        </View>
      </View>

      <View style={styles.chips}>
        <View style={[styles.chip, { backgroundColor: colors.successTint, borderColor: t.successBorder }]}>
          <Feather name="check" size={14} color={colors.success} />
          <Text style={[styles.chipText, { color: t.successText }]}>{counts.answered} answered</Text>
        </View>
        <View style={[styles.chip, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
          <Feather name="corner-down-right" size={14} color={colors.textSecondary} />
          <Text style={[styles.chipText, { color: colors.textSecondary }]}>{counts.skipped} skipped</Text>
        </View>
        {counts.confirmed > 0 && (
          <View style={[styles.chip, { backgroundColor: colors.warningTint, borderColor: t.warningBorder }]}>
            <Feather name="shield" size={14} color={colors.warning} />
            <Text style={[styles.chipText, { color: t.warningText }]}>{counts.confirmed} confirmed</Text>
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.list} accessibilityLabel="Answers">
          {qs.map((q, i) => {
            const visible = isVisible(q, qs, answers);
            const label = answerLabel(q, answers[q.id]);
            const last = i === qs.length - 1;
            return (
              <FadeInUp key={q.id} delay={Math.min(i, 10) * 45}>
                <View style={[styles.row, !last && styles.rowDivider, !visible && styles.rowSkipped]}>
                  <View style={[styles.qn, !visible && styles.qnSkipped]}>
                    <Text style={[styles.qnText, !visible && { color: colors.muted }]}>Q{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.qText, !visible && { color: colors.muted }]}>{q.text}</Text>
                    {!visible ? (
                      <View style={styles.skipLine}>
                        <Feather name="corner-down-right" size={14} color={colors.muted} />
                        <Text style={styles.skipText}>{shortSkipReason(skipReason(q, qs, answers))}</Text>
                      </View>
                    ) : label ? (
                      <View style={styles.answerLine}>
                        <Text style={styles.answer}>{label}</Text>
                        <SourceBadge source={sources[q.id]} />
                      </View>
                    ) : (
                      <Text style={[styles.skipText, { marginTop: 4, color: q.required ? colors.danger : colors.muted }]}>
                        Not answered{q.required ? ' (required)' : ''}
                      </Text>
                    )}
                  </View>
                  {visible && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit answer to question ${i + 1}`}
                      onPress={() => onEdit(i)}
                      style={({ pressed }) => [styles.edit, pressed && { backgroundColor: colors.primaryTint }]}
                    >
                      <Feather name="edit-2" size={14} color={colors.primary} />
                      <Text style={styles.editText}>Edit</Text>
                    </Pressable>
                  )}
                </View>
              </FadeInUp>
            );
          })}
        </View>
        {error && (
          <Text accessibilityRole="alert" style={ui.error}>
            {error}
          </Text>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Submit response"
          accessibilityState={{ disabled: submitting, busy: submitting }}
          disabled={submitting}
          onPress={submit}
          style={({ pressed }) => [styles.submit, (pressed || submitting) && { opacity: submitting ? 0.6 : 0.9 }]}
        >
          <Feather name="send" size={20} color={colors.onPrimary} />
          <Text style={styles.submitText}>{submitting ? 'Submitting…' : 'Submit response'}</Text>
        </Pressable>
        <View style={styles.lockLine}>
          <Feather name="lock" size={14} color={colors.muted} />
          <Text style={styles.lock}>You can’t edit after submitting</Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors, t: ResultTokens) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 72, paddingLeft: 8, paddingRight: spacing.xl },
    backBtn: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: fonts.semibold, fontSize: fontSizes.xxl, lineHeight: 28, letterSpacing: -0.2, color: colors.text },
    sub: { marginTop: 2, fontFamily: fonts.regular, fontSize: fontSizes.sm, lineHeight: 18, color: colors.textTertiary },
    code: { fontFamily: mono, fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.xl, paddingTop: 4 },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 32,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    chipText: { fontFamily: fonts.semibold, fontSize: fontSizes.sm, lineHeight: 18 },
    scroll: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xl },
    list: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      shadowColor: t.shadow,
      shadowOpacity: 1,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 14, paddingLeft: spacing.lg, paddingRight: spacing.sm },
    rowDivider: { borderBottomWidth: 1, borderBottomColor: t.divider },
    rowSkipped: { backgroundColor: t.skippedBg, paddingRight: spacing.lg, opacity: 0.6 },
    qn: {
      width: 30,
      height: 22,
      marginTop: 1,
      borderRadius: 6,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qnSkipped: { backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: t.dashed },
    qnText: { fontFamily: fonts.semibold, fontSize: fontSizes.xs, lineHeight: 16, color: colors.textSecondary },
    qText: { fontFamily: fonts.regular, fontSize: fontSizes.md, lineHeight: 20, color: colors.textTertiary },
    answerLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: 4 },
    answer: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24, color: colors.text, flexShrink: 1 },
    skipLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    skipText: { fontFamily: fonts.medium, fontSize: fontSizes.md, lineHeight: 20, color: colors.muted },
    edit: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 44,
      marginTop: -10,
      paddingHorizontal: 10,
      borderRadius: 10,
    },
    editText: { fontFamily: fonts.medium, fontSize: fontSizes.md, lineHeight: 20, color: colors.primary },
    footer: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.lg,
      paddingBottom: spacing.lg,
      gap: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    submit: {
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
    submitText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.onPrimary },
    lockLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    lock: { fontFamily: fonts.regular, fontSize: fontSizes.sm, lineHeight: 18, color: colors.muted },
  });
