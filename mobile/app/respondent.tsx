import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '../src/api/client';
import { respondentSchema, type RespondentForm } from '../src/survey/respondent';
import { getCurrentSurvey, setCurrentResponse, type StartedResponse } from '../src/survey/store';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

// M03: respondent details, then POST /responses.
export default function RespondentScreen() {
  const router = useRouter();
  const loaded = getCurrentSurvey();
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
      setError(e instanceof Error ? e.message : 'Could not start the response');
    }
  });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()}>
          <Text style={styles.link}>‹ Back</Text>
        </Pressable>
        <Text style={styles.step}>Step 1 of 2 · Respondent</Text>

        <Text accessibilityRole="header" style={styles.title}>
          {survey.title}
        </Text>
        <View style={styles.chips}>
          <Text style={styles.chip}>{survey.code}</Text>
          <Text style={styles.chip}>{version.version_name}</Text>
          <Text style={styles.muted}>{questions.length} questions</Text>
        </View>

        {survey.intro_script ? (
          <View style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showIntro }}
              onPress={() => setShowIntro((v) => !v)}
            >
              <Text style={styles.cardTitle}>Read to respondent</Text>
              <Text style={styles.muted}>Intro script</Text>
            </Pressable>
            {showIntro && <Text style={styles.intro}>{survey.intro_script}</Text>}
          </View>
        ) : null}

        <Text style={styles.label}>Respondent name</Text>
        <Controller
          control={control}
          name="name"
          render={({ field }) => (
            <TextInput
              accessibilityLabel="Respondent name"
              style={styles.input}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
        {errors.name && <Text style={styles.fieldError}>{errors.name.message}</Text>}

        <Text style={[styles.label, styles.spaced]}>Mobile number</Text>
        <View style={styles.mobileRow}>
          <Text style={styles.prefix}>+91</Text>
          <Controller
            control={control}
            name="mobile"
            render={({ field }) => (
              <TextInput
                accessibilityLabel="Mobile number"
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
          <Text style={styles.fieldError}>{errors.mobile.message}</Text>
        ) : (
          <Text style={styles.muted}>We'll only use this to verify the interview.</Text>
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
              <Text style={styles.consentText}>Respondent agreed to take part</Text>
            </Pressable>
          )}
        />
        {errors.consent && <Text style={styles.fieldError}>{errors.consent.message}</Text>}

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
        <Text style={styles.buttonText}>{isSubmitting ? 'Starting…' : 'Proceed →'}</Text>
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
