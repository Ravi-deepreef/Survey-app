import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../src/auth/AuthProvider';
import { LANGUAGES, translate, useI18n, type Lang } from '../src/i18n';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

const SUB_LABEL: Record<Lang, string> = { en: 'language.englishSub', hi: 'language.hindiSub' };

// Language choice. Shown on first launch before login (so login is already in the chosen
// language), after sign-in for an older install that never saved one, and from
// "Change language" on M02. Continue goes back, or to "/" (login when signed out).
export default function LanguageScreen() {
  const { status } = useAuth();
  const { lang, hasChosen, setLang } = useI18n();
  const router = useRouter();
  const [selected, setSelected] = useState<Lang>(hasChosen ? lang : 'en');
  const [busy, setBusy] = useState(false);

  if (status === 'loading') return null;

  const chosen = LANGUAGES.find((l) => l.code === selected)!;
  const continueLabel = translate(selected, 'language.continueIn', { language: chosen.nativeName });

  async function onContinue() {
    setBusy(true);
    await setLang(selected);
    setBusy(false);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.icon}>
          <Feather name="globe" size={28} color={colors.primary} />
        </View>
        {/* Bilingual on purpose: the surveyor has not picked a language yet. */}
        <Text accessibilityRole="header" style={styles.title}>
          {translate('en', 'language.title')}
        </Text>
        <Text style={styles.titleHi}>{translate('hi', 'language.title')}</Text>
        <Text style={styles.subtitle}>{translate(selected, 'language.subtitle')}</Text>

        <View style={styles.cards}>
          {LANGUAGES.map((l) => {
            const on = l.code === selected;
            return (
              <Pressable
                key={l.code}
                accessibilityRole="radio"
                accessibilityLabel={`${l.nativeName}, ${translate(l.code, SUB_LABEL[l.code])}`}
                accessibilityState={{ checked: on }}
                onPress={() => setSelected(l.code)}
                style={[styles.card, on && styles.cardOn]}
              >
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{l.code === 'hi' ? 'अ' : 'A'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{l.nativeName}</Text>
                  <Text style={styles.cardSub}>{translate(l.code, SUB_LABEL[l.code])}</Text>
                </View>
                <View style={[styles.check, on && styles.checkOn]}>
                  {on && <Feather name="check" size={16} color={colors.onPrimary} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={continueLabel}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={onContinue}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>{continueLabel}</Text>
        <Feather name="arrow-right" size={20} color={colors.onPrimary} />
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
  scroll: { paddingTop: spacing.xxxl, paddingBottom: spacing.xxl },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.card,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.title, color: colors.text, marginTop: spacing.xl },
  titleHi: { fontFamily: fonts.semibold, fontSize: fontSizes.xxl, color: colors.textSecondary, marginTop: spacing.xs },
  subtitle: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.muted, marginTop: spacing.md },
  cards: { gap: spacing.md, marginTop: spacing.xxl },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 88,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  cardOn: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primaryTint },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: fontSizes.lg, color: colors.primaryText },
  cardTitle: { fontFamily: fonts.semibold, fontSize: fontSizes.xl, color: colors.text },
  cardSub: { fontFamily: fonts.regular, fontSize: fontSizes.md, color: colors.muted, marginTop: 2 },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  button: {
    height: sizes.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { backgroundColor: colors.primaryHover },
  buttonText: { fontFamily: fonts.semibold, fontSize: fontSizes.lg, color: colors.onPrimary },
});
