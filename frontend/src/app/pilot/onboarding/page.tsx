"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { AlertCircle, CheckCircle2, Circle, ListChecks } from "lucide-react";
import {
  PILOT_CHECKLIST_STEPS,
  isChecklistComplete,
  loadCompletedSteps,
  persistCompletedSteps,
  toggleStep,
} from "./checklistHelpers";

export default function PilotOnboardingChecklistPage() {
  const { address, isAuthenticated, connectWallet } = useAuth();

  const [completed, setCompleted] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !address) {
      setLoading(false);
      setCompleted([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      setCompleted(loadCompletedSteps(address));
    } catch {
      setError("We could not load your onboarding progress. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, address]);

  const handleToggle = useCallback(
    (stepId: string) => {
      if (!address) return;
      setCompleted((prev) => {
        const next = toggleStep(prev, stepId);
        persistCompletedSteps(address, next);
        return next;
      });
      setStatusMessage(null);
    },
    [address],
  );

  const handleReset = useCallback(() => {
    if (!address) return;
    setCompleted([]);
    persistCompletedSteps(address, []);
    setStatusMessage("Progress reset. You can start the checklist again.");
  }, [address]);

  const done = useMemo(() => isChecklistComplete(completed), [completed]);
  const progress = PILOT_CHECKLIST_STEPS.length
    ? Math.round((completed.length / PILOT_CHECKLIST_STEPS.length) * 100)
    : 0;

  if (loading) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-6" data-testid="pilot-checklist-loading">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-80" />
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !address) {
    return (
      <div className="p-6 max-w-3xl mx-auto" data-testid="pilot-checklist-unauthorized">
        <EmptyState
          icon={<AlertCircle className="w-6 h-6" />}
          title="Connect your wallet to start onboarding"
          description="The pilot onboarding checklist is tied to your wallet address. Connect your wallet to track your progress."
          action={
            <button
              type="button"
              onClick={connectWallet}
              className="px-5 py-2.5 bg-gold text-text-inverse font-semibold rounded-lg hover:bg-gold-hover transition-colors"
            >
              Connect wallet
            </button>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-3xl mx-auto" data-testid="pilot-checklist-error">
        <div
          role="alert"
          className="bg-status-danger/10 border border-status-danger/40 rounded-lg p-4 text-center"
        >
          <p className="text-status-danger">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setCompleted(loadCompletedSteps(address));
            }}
            className="mt-4 px-4 py-2 text-sm font-medium bg-bg-elevated hover:bg-bg-card rounded-md border border-border-default transition-colors"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6" data-testid="pilot-checklist">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-text-primary flex items-center gap-2">
            <ListChecks className="w-7 h-7 text-gold" aria-hidden="true" />
            Pilot onboarding checklist
          </h1>
          <p className="text-text-secondary mt-1">
            Complete these steps to get the most out of the innov8 pilot.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="text-sm text-gold hover:underline self-start sm:self-auto"
        >
          Back to dashboard
        </Link>
      </div>

      <div
        className="rounded-xl border border-border-default bg-bg-card p-4"
        aria-live="polite"
      >
        <div className="flex items-center justify-between text-sm text-text-secondary">
          <span>
            {completed.length} of {PILOT_CHECKLIST_STEPS.length} steps complete
          </span>
          <span>{progress}%</span>
        </div>
        <div
          className="mt-2 h-2 w-full rounded-full bg-bg-elevated overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label="Onboarding progress"
        >
          <div
            className="h-full bg-gold transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {done && (
        <div
          role="status"
          data-testid="pilot-checklist-success"
          className="flex items-center gap-2 rounded-lg border border-status-success/40 bg-status-success/10 p-4 text-sm text-status-success"
        >
          <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          You have completed the pilot onboarding checklist.
        </div>
      )}

      {statusMessage && (
        <p role="status" className="text-sm text-text-secondary">
          {statusMessage}
        </p>
      )}

      <ul className="space-y-3">
        {PILOT_CHECKLIST_STEPS.map((step) => {
          const isDone = completed.includes(step.id);
          return (
            <li
              key={step.id}
              className="rounded-xl border border-border-default bg-bg-card p-4 flex flex-col sm:flex-row sm:items-start gap-3"
            >
              <button
                type="button"
                onClick={() => handleToggle(step.id)}
                aria-pressed={isDone}
                aria-label={`${isDone ? "Mark incomplete" : "Mark complete"}: ${step.title}`}
                className="mt-0.5 flex-shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
              >
                {isDone ? (
                  <CheckCircle2 className="w-6 h-6 text-status-success" aria-hidden="true" />
                ) : (
                  <Circle className="w-6 h-6 text-text-muted" aria-hidden="true" />
                )}
              </button>
              <div className="flex-1 min-w-0">
                <h2
                  className={`font-semibold ${
                    isDone ? "text-text-secondary line-through" : "text-text-primary"
                  }`}
                >
                  {step.title}
                </h2>
                <p className="text-sm text-text-secondary mt-1">{step.description}</p>
                <Link
                  href={step.href}
                  className="inline-block mt-2 text-sm text-gold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded"
                >
                  {step.cta}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleReset}
          className="px-4 py-2 text-sm font-medium bg-bg-elevated hover:bg-bg-card rounded-md border border-border-default transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          Reset progress
        </button>
      </div>
    </div>
  );
}
