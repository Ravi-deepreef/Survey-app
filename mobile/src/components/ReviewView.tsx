import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { answerLabel, isVisible, skipReason, type Answers } from '../logic/visibility';
import type { AnswerSource } from '../logic/aiMachine';
import type { LoadedSurvey } from '../survey/store';
import { fonts, fontSizes, spacing, type Colors, useColors } from '../theme';
import { formatDuration, useUi } from './ui';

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

const SOURCE_LABEL: Record<AnswerSource, string> = { manual: 'Manual', ai: '✦ AI', ai_confirmed: '✓ AI-confirmed' };

/** M12: every answer, skipped questions, then Submit (locks the response). */
export function ReviewView({ survey, respondentName, startedAt, answers, sources, error, submitting, onBack, onEdit, onSubmit }: Props) {
  const colors = useColors();
  const ui = useUi();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const qs = survey.questions;
  const shown = qs.filter((q) => isVisible(q, qs, answers));
  const answered = shown.filter((q) => answers[q.id]).length;
  const skipped = qs.length - shown.length;
  const elapsed = startedAt ? (Date.now() - new Date(startedAt).getTime()) / 1000 : 0;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to questions" onPress={onBack} hitSlop={12}>
          <Text style={styles.back}>‹</Text>
        </Pressable>
        <View>
          <Text accessibilityRole="header" style={styles.title}>
            Review answers
          </Text>
          <Text style={styles.sub}>
            {respondentName} · {survey.survey.code} · {formatDuration(elapsed)}
          </Text>
        </View>
      </View>

      <View style={styles.chips}>
        <View style={[styles.stat, { backgroundColor: colors.successTint }]}>
          <Text style={[styles.statText, { color: colors.success }]}>{answered} answered</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.surfaceMuted }]}>
          <Text style={styles.statText}>{skipped} skipped</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xl }}>
        <View style={[ui.card, { padding: 0 }]}>
          {qs.map((q, i) => {
            const visible = isVisible(q, qs, answers);
            const label = answerLabel(q, answers[q.id]);
            return (
              <View key={q.id} style={[styles.row, !visible && { opacity: 0.5 }]}>
                <Text style={styles.qn}>Q{i + 1}</Text>
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text style={styles.qText}>{q.text}</Text>
                  {!visible ? (
                    <Text style={styles.small}>{skipReason(q, qs, answers)}</Text>
                  ) : label ? (
                    <>
                      <Text style={styles.answer}>{label}</Text>
                      <Text style={styles.badge}>{SOURCE_LABEL[sources[q.id] ?? 'manual']}</Text>
                    </>
                  ) : (
                    <Text style={[styles.small, { color: q.required ? colors.danger : colors.muted }]}>
                      Not answered{q.required ? ' (required)' : ''}
                    </Text>
                  )}
                </View>
                {visible && (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Edit Q${i + 1}`} onPress={() => onEdit(i)}>
                    <Text style={styles.edit}>Edit</Text>
                  </Pressable>
                )}
              </View>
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
          disabled={submitting}
          onPress={onSubmit}
          style={[ui.primaryBtn, { flex: 0 }, submitting && { opacity: 0.6 }]}
        >
          <Text style={ui.primaryText}>{submitting ? 'Submitting…' : 'Submit response'}</Text>
        </Pressable>
        <Text style={styles.lock}>You can’t edit after submitting</Text>
      </View>
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.xl },
  back: { fontSize: 32, color: colors.text },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.title, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.textTertiary },
  chips: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.xl, marginBottom: spacing.lg },
  stat: { borderRadius: 999, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  statText: { fontFamily: fonts.semibold, fontSize: fontSizes.md, color: colors.textSecondary },
  row: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  qn: { fontFamily: fonts.semibold, fontSize: fontSizes.sm, color: colors.textTertiary, backgroundColor: colors.surfaceMuted, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-start', overflow: 'hidden' },
  qText: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.textSecondary },
  answer: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.text },
  badge: { alignSelf: 'flex-start', fontFamily: fonts.medium, fontSize: fontSizes.xs, color: colors.textSecondary, borderWidth: 1, borderColor: colors.border, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  small: { fontFamily: fonts.regular, fontSize: fontSizes.sm, color: colors.muted },
  edit: { fontFamily: fonts.semibold, fontSize: fontSizes.base, color: colors.primary },
  footer: { padding: spacing.xl, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  lock: { textAlign: 'center', fontFamily: fonts.regular, fontSize: fontSizes.md, color: colors.muted },
});
