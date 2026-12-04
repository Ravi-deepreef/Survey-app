import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { useAuth } from '../src/auth/AuthProvider';
import { LANGUAGES, useI18n } from '../src/i18n';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

const schema = z.object({
  // Messages are i18n keys, translated when shown.
  username: z.string().trim().min(1, 'login.errors.username'),
  password: z.string().min(1, 'login.errors.password'),
});
type Form = z.infer<typeof schema>;

// AuthProvider throws this (English) message for non-surveyor accounts; shown translated.
const NOT_SURVEYOR = 'This app is for surveyors. Use the web console.';

export default function LoginScreen() {
  const { status, user, login } = useAuth();
  const { t, lang, ready, hasChosen, setLang } = useI18n();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });

  if (status === 'signed-in') {
    return <Redirect href={user.must_change_password ? '/change-password' : '/'} />;
  }
  // Wait for the saved language so the screen never flashes in English first.
  if (!ready) return null;
  // First launch on this device: pick a language before signing in.
  if (!hasChosen) return <Redirect href="/language" />;

  const onSubmit = handleSubmit(async ({ username, password }) => {
    setError(null);
    try {
      await login(username, password);
    } catch (e) {
      if (e instanceof Error && e.message === NOT_SURVEYOR) setError(t('login.errors.notSurveyor'));
      else setError(e instanceof Error ? e.message : t('login.errors.failed'));
    }
  });

  return (
    <SafeAreaView style={styles.safe}>
      {/* Switch language without leaving login (e.g. a shared phone). Names stay in their own script. */}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('login.language')} style={styles.langSwitch}>
        {LANGUAGES.map((l, i) => {
          const on = l.code === lang;
          return (
            <View key={l.code} style={styles.langItem}>
              {i > 0 && <Text style={styles.langDivider}>|</Text>}
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={l.nativeName}
                accessibilityState={{ checked: on }}
                hitSlop={8}
                onPress={() => !on && setLang(l.code)}
                style={[styles.langOption, on && styles.langOptionOn]}
              >
                <Text style={[styles.langText, on && styles.langTextOn]}>{l.nativeName}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={styles.brand}>
        <View style={styles.logo} />
        <Text style={styles.brandName}>Survey-app</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {t('login.title')}
      </Text>
      <Text style={styles.subtitle}>{t('login.subtitle')}</Text>

      <Text style={styles.label}>{t('login.username')}</Text>
      <Controller
        control={control}
        name="username"
        render={({ field }) => (
          <TextInput
            accessibilityLabel={t('login.username')}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      {errors.username && <Text style={styles.fieldError}>{t(errors.username.message ?? '')}</Text>}

      <Text style={[styles.label, styles.spaced]}>{t('login.password')}</Text>
      <View style={styles.passwordRow}>
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <TextInput
              accessibilityLabel={t('login.password')}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              style={[styles.input, styles.passwordInput]}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showPassword ? t('login.hidePassword') : t('login.showPassword')}
          onPress={() => setShowPassword((v) => !v)}
          style={styles.toggle}
        >
          <Text style={styles.link}>{showPassword ? t('login.hide') : t('login.show')}</Text>
        </Pressable>
      </View>
      {errors.password && <Text style={styles.fieldError}>{t(errors.password.message ?? '')}</Text>}

      <Pressable
        accessibilityRole="link"
        style={styles.forgot}
        onPress={() => Alert.alert(t('login.forgot'), t('login.forgotBody'))}
      >
        <Text style={styles.link}>{t('login.forgot')}</Text>
      </Pressable>

      {error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isSubmitting }}
        disabled={isSubmitting}
        onPress={() => onSubmit()}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>{isSubmitting ? t('login.submitting') : t('login.submit')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.xl },
  langSwitch: { flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', marginTop: spacing.lg },
  langItem: { flexDirection: 'row', alignItems: 'center' },
  langDivider: { fontFamily: fonts.regular, fontSize: fontSizes.md, color: colors.borderStrong, marginHorizontal: spacing.xs },
  langOption: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md },
  langOptionOn: { backgroundColor: colors.primaryTint },
  langText: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.muted },
  langTextOn: { fontFamily: fonts.semibold, color: colors.primary },
  brand: { alignItems: 'center', marginTop: spacing.xl, gap: spacing.md },
  logo: { width: 64, height: 64, borderRadius: radius.card, backgroundColor: colors.primary },
  brandName: { fontFamily: fonts.bold, fontSize: fontSizes.lg, color: colors.text },
  title: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.title,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.xxl,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.base,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xxl,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.textSecondary,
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
  passwordRow: { justifyContent: 'center' },
  passwordInput: { paddingRight: 64 },
  toggle: { position: 'absolute', right: spacing.lg },
  fieldError: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  forgot: { alignSelf: 'flex-end', marginTop: spacing.md },
  link: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.primary },
  error: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.danger,
    marginTop: spacing.lg,
  },
  button: {
    height: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xxl,
  },
  buttonPressed: { backgroundColor: colors.primaryHover },
  buttonText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.onPrimary },
});
