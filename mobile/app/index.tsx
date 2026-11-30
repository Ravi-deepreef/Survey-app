import { Redirect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../src/auth/AuthProvider';
import { colors, fonts, fontSizes, radius, sizes, spacing } from '../src/theme';

// Placeholder home screen; M2 replaces it with the survey list.
export default function HomeScreen() {
  const { status, user, logout } = useAuth();

  if (status === 'loading') return null;
  if (status === 'signed-out') return <Redirect href="/login" />;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Hi, {user.name}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={logout}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  content: { flex: 1, justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.title, color: colors.text },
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
