import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Modal, Text } from 'react-native';
import LottieView from 'lottie-react-native';
import { Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';

interface SuccessAnimationProps {
  visible: boolean;
  onAnimationFinish: () => void;
  message?: string;
}

export const SuccessAnimation = ({ visible, onAnimationFinish, message = "Success!" }: SuccessAnimationProps) => {
  const { colors } = useTheme();
  const animationRef = useRef<LottieView>(null);

  useEffect(() => {
    if (visible) {
      animationRef.current?.play();
      // Safety fallback: always dismiss after 2.5 seconds
      const timer = setTimeout(() => {
        onAnimationFinish?.();
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [visible, onAnimationFinish]);

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      statusBarTranslucent={true}
    >
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.white }]}>
          <LottieView
            ref={animationRef}
            source={require('../assets/animations/check-mark.json')}
            autoPlay={false}
            loop={false}
            onAnimationFinish={onAnimationFinish}
            style={styles.lottie}
            resizeMode="contain"
          />
          <Text style={[styles.message, { color: colors.gray[900] }]}>{message}</Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    minWidth: 200,
    minHeight: 200,
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 12,
  },
  lottie: {
    width: 100,
    height: 100,
  },
  message: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
    textAlign: 'center',
    marginTop: 8,
  }
});
