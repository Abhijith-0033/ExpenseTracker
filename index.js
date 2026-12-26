import { Platform } from 'react-native';

if (Platform.OS === 'android') {
  try {
    const { registerWidgetTaskHandler } = require('react-native-android-widget');
    const { widgetTaskHandler } = require('./widgets/widgetTaskHandler');
    registerWidgetTaskHandler(widgetTaskHandler);
  } catch (err) {
    // Gracefully skipped in Expo Go when native module isn't linked
    console.warn('Android widget task handler registration skipped:', err);
  }
}

import 'expo-router/entry';
