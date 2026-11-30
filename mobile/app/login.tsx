import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';

import { useAuth } from '../src/auth/AuthProvider';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

const schema = z.object({
  username: z.string().trim().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
});
type Form = z.infer<typeof schema>;

export default function LoginScreen() {
  const { status, user, login } = useAuth();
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

  const onSubmit = handleSubmit(async ({ username, password }) => {
    setError(null);
    try {
      await login(username, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign in failed');
    }
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.brand}>
        <View style={styles.logo} />
        <Text style={styles.brandName}>Survey-app</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        Surveyor sign in
      </Text>
      <Text style={styles.subtitle}>Use the credentials from your field supervisor.</Text>

      <Text style={styles.label}>Username</Text>
      <Controller
        control={control}
        name="username"
        render={({ field }) => (
          <TextInput
            accessibilityLabel="Username"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      {errors.username && <Text style={styles.fieldError}>{errors.username.message}</Text>}

      <Text style={[styles.label, styles.spaced]}>Password</Text>
      <View style={styles.passwordRow}>
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <TextInput
              accessibilityLabel="Password"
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
          accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          onPress={() => setShowPassword((v) => !v)}
          style={styles.toggle}
        >
          <Text style={styles.link}>{showPassword ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>
      {errors.password && <Text style={styles.fieldError}>{errors.password.message}</Text>}

      <Pressable
        accessibilityRole="link"
        style={styles.forgot}
        onPress={() => Alert.alert('Forgot password?', 'Contact your admin to reset your password.')}
      >
        <Text style={styles.link}>Forgot password?</Text>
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
        <Text style={styles.buttonText}>{isSubmitting ? 'Signing in…' : 'Sign in →'}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.xl },
  brand: { alignItems: 'center', marginTop: spacing.xxxl, gap: spacing.md },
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
