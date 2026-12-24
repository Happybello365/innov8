import apiClient from '../api/client';

/**
 * #660 — Farmer inventory quick update.
 *
 * A farmer can adjust the quantity of a single inventory line from the
 * mobile app. The write is network-dependent, so per the README
 * "Mobile network state action guards" rules it is **not** queued while
 * offline: the caller disables the control and shows an inline
 * explanation instead.
 */
export interface FarmerInventoryItem {
  id: string;
  commodity: string;
  quantity: string;
  unit: string;
  updatedAt?: string;
}

export interface InventoryQuickUpdateInput {
  itemId: string;
  quantity: string;
}

export type InventoryUpdateState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; item: FarmerInventoryItem }
  | { status: 'error'; message: string };

export const OFFLINE_INVENTORY_MESSAGE =
  'You are offline. Inventory updates need a connection — reconnect to save your change.';

/** Quantity must be a positive decimal string (e.g. "12" or "12.5"). */
export function isValidQuantity(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^\d+(\.\d+)?$/.test(trimmed) && Number(trimmed) > 0;
}

export const farmerInventoryApi = {
  async listInventory(): Promise<FarmerInventoryItem[]> {
    const response = await apiClient.get('/farmer/inventory');
    return response.data;
  },

  async quickUpdate(input: InventoryQuickUpdateInput): Promise<FarmerInventoryItem> {
    const response = await apiClient.patch(`/farmer/inventory/${input.itemId}`, {
      quantity: input.quantity.trim(),
    });
    return response.data;
  },
};

/**
 * Runs a quick update, mapping failures to a user-facing message.
 * Never throws: the screen renders the returned state.
 */
export async function submitInventoryQuickUpdate(
  input: InventoryQuickUpdateInput,
  isOffline: boolean,
): Promise<InventoryUpdateState> {
  if (isOffline) {
    return { status: 'error', message: OFFLINE_INVENTORY_MESSAGE };
  }
  if (!isValidQuantity(input.quantity)) {
    return { status: 'error', message: 'Enter a quantity greater than zero.' };
  }
  try {
    const item = await farmerInventoryApi.quickUpdate(input);
    return { status: 'success', item };
  } catch (err: unknown) {
    const message =
      (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
      (err as Error)?.message ??
      'Could not save the inventory update. Please retry.';
    return { status: 'error', message };
  }
}
