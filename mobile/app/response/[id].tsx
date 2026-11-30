import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, fontSizes, spacing } from '../../src/theme';

// Placeholder: the question screen is built in M3.
export default function ResponseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SafeAreaView style={styles.safe}>
      <Text style={styles.title}>Response #{id}</Text>
      <Text style={styles.text}>Question screen comes in M3</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  title: { fontFamily: fonts.bold, fontSize: fontSizes.xl, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: fontSizes.base, color: colors.muted },
});
