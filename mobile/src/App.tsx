import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityIndicator, View, useColorScheme } from 'react-native';

import { useAuthStore } from './stores/authStore';
import {
  registerForPushNotifications,
  storePushTokenOnBackend,
  checkNotificationPermissions,
} from './services/notification.service';
import { AppNavigator } from './navigation/AppNavigator';
import { AppVersionGate } from './components/AppVersionGate';
import { initCrashReporting } from './services/crashReporting.service';
import { BiometricLockOverlay } from './components/BiometricLockOverlay';
import { useBiometricLock } from './hooks/useBiometricLock';
import { validateDeviceSetup } from './services/deviceSetup.service';

// Install before the first render so boot-time crashes are captured too.
initCrashReporting();

export default function App() {
  const scheme = useColorScheme();
  const { getToken, token, isAdmin } = useAuthStore();
  const [bootstrapped, setBootstrapped] = useState(false);
  // Optional biometric re-auth on resume (issue #258); inert when signed out.
  const { locked, unlock } = useBiometricLock(!!token);

  useEffect(() => {
    getToken().finally(() => setBootstrapped(true));
  }, [getToken]);

  // Field agent device setup checklist (issue #742): validate permissions,
  // wallet connection and offline readiness once the session is restored.
  // The result is exposed on the global scope so the checklist screen can
  // confirm completion without collecting any personal data.
  useEffect(() => {
    if (!bootstrapped) return;
    let cancelled = false;
    validateDeviceSetup({ isAuthenticated: !!token }).then((result) => {
      if (cancelled) return;
      (globalThis as { __deviceSetupResult?: typeof result }).__deviceSetupResult = result;
    });
    return () => {
      cancelled = true;
    };
  }, [bootstrapped, token]);

  useEffect(() => {
    if (!token) return;

    const setupNotifications = async () => {
      const hasPermission = await checkNotificationPermissions();
      if (!hasPermission) return;

      const pushToken = await registerForPushNotifications();
      if (pushToken) {
        await storePushTokenOnBackend(pushToken, token);
      }
    };

    // Notification taps are routed inside AppNavigator, which owns the
    // navigation ref (issue #259).
    setupNotifications();
  }, [token]);

  const isDark = scheme === 'dark';

  if (!bootstrapped) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: isDark ? '#0f1f0f' : '#f0f4f0' }}>
        <ActivityIndicator size="large" color={isDark ? '#4caf50' : '#2d6a2d'} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppVersionGate>
          <AppNavigator isAuthenticated={!!token} isAdmin={isAdmin} />
          {locked && <BiometricLockOverlay onUnlock={unlock} />}
        </AppVersionGate>
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
