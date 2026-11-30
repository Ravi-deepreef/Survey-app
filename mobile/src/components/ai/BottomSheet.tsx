import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Dimensions, Easing, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { useColors } from '../../theme';
import { useAiColors, useMotion } from './aiTheme';

type Props = {
  children: ReactNode;
  /** Android back button. */
  onRequestClose: () => void;
  accessibilityLabel: string;
};

/** M11: scrim + sheet sliding up from the bottom (Animated translateY). */
export function BottomSheet({ children, onRequestClose, accessibilityLabel }: Props) {
  const colors = useColors();
  const ai = useAiColors();
  const motion = useMotion();
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const v = useRef(new Animated.Value(motion ? 0 : 1)).current;
  const height = Dimensions.get('window').height;

  useEffect(() => {
    if (!motion) return v.setValue(1);
    const a = Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [motion, v]);

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={onRequestClose}>
      <View style={styles.root}>
        <Animated.View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, { backgroundColor: ai.scrim, opacity: v }]}
        />
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              maxHeight: height * 0.9,
              paddingBottom: bottomInset + 16,
              transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] }) }],
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: ai.handle }]} />
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 8,
    shadowColor: '#09090B',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 16,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
});
