import Feather from '@expo/vector-icons/Feather';
import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../src/api/client';
import { useI18n } from '../src/i18n';
import { hasTranslationError, useCurrentSurvey } from '../src/survey/load';
import { respondentSchema, type RespondentForm } from '../src/survey/respondent';
import { setCurrentResponse, type StartedResponse } from '../src/survey/store';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

// M03: respondent details, then POST /responses.
export default function RespondentScreen() {
  const router = useRouter();
  const { t } = useI18n();
  // Reloads in the new language if it changed after the survey was loaded.
  const loaded = useCurrentSurvey();
  const [showIntro, setShowIntro] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RespondentForm>({
    resolver: zodResolver(respondentSchema),
    defaultValues: { name: '', mobile: '', consent: false },
  });

  if (!loaded) return <Redirect href="/" />;
  const { survey, version, questions } = loaded;

  const onSubmit = handleSubmit(async ({ name, mobile }) => {
    setError(null);
    try {
      const res = await api<StartedResponse>('/responses', {
        method: 'POST',
        body: {
          version_id: version.id,
          respondent_name: name.trim(),
          respondent_mobile: mobile,
          consent: true,
        },
      });
      setCurrentResponse(res);
      router.replace(`/response/${res.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('respondent.errors.startFailed'));
    }
  });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => router.back()}>
          <Text style={styles.link}>{t('respondent.back')}</Text>
        </Pressable>
        <Text style={styles.step}>{t('respondent.step')}</Text>

        {hasTranslationError(loaded) && (
          <View style={styles.notice}>
            <Feather name="info" size={16} color={colors.warning} />
            <Text style={styles.noticeText}>{t('survey.translationError')}</Text>
          </View>
        )}

        <Text accessibilityRole="header" style={styles.title}>
          {survey.title}
        </Text>
        <View style={styles.chips}>
          <Text style={styles.chip}>{survey.code}</Text>
          <Text style={styles.chip}>{version.version_name}</Text>
          <Text style={styles.muted}>{t('survey.questions', { count: questions.length })}</Text>
        </View>

        {survey.intro_script ? (
          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showIntro }}
              onPress={() => setShowIntro((v) => !v)}
            >
              <Text style={styles.cardTitle}>{t('respondent.readToRespondent')}</Text>
              <Text style={styles.muted}>{t('respondent.introScript')}</Text>
            </Pressable>
            {showIntro && <Text style={styles.intro}>{survey.intro_script}</Text>}
          </View>
        ) : null}

        <Text style={styles.label}>{t('respondent.name')}</Text>
        <Controller
          control={control}
          name="name"
          render={({ field }) => (
            <TextInput
              accessibilityLabel={t('respondent.name')}
              style={styles.input}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
        {errors.name && <Text style={styles.fieldError}>{t(errors.name.message ?? '')}</Text>}

        <Text style={[styles.label, styles.spaced]}>{t('respondent.mobile')}</Text>
        <View style={styles.mobileRow}>
          <Text style={styles.prefix}>+91</Text>
          <Controller
            control={control}
            name="mobile"
            render={({ field }) => (
              <TextInput
                accessibilityLabel={t('respondent.mobile')}
                keyboardType="number-pad"
                maxLength={10}
                style={[styles.input, styles.mobileInput]}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </View>
        {errors.mobile ? (
          <Text style={styles.fieldError}>{t(errors.mobile.message ?? '')}</Text>
        ) : (
          <Text style={styles.muted}>{t('respondent.mobileHint')}</Text>
        )}

        <Controller
          control={control}
          name="consent"
          render={({ field }) => (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: field.value }}
              onPress={() => field.onChange(!field.value)}
              style={styles.consentRow}
            >
              <View style={[styles.box, field.value && styles.boxChecked]}>
                {field.value && <Text style={styles.tick}>✓</Text>}
              </View>
              <Text style={styles.consentText}>{t('respondent.consent')}</Text>
            </Pressable>
          )}
        />
        {errors.consent && <Text style={styles.fieldError}>{t(errors.consent.message ?? '')}</Text>}

        {error && (
          <Text accessibilityRole="alert" style={styles.fieldError}>
            {error}
          </Text>
        )}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        disabled={isSubmitting}
        onPress={() => onSubmit()}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>{isSubmitting ? t('respondent.starting') : t('respondent.proceed')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  scroll: { paddingTop: spacing.lg, paddingBottom: spacing.xxl },
  step: {
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.muted,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.title,
    color: colors.text,
    marginTop: spacing.xl,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.warningTint,
  },
  noticeText: { flex: 1, fontFamily: fonts.medium, fontSize: fontSizes.sm, color: colors.textSecondary },
  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  chip: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    color: colors.textTertiary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  muted: { fontFamily: fonts.regular, fontSize: fontSizes.md, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  cardTitle: { fontFamily: fonts.semibold, fontSize: fontSizes.base, color: colors.text },
  intro: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.base,
    color: colors.textSecondary,
    borderLeftWidth: 3,
    borderLeftColor: colors.primaryTint,
    paddingLeft: spacing.md,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.textSecondary,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  spaced: { marginTop: spacing.lg },
  input: {
    height: sizes.inputHeight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.regular,
    fontSize: fontSizes.base,
    color: colors.text,
  },
  mobileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  prefix: { fontFamily: fonts.medium, fontSize: fontSizes.base, color: colors.textSecondary },
  mobileInput: { flex: 1 },
  fieldError: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: colors.onPrimary, fontFamily: fonts.bold },
  consentText: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.text },
  link: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.primary },
  button: {
    height: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { backgroundColor: colors.primaryHover },
  buttonText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.onPrimary },
});
