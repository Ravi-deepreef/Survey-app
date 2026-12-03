import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { selectedIds } from '../logic/visibility';
import { conditionText } from '../survey/text';
import type { AnswerValue, Question } from '../survey/store';
import { fonts, fontSizes, radius, spacing, type Colors, useColors } from '../theme';
import { useUi } from './ui';

type Props = {
  question: Question;
  index: number;
  questions: Question[];
  value: AnswerValue | undefined;
  error: string | null;
  canGoBack: boolean;
  onChange: (value: AnswerValue | null) => void;
  onNext: () => void;
  onPrev: () => void;
  onOpenDrawer: () => void;
  aiOn: boolean;
  onToggleAi: () => void;
  /** AI mode UI (M07–M11); replaces the options and footer when set. */
  aiSlot?: ReactNode;
};

/** M04 (multi) / M05 (single): exactly one question on screen. */
export function QuestionView({
  question: q,
  index,
  questions,
  value,
  error,
  canGoBack,
  onChange,
  onNext,
  onPrev,
  onOpenDrawer,
  aiOn,
  onToggleAi,
  aiSlot,
}: Props) {
  const colors = useColors();
  const ui = useUi();
  const { t } = useI18n();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const multi = q.type === 'multi_choice';
  const chosen = selectedIds(value);
  const total = questions.length;

  const toggle = (optionId: string) => {
    if (!multi) return onChange({ option_id: optionId });
    const next = chosen.includes(optionId) ? chosen.filter((x) => x !== optionId) : [...chosen, optionId];
    onChange(next.length ? { option_ids: next } : null);
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Header: menu + progress */}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('question.openList')} onPress={onOpenDrawer} hitSlop={12}>
          <Text style={styles.menu}>☰</Text>
        </Pressable>
        <View style={styles.progressWrap}>
          <Text style={styles.progressText}>
            {t('question.progress', { n: index + 1, total })}
          </Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${((index + 1) / total) * 100}%` }]} />
          </View>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={t('question.aiMode')}
          accessibilityState={{ checked: aiOn }}
          onPress={onToggleAi}
          style={[styles.aiToggle, aiOn && styles.aiToggleOn]}
        >
          <Text style={[styles.aiText, aiOn && { color: colors.onPrimary }]}>AI</Text>
          <View style={[styles.knob, aiOn && styles.knobOn]} />
        </Pressable>
      </View>

      {aiSlot ?? (
      <>

      <ScrollView contentContainerStyle={{ padding: spacing.xl }}>
        <View style={ui.card}>
          <View style={styles.metaRow}>
            <Text style={styles.qLabel}>{t('question.label', { n: index + 1 })}</Text>
            {q.condition && (
              <View style={ui.chip}>
                <Text style={ui.chipText}>{t('question.shownBecause', { condition: conditionText(t, q, questions) })}</Text>
              </View>
            )}
          </View>
          {q.section && <Text style={styles.section}>{q.section}</Text>}
          <Text accessibilityRole="header" style={styles.qText}>
            {q.text}
          </Text>
          {q.help_text && <Text style={styles.help}>{q.help_text}</Text>}
          <Text style={styles.help}>{multi ? t('question.selectAll') : t('question.selectOne')}</Text>

          <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
            {q.options.map((o) => {
              const on = chosen.includes(o.id);
              return (
                <Pressable
                  key={o.id}
                  accessibilityRole={multi ? 'checkbox' : 'radio'}
                  accessibilityLabel={o.label}
                  accessibilityState={{ checked: on }}
                  onPress={() => toggle(o.id)}
                  style={[styles.option, on && styles.optionOn]}
                >
                  <View style={[multi ? styles.box : styles.radio, on && styles.markOn]}>
                    {on && <Text style={styles.tick}>{multi ? '✓' : '●'}</Text>}
                  </View>
                  <Text style={styles.optionText}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        {multi && chosen.length > 0 && <Text style={styles.count}>{t('question.selected', { count: chosen.length })}</Text>}
        {error && (
          <Text accessibilityRole="alert" style={ui.error}>
            {error}
          </Text>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('question.previous')}
          accessibilityState={{ disabled: !canGoBack }}
          disabled={!canGoBack}
          onPress={onPrev}
          style={[ui.secondaryBtn, !canGoBack && { opacity: 0.5 }]}
        >
          <Text style={ui.secondaryText}>{t('question.previousBtn')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('question.next')} onPress={onNext} style={ui.primaryBtn}>
          <Text style={ui.primaryText}>{t('question.nextBtn')}</Text>
        </Pressable>
      </View>
      </>
      )}
    </View>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  menu: { fontSize: 24, color: colors.text },
  progressWrap: { alignItems: 'center', gap: spacing.xs },
  progressText: { fontFamily: fonts.semibold, fontSize: fontSizes.md, color: colors.textTertiary },
  track: { width: 150, height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.primary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  qLabel: { fontFamily: fonts.semibold, fontSize: fontSizes.sm, letterSpacing: 1, color: colors.textTertiary },
  section: { fontFamily: fonts.medium, fontSize: fontSizes.sm, color: colors.primary, marginTop: spacing.sm },
  qText: { fontFamily: fonts.bold, fontSize: fontSizes.xxl, color: colors.text, marginTop: spacing.md },
  help: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.textTertiary, marginTop: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  markOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  tick: { color: colors.onPrimary, fontSize: 12, fontFamily: fonts.bold },
  optionText: { flex: 1, fontFamily: fonts.medium, fontSize: fontSizes.lg, color: colors.text },
  count: { fontFamily: fonts.medium, fontSize: fontSizes.base, color: colors.primaryText, textAlign: 'center', marginTop: spacing.lg },
  aiToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  aiToggleOn: { backgroundColor: colors.ai, borderColor: colors.ai },
  aiText: { fontFamily: fonts.semibold, fontSize: fontSizes.md, color: colors.text },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.borderStrong },
  knobOn: { backgroundColor: colors.onPrimary },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
