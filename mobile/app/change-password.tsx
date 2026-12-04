import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { useAuth } from '../src/auth/AuthProvider';
import { useI18n } from '../src/i18n';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

// Matches MIN_PASSWORD_LENGTH in backend/app/services/auth_extras.py.
const MIN_LENGTH = 8;

const schema = z
  .object({
    // Messages are i18n keys, translated (with {min}) when shown.
    current: z.string().min(1, 'password.errors.current'),
    next: z.string().min(MIN_LENGTH, 'password.errors.min'),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: 'password.errors.mismatch', path: ['confirm'] });
type Form = z.infer<typeof schema>;

const FIELDS: { name: keyof Form; label: string }[] = [
  { name: 'current', label: 'password.current' },
  { name: 'next', label: 'password.new' },
  { name: 'confirm', label: 'password.confirm' },
];

// Forced change-password screen (W07) for surveyors flagged with must_change_password.
export default function ChangePasswordScreen() {
  const { status, user, changePassword, logout } = useAuth();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { current: '', next: '', confirm: '' },
  });

  if (status === 'loading') return null;
  if (status === 'signed-out') return <Redirect href="/login" />;
  if (!user.must_change_password) return <Redirect href="/" />;

  const onSubmit = handleSubmit(async ({ current, next }) => {
    setError(null);
    try {
      await changePassword(current, next);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('password.errors.failed'));
    }
  });

  return (
    <SafeAreaView style={styles.safe}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('password.title')}
      </Text>
      <Text style={styles.subtitle}>{t('password.subtitle', { min: MIN_LENGTH })}</Text>

      {FIELDS.map(({ name, label }) => (
        <Controller
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <>
              <Text style={styles.label}>{t(label)}</Text>
              <TextInput
                accessibilityLabel={t(label)}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
              />
              {errors[name] && <Text style={styles.fieldError}>{t(errors[name]?.message ?? '', { min: MIN_LENGTH })}</Text>}
            </>
          )}
        />
      ))}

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
        <Text style={styles.buttonText}>{isSubmitting ? t('password.saving') : t('password.submit')}</Text>
      </Pressable>

      <Pressable accessibilityRole="button" onPress={logout} style={styles.signOut}>
        <Text style={styles.link}>{t('common.signOut')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.xl },
  title: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.title,
    color: colors.text,
    marginTop: spacing.xxxl,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.base,
    color: colors.muted,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.textSecondary,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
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
  fieldError: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    color: colors.danger,
    marginTop: spacing.xs,
  },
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
  signOut: { alignSelf: 'center', marginTop: spacing.lg },
  link: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.primary },
});
