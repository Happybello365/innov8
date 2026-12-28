import apiClient from '../api/client';

/**
 * Driver delivery checkpoint entry (issue #671).
 *
 * Checkpoint submission is a network-dependent action: per the README's
 * offline-action rules it is NOT offline-queueable, so it is blocked while the
 * device is offline and the caller surfaces an inline explanation instead of
 * silently queueing work.
 */
export interface DeliveryCheckpointInput {
  tradeId: string;
  /** Free-form driver note attached to the checkpoint. */
  note?: string;
  latitude?: number;
  longitude?: number;
  /** Optional evidence reference already uploaded out-of-band. */
  evidenceCid?: string;
}

export interface DeliveryCheckpoint {
  id: string;
  tradeId: string;
  note?: string;
  latitude?: number;
  longitude?: number;
  evidenceCid?: string;
  recordedAt: string;
}

export type CheckpointErrorKind = 'offline' | 'permission' | 'validation' | 'network' | 'server';

export class DeliveryCheckpointError extends Error {
  readonly kind: CheckpointErrorKind;
  readonly retryable: boolean;

  constructor(kind: CheckpointErrorKind, message: string, retryable: boolean) {
    super(message);
    this.name = 'DeliveryCheckpointError';
    this.kind = kind;
    this.retryable = retryable;
  }
}

export const OFFLINE_CHECKPOINT_MESSAGE =
  'Delivery checkpoints need a connection. Reconnect to record this checkpoint.';

export const PERMISSION_CHECKPOINT_MESSAGE =
  'You do not have permission to record checkpoints for this delivery.';

export const validateCheckpointInput = (input: DeliveryCheckpointInput): string | null => {
  if (!input.tradeId || !input.tradeId.trim()) return 'A delivery must be selected.';
  if (input.note !== undefined && input.note.length > 500) {
    return 'Checkpoint note must be 500 characters or fewer.';
  }
  const { latitude, longitude } = input;
  if (latitude !== undefined && (latitude < -90 || latitude > 90)) {
    return 'Latitude must be between -90 and 90.';
  }
  if (longitude !== undefined && (longitude < -180 || longitude > 180)) {
    return 'Longitude must be between -180 and 180.';
  }
  return null;
};

const toCheckpointError = (error: unknown): DeliveryCheckpointError => {
  const e = error as {
    response?: { status?: number; data?: { message?: string; error?: string } };
    message?: string;
  };
  const status = e?.response?.status;
  const serverMessage = e?.response?.data?.message ?? e?.response?.data?.error;

  if (status === 401 || status === 403) {
    return new DeliveryCheckpointError(
      'permission',
      serverMessage ?? PERMISSION_CHECKPOINT_MESSAGE,
      false
    );
  }
  if (status === 400 || status === 422) {
    return new DeliveryCheckpointError(
      'validation',
      serverMessage ?? 'Checkpoint details are invalid.',
      false
    );
  }
  if (status !== undefined && status >= 500) {
    return new DeliveryCheckpointError(
      'server',
      serverMessage ?? 'The server could not record the checkpoint. Try again.',
      true
    );
  }
  // No response means we never reached the server: safe to retry.
  return new DeliveryCheckpointError(
    'network',
    serverMessage ?? e?.message ?? 'Could not reach the server. Try again.',
    true
  );
};

export const deliveryCheckpointApi = {
  /**
   * Submit a delivery checkpoint. Callers must check connectivity first and
   * block the action while offline (see `assertOnline`).
   */
  async submitCheckpoint(
    input: DeliveryCheckpointInput,
    isOnline: boolean
  ): Promise<DeliveryCheckpoint> {
    if (!isOnline) {
      throw new DeliveryCheckpointError('offline', OFFLINE_CHECKPOINT_MESSAGE, true);
    }
    const validationError = validateCheckpointInput(input);
    if (validationError) {
      throw new DeliveryCheckpointError('validation', validationError, false);
    }
    try {
      const { data } = await apiClient.post<DeliveryCheckpoint>(
        `/trades/${encodeURIComponent(input.tradeId)}/checkpoints`,
        {
          note: input.note,
          latitude: input.latitude,
          longitude: input.longitude,
          evidenceCid: input.evidenceCid,
        }
      );
      return data;
    } catch (error) {
      throw toCheckpointError(error);
    }
  },
};
