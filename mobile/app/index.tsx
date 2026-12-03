import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError } from '../src/api/client';
import { useAuth } from '../src/auth/AuthProvider';
import { useI18n } from '../src/i18n';
import { loadSurveyByCode, surveyListPath } from '../src/survey/load';
import { setCurrentSurvey } from '../src/survey/store';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

type SurveyListItem = {
  id: number;
  code: string;
  title: string;
  version_id: number;
  version_name: string;
  question_count: number;
};

// M02: enter a survey code or pick an assigned active survey.
export default function SelectSurveyScreen() {
  const { status, user, logout } = useAuth();
  const { lang, t, ready, hasChosen } = useI18n();
  const router = useRouter();
  const [surveys, setSurveys] = useState<SurveyListItem[]>([]);
  const [code, setCode] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mustChange = user?.must_change_password ?? false;
  const needsLanguage = ready && !hasChosen;
  // Survey titles come back in the chosen language; reload when it changes.
  useEffect(() => {
    if (status !== 'signed-in' || mustChange || !ready || !hasChosen) return;
    let alive = true;
    api<SurveyListItem[]>(surveyListPath(lang))
      .then((s) => alive && setSurveys(s))
      .catch(() => alive && setSurveys([]));
    return () => {
      alive = false;
    };
  }, [status, mustChange, ready, hasChosen, lang]);

  if (status === 'loading') return null;
  if (status === 'signed-out') return <Redirect href="/login" />;
  if (mustChange) return <Redirect href="/change-password" />;
  if (!ready) return null;
  // First sign-in on this device (or the choice was never saved): pick a language first.
  if (needsLanguage) return <Redirect href="/language" />;

  async function open(surveyCode: string) {
    const c = surveyCode.trim().toUpperCase();
    if (!c) return setError(t('survey.errors.enterCode'));
    setError(null);
    setBusy(true);
    try {
      setCurrentSurvey(await loadSurveyByCode(c, lang));
      router.push('/respondent');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError(t('survey.errors.notFound'));
      } else {
        setError(e instanceof Error ? e.message : t('survey.errors.loadFailed'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={styles.title}>
              {t('survey.greeting', { name: user.name })}
            </Text>
            <Text style={styles.subtitle}>{t('survey.subtitle')}</Text>
          </View>
          <View style={styles.account}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('language.change')}
              onPress={() => router.push('/language')}
              hitSlop={8}
              style={styles.langBtn}
            >
              <Feather name="globe" size={16} color={colors.primary} />
              <Text style={styles.link}>{lang === 'hi' ? 'हिन्दी' : 'English'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={logout} hitSlop={8}>
              <Text style={styles.link}>{t('common.signOut')}</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.label}>{t('survey.codeLabel')}</Text>
        <TextInput
          accessibilityLabel={t('survey.codeA11y')}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="SRV-XXXX"
          placeholderTextColor={colors.placeholder}
          style={styles.input}
          value={code}
          onChangeText={setCode}
        />
        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => open(code)}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>{t('survey.continue')}</Text>
        </Pressable>

        <Text style={styles.or}>{t('survey.or')}</Text>

        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>{t('survey.active')}</Text>
          <Text style={styles.muted}>{t('survey.available', { count: surveys.length })}</Text>
        </View>
        {surveys.map((s) => {
          const isSelected = s.code === selected;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              onPress={() => setSelected(s.code)}
              style={[styles.card, isSelected && styles.cardSelected]}
            >
              <Text style={styles.cardTitle}>{s.title}</Text>
              <View style={styles.chips}>
                <Text style={styles.chip}>{s.code}</Text>
                <Text style={styles.chip}>{s.version_name}</Text>
              </View>
              <Text style={styles.muted}>{t('survey.questions', { count: s.question_count })}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {selected && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => open(selected)}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>{t('survey.startWith', { code: selected })}</Text>
        </Pressable>
      )}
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
  scroll: { paddingBottom: spacing.xxl },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: spacing.xxl,
    marginBottom: spacing.xxl,
  },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.title, color: colors.text },
  subtitle: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.muted },
  label: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  input: {
    height: sizes.inputHeight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    fontFamily: fonts.semibold,
    fontSize: fontSizes.lg,
    color: colors.text,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.md,
    color: colors.danger,
    marginTop: spacing.sm,
  },
  button: {
    height: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
  },
  buttonPressed: { backgroundColor: colors.primaryHover },
  buttonText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.onPrimary },
  or: { textAlign: 'center', color: colors.muted, marginVertical: spacing.xl },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: fontSizes.base, color: colors.textSecondary },
  muted: { fontFamily: fonts.regular, fontSize: fontSizes.md, color: colors.muted },
  account: { alignItems: 'flex-end', gap: spacing.md, marginLeft: spacing.md },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  link: { fontFamily: fonts.medium, fontSize: fontSizes.md, color: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  cardSelected: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primaryTint },
  cardTitle: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.text },
  chips: { flexDirection: 'row', gap: spacing.sm },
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
});
