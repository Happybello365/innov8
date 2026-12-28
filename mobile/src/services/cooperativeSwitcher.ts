/**
 * Cooperative switcher for field users (#669).
 *
 * Field users belong to one or more agricultural cooperatives and need to
 * switch the active cooperative context. Per the README offline-action rules,
 * switching is a network-dependent action: it is disabled while offline and
 * never queued. Acknowledged work (the last confirmed cooperative) is kept so
 * a failed or offline switch never loses the user's current context.
 */

export interface Cooperative {
  id: string;
  name: string;
  role: 'member' | 'officer' | 'admin';
}

export type SwitchState =
  | { status: 'idle' }
  | { status: 'loading'; targetId: string }
  | { status: 'success'; cooperative: Cooperative }
  | { status: 'error'; message: string; retryable: boolean };

export interface SwitchResult {
  ok: boolean;
  cooperative?: Cooperative;
  message?: string;
  retryable?: boolean;
}

export type SwitchCooperativeFn = (cooperativeId: string) => Promise<SwitchResult>;

export interface CooperativeSwitcherDeps {
  isOffline: boolean;
  switchCooperative: SwitchCooperativeFn;
  onAcknowledged?: (cooperative: Cooperative) => void;
}

export interface CooperativeSwitcher {
  getState(): SwitchState;
  getActive(): Cooperative | null;
  canSwitch(cooperativeId: string): { allowed: boolean; reason?: string };
  switchTo(cooperativeId: string): Promise<SwitchState>;
  retry(): Promise<SwitchState>;
}

export function createCooperativeSwitcher(
  cooperatives: Cooperative[],
  deps: CooperativeSwitcherDeps,
  initialActiveId?: string
): CooperativeSwitcher {
  let state: SwitchState = { status: 'idle' };
  let active: Cooperative | null =
    cooperatives.find((c) => c.id === initialActiveId) ?? null;
  let lastTargetId: string | null = null;

  const find = (id: string) => cooperatives.find((c) => c.id === id) ?? null;

  const canSwitch = (cooperativeId: string) => {
    if (deps.isOffline) {
      return {
        allowed: false,
        reason: 'You are offline. Switching cooperatives requires a connection.',
      };
    }
    if (!find(cooperativeId)) {
      return { allowed: false, reason: 'Unknown cooperative.' };
    }
    if (active && active.id === cooperativeId) {
      return { allowed: false, reason: 'Already the active cooperative.' };
    }
    return { allowed: true };
  };

  const switchTo = async (cooperativeId: string): Promise<SwitchState> => {
    lastTargetId = cooperativeId;
    const check = canSwitch(cooperativeId);
    if (!check.allowed) {
      state = {
        status: 'error',
        message: check.reason ?? 'Cannot switch cooperative.',
        retryable: !deps.isOffline,
      };
      return state;
    }

    state = { status: 'loading', targetId: cooperativeId };
    try {
      const result = await deps.switchCooperative(cooperativeId);
      if (!result.ok) {
        // Keep the previously acknowledged cooperative intact.
        state = {
          status: 'error',
          message: result.message ?? 'Could not switch cooperative.',
          retryable: result.retryable ?? true,
        };
        return state;
      }
      const next = result.cooperative ?? find(cooperativeId);
      if (!next) {
        state = {
          status: 'error',
          message: 'Cooperative not found.',
          retryable: false,
        };
        return state;
      }
      active = next;
      deps.onAcknowledged?.(next);
      state = { status: 'success', cooperative: next };
      return state;
    } catch (err) {
      state = {
        status: 'error',
        message:
          err instanceof Error ? err.message : 'Could not switch cooperative.',
        retryable: true,
      };
      return state;
    }
  };

  const retry = async (): Promise<SwitchState> => {
    if (!lastTargetId) {
      return state;
    }
    return switchTo(lastTargetId);
  };

  return {
    getState: () => state,
    getActive: () => active,
    canSwitch,
    switchTo,
    retry,
  };
}
