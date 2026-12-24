import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { StackScreenProps } from '@react-navigation/stack';
import type { RootStackParamList } from '../types/navigation';
import type { Trade } from '../types/trade';
import { tradeApi } from '../api/trade';
import { offlineService } from '../services/offline.service';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { OfflineBanner } from '../components/OfflineBanner';
import { formatAmount, formatDate } from '../utils/formatAmount';

type Props = StackScreenProps<RootStackParamList, 'SettlementReceipt'>;

type ReceiptState =
  | { status: 'loading' }
  | { status: 'success'; trade: Trade; fromCache: boolean }
  | { status: 'error'; message: string };

/**
 * #665 — Offline-capable settlement receipt view.
 *
 * Read-only screen: it never queues writes. While offline it serves the
 * cached trade from `offlineService` (README offline-action rules) and
 * disables the refresh action with an inline explanation.
 */
export default function SettlementReceiptScreen({ route, navigation }: Props) {
  const { tradeId } = route.params;
  const { isOffline } = useNetworkStatus();
  const [state, setState] = useState<ReceiptState>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      if (isOffline) {
        const cached = await offlineService.getCachedTradeDetail(tradeId);
        if (cached) {
          setState({ status: 'success', trade: cached, fromCache: true });
          return;
        }
        setState({
          status: 'error',
          message: 'This receipt is not available offline. Reconnect to load it.',
        });
        return;
      }

      const trade = await tradeApi.getTrade(tradeId);
      await offlineService.cacheTradeDetail(trade);
      setState({ status: 'success', trade, fromCache: false });
    } catch (error) {
      const cached = await offlineService.getCachedTradeDetail(tradeId).catch(() => null);
      if (cached) {
        setState({ status: 'success', trade: cached, fromCache: true });
        return;
      }
      const message =
        (error as { response?: { data?: { message?: string } }; message?: string })?.response?.data
          ?.message ??
        (error as { message?: string })?.message ??
        'Could not load the settlement receipt.';
      setState({ status: 'error', message });
    }
  }, [isOffline, tradeId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ScrollView contentContainerStyle={styles.container} testID="settlement-receipt-screen">
      {isOffline ? (
        <OfflineBanner message="You're offline. Showing the last saved receipt; refresh is disabled until you reconnect." />
      ) : null}

      {state.status === 'loading' ? (
        <View style={styles.center} testID="settlement-receipt-loading">
          <ActivityIndicator size="large" />
          <Text style={styles.muted}>Loading settlement receipt…</Text>
        </View>
      ) : null}

      {state.status === 'error' ? (
        <View style={styles.center} testID="settlement-receipt-error">
          <Text style={styles.errorTitle}>Receipt unavailable</Text>
          <Text style={styles.muted}>{state.message}</Text>
          <TouchableOpacity
            style={[styles.button, isOffline && styles.buttonDisabled]}
            onPress={() => void load()}
            disabled={isOffline}
            accessibilityRole="button"
            accessibilityState={{ disabled: isOffline }}
            testID="settlement-receipt-retry"
          >
            <Text style={styles.buttonText}>Retry</Text>
          </TouchableOpacity>
          {isOffline ? (
            <Text style={styles.muted}>Retry is disabled while offline.</Text>
          ) : null}
        </View>
      ) : null}

      {state.status === 'success' ? (
        <View testID="settlement-receipt-success">
          <Text style={styles.title}>Settlement receipt</Text>
          {state.fromCache ? (
            <Text style={styles.muted} testID="settlement-receipt-cached">
              Saved copy — last synced data.
            </Text>
          ) : null}

          <View style={styles.row}>
            <Text style={styles.label}>Trade</Text>
            <Text style={styles.value}>{state.trade.tradeId}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Status</Text>
            <Text style={styles.value}>{state.trade.status}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Amount</Text>
            <Text style={styles.value}>{formatAmount(state.trade.amountUsdc)} USDC</Text>
          </View>
          {state.trade.commodity ? (
            <View style={styles.row}>
              <Text style={styles.label}>Commodity</Text>
              <Text style={styles.value}>
                {state.trade.commodity}
                {state.trade.quantity ? ` · ${state.trade.quantity} ${state.trade.unit ?? ''}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.label}>Buyer</Text>
            <Text style={styles.value}>{state.trade.buyerAddress}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Seller</Text>
            <Text style={styles.value}>{state.trade.sellerAddress}</Text>
          </View>
          {state.trade.updatedAt ? (
            <View style={styles.row}>
              <Text style={styles.label}>Settled</Text>
              <Text style={styles.value}>{formatDate(state.trade.updatedAt)}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.button, isOffline && styles.buttonDisabled]}
            onPress={() => void load()}
            disabled={isOffline}
            accessibilityRole="button"
            accessibilityState={{ disabled: isOffline }}
            testID="settlement-receipt-refresh"
          >
            <Text style={styles.buttonText}>Refresh</Text>
          </TouchableOpacity>
          {isOffline ? (
            <Text style={styles.muted}>Refresh is disabled while offline.</Text>
          ) : null}

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            testID="settlement-receipt-back"
          >
            <Text style={styles.secondaryButtonText}>Back</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 32 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
  label: { fontSize: 13, color: '#6B7280' },
  value: { fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  muted: { fontSize: 13, color: '#6B7280' },
  errorTitle: { fontSize: 16, fontWeight: '700', color: '#B91C1C' },
  button: {
    backgroundColor: '#16A34A',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#FFFFFF', fontWeight: '700' },
  secondaryButton: { paddingVertical: 12, alignItems: 'center' },
  secondaryButtonText: { color: '#16A34A', fontWeight: '600' },
});
