import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { RootStackParamList } from '../types/navigation';
import { tradeApi } from '../api/trade';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { OfflineBanner } from '../components/OfflineBanner';

type Props = StackScreenProps<RootStackParamList, 'FarmerPayoutStatus'>;

export type PayoutStatus = 'loading' | 'success' | 'failure';

export interface PayoutStatusView {
  status: PayoutStatus;
  /** Human-readable payout state, e.g. "Payout released". */
  message: string;
  /** Amount in the trade's settlement asset, when known. */
  amount?: string;
  /** True when the last attempt failed because the device was offline. */
  offline?: boolean;
}

/**
 * #668 — Farmer payout status notification workflow.
 *
 * Read-only: it never queues work while offline (README offline-action
 * rules). While offline the screen shows the OfflineBanner and the
 * "Check payout status" action is disabled with an inline explanation;
 * acknowledged work (a successful status) is kept on screen and is not
 * discarded when connectivity drops.
 */
export function FarmerPayoutStatusScreen({ route }: Props): React.JSX.Element {
  const { tradeId } = route.params;
  const { isOffline } = useNetworkStatus();
  const [view, setView] = useState<PayoutStatusView>({
    status: 'loading',
    message: 'Checking payout status…',
  });

  const load = useCallback(async () => {
    setView({ status: 'loading', message: 'Checking payout status…' });
    try {
      const trade = await tradeApi.getTrade(tradeId);
      const payout = (trade as { payoutStatus?: string }).payoutStatus;
      if (payout === 'FAILED' || payout === 'REJECTED') {
        setView({
          status: 'failure',
          message: 'The payout could not be completed. You can retry once you are back online.',
        });
        return;
      }
      setView({
        status: 'success',
        message:
          payout === 'RELEASED' || payout === 'PAID'
            ? 'Payout released to your wallet.'
            : 'Payout is pending release.',
        amount: (trade as { amountUsdc?: string }).amountUsdc,
      });
    } catch (error) {
      const e = error as { response?: unknown; message?: string };
      const offline = !e?.response;
      setView({
        status: 'failure',
        offline,
        message: offline
          ? 'You appear to be offline. Reconnect to check your payout status.'
          : e?.message ?? 'Could not load payout status. Please try again.',
      });
    }
  }, [tradeId]);

  useEffect(() => {
    if (isOffline) {
      // Do not attempt a network call while offline; keep any acknowledged
      // success state visible instead of replacing it with an error.
      setView((prev) =>
        prev.status === 'success'
          ? prev
          : {
              status: 'failure',
              offline: true,
              message: 'You appear to be offline. Reconnect to check your payout status.',
            }
      );
      return;
    }
    void load();
  }, [isOffline, load]);

  const canRetry = !isOffline && view.status !== 'loading';

  return (
    <View style={styles.container} testID="farmer-payout-status-screen">
      {isOffline ? (
        <OfflineBanner message="Payout status can't be refreshed until the device reconnects." />
      ) : null}

      {view.status === 'loading' ? (
        <View style={styles.state} testID="payout-loading">
          <ActivityIndicator accessibilityLabel="Loading payout status" />
          <Text style={styles.message}>{view.message}</Text>
        </View>
      ) : null}

      {view.status === 'success' ? (
        <View style={styles.state} testID="payout-success">
          <Text style={styles.title}>Payout status</Text>
          <Text style={styles.message}>{view.message}</Text>
          {view.amount ? <Text style={styles.amount}>{view.amount}</Text> : null}
        </View>
      ) : null}

      {view.status === 'failure' ? (
        <View style={styles.state} testID="payout-failure">
          <Text style={styles.title}>Payout status unavailable</Text>
          <Text style={styles.message}>{view.message}</Text>
        </View>
      ) : null}

      <TouchableOpacity
        testID="payout-retry"
        accessibilityRole="button"
        accessibilityState={{ disabled: !canRetry }}
        disabled={!canRetry}
        onPress={() => void load()}
        style={[styles.button, !canRetry && styles.buttonDisabled]}
      >
        <Text style={styles.buttonText}>
          {isOffline ? 'Reconnect to retry' : 'Check payout status'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  state: { gap: 6 },
  title: { fontSize: 16, fontWeight: '700' },
  message: { fontSize: 14 },
  amount: { fontSize: 20, fontWeight: '700' },
  button: {
    backgroundColor: '#1f7a3d',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontWeight: '700' },
});

export default FarmerPayoutStatusScreen;
