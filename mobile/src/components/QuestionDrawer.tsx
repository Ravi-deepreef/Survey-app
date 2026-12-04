import { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useI18n } from '../i18n';
import { answerLabel, isVisible, type Answers } from '../logic/visibility';
import { skipReason } from '../survey/text';
import type { LoadedSurvey } from '../survey/store';
import { fonts, fontSizes, radius, spacing, type Colors, useColors } from '../theme';
import { formatMobile, useUi } from './ui';

type Props = {
  visible: boolean;
  survey: LoadedSurvey;
  respondent: { name: string; mobile: string } | null;
  answers: Answers;
  current: number;
  onClose: () => void;
  onJump: (index: number) => void;
  onReview: () => void;
};

/** M06: every question with its status; tap a visible one to jump to it. */
export function QuestionDrawer({ visible, survey, respondent, answers, current, onClose, onJump, onReview }: Props) {
  const colors = useColors();
  const ui = useUi();
  const { t } = useI18n();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const qs = survey.questions;
  const visibleQs = qs.filter((q) => isVisible(q, qs, answers));
  const answered = visibleQs.filter((q) => answers[q.id]).length;
  const skipped = qs.length - visibleQs.length;
  const initials = (respondent?.name ?? '')
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.panel} testID="question-drawer">
          <View style={styles.head}>
            <View style={{ flex: 1, gap: spacing.sm }}>
              <Text style={styles.title}>{survey.survey.title}</Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                <Text style={ui.code}>{survey.survey.code}</Text>
                <Text style={styles.muted}>{survey.version.version_name}</Text>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('drawer.close')} onPress={onClose} hitSlop={12}>
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>

          {respondent && (
            <View style={styles.respondent}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
              <Text style={styles.body}>
                {respondent.name} · {formatMobile(respondent.mobile)}
              </Text>
            </View>
          )}

          <View style={styles.summary}>
            <Text style={styles.bold}>{t('drawer.answered', { answered, total: visibleQs.length })}</Text>
            <Text style={styles.muted}>{t('drawer.skipped', { count: skipped })}</Text>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.xs }}>
            {qs.map((q, i) => {
              const shown = isVisible(q, qs, answers);
              const isCurrent = i === current;
              if (!shown) {
                return (
                  <View key={q.id} style={styles.row}>
                    <Text style={[styles.num, styles.skipNum]}>{i + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.qText, styles.struck]} numberOfLines={1}>
                        {q.text}
                      </Text>
                      <Text style={styles.small}>{skipReason(t, q, qs, answers)}</Text>
                    </View>
                    <Text style={styles.muted}>⊖</Text>
                  </View>
                );
              }
              const label = answerLabel(q, answers[q.id]);
              return (
                <Pressable
                  key={q.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('drawer.questionA11y', { n: i + 1, text: q.text })}
                  onPress={() => onJump(i)}
                  style={[styles.row, isCurrent && styles.current]}
                >
                  <Text style={[styles.num, isCurrent && styles.numCurrent]}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.qText} numberOfLines={2}>
                      {q.text}
                    </Text>
                    {isCurrent ? (
                      <Text style={styles.currentTag}>{t('drawer.current')}</Text>
                    ) : label ? (
                      <Text style={styles.answer}>{label}</Text>
                    ) : null}
                  </View>
                  <Text style={label ? styles.ok : styles.muted}>{label ? '✓' : '○'}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ padding: spacing.lg }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('drawer.review')} onPress={onReview} style={ui.primaryBtn}>
              <Text style={ui.primaryText}>{t('drawer.review')}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(24,24,27,0.4)' },
  panel: { flex: 1, width: '85%', backgroundColor: colors.surface, borderTopRightRadius: 28, borderBottomRightRadius: 28 },
  head: { flexDirection: 'row', padding: spacing.xl, paddingBottom: spacing.md },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.xl, color: colors.text },
  close: { fontSize: 20, color: colors.text },
  respondent: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.semibold, color: colors.textSecondary },
  body: { fontFamily: fonts.medium, fontSize: fontSizes.base, color: colors.text },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bold: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.muted },
  small: { fontFamily: fonts.regular, fontSize: fontSizes.sm, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.card },
  current: { backgroundColor: colors.primaryTint, borderWidth: 1, borderColor: colors.primaryRing },
  num: {
    width: 32,
    height: 32,
    borderRadius: 16,
    textAlign: 'center',
    lineHeight: 32,
    backgroundColor: colors.surfaceMuted,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    overflow: 'hidden',
  },
  numCurrent: { backgroundColor: colors.primary, color: colors.onPrimary },
  skipNum: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, color: colors.muted },
  qText: { fontFamily: fonts.medium, fontSize: fontSizes.base, color: colors.text },
  struck: { color: colors.muted, textDecorationLine: 'line-through' },
  answer: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.success, marginTop: 2 },
  currentTag: { fontFamily: fonts.semibold, fontSize: fontSizes.xs, color: colors.primary, marginTop: 2 },
  ok: { fontSize: 18, color: colors.success },
});
