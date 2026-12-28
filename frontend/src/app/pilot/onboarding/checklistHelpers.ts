export interface ChecklistStep {
  id: string;
  title: string;
  description: string;
  href: string;
  cta: string;
}

export const PILOT_CHECKLIST_STEPS: ChecklistStep[] = [
  {
    id: "connect-wallet",
    title: "Connect your Stellar wallet",
    description:
      "Link the Freighter wallet you will use for pilot trades so we can attribute activity to your account.",
    href: "/dashboard",
    cta: "Go to dashboard",
  },
  {
    id: "fund-wallet",
    title: "Fund your testnet wallet",
    description:
      "Add testnet USDC to your wallet. Pilot trades are capped, so a small balance is enough.",
    href: "/vault",
    cta: "Open vault",
  },
  {
    id: "create-trade",
    title: "Create your first trade",
    description:
      "Create a trade within the pilot limit to confirm your account is ready for the pilot.",
    href: "/trades/create",
    cta: "Create trade",
  },
  {
    id: "review-trade",
    title: "Review and confirm the trade",
    description:
      "Track the trade from your trades list and confirm the status updates as expected.",
    href: "/trades",
    cta: "View trades",
  },
  {
    id: "read-guide",
    title: "Read the pilot help guide",
    description:
      "Review fees, disputes and cNGN questions before you invite your cooperative.",
    href: "/help",
    cta: "Open help",
  },
];

export const CHECKLIST_STORAGE_PREFIX = "amana:pilot-onboarding-checklist:";

export function checklistStorageKey(address: string): string {
  return `${CHECKLIST_STORAGE_PREFIX}${address}`;
}

export function loadCompletedSteps(address: string): string[] {
  try {
    const raw = localStorage.getItem(checklistStorageKey(address));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validIds = new Set(PILOT_CHECKLIST_STEPS.map((step) => step.id));
    return parsed.filter(
      (id): id is string => typeof id === "string" && validIds.has(id),
    );
  } catch {
    return [];
  }
}

export function persistCompletedSteps(address: string, completed: string[]): void {
  try {
    localStorage.setItem(checklistStorageKey(address), JSON.stringify(completed));
  } catch {}
}

export function toggleStep(completed: string[], stepId: string): string[] {
  const validIds = new Set(PILOT_CHECKLIST_STEPS.map((step) => step.id));
  if (!validIds.has(stepId)) return completed;
  return completed.includes(stepId)
    ? completed.filter((id) => id !== stepId)
    : [...completed, stepId];
}

export function isChecklistComplete(completed: string[]): boolean {
  return PILOT_CHECKLIST_STEPS.every((step) => completed.includes(step.id));
}
