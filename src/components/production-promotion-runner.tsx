"use client";

import { useState } from "react";
import { getProductionPromotionPlan, runProductionPromotionStep } from "@/app/admin/(protected)/store-settings/promote-staging/actions";

type Plan = Awaited<ReturnType<typeof getProductionPromotionPlan>>;

export function ProductionPromotionRunner() {
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [steps, setSteps] = useState<Array<{ id: string; label: string; status: "pending" | "running" | "done" | "failed" }>>([]);
  const [summary, setSummary] = useState<Pick<Plan, "productCount" | "variantCount" | "productMediaCount"> | null>(null);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");

  async function startPromotion() {
    if (!confirmed || running) return;
    setRunning(true);
    setError("");
    setReport(null);
    setProgress(0);

    try {
      const plan = await getProductionPromotionPlan();
      setSummary({
        productCount: plan.productCount,
        variantCount: plan.variantCount,
        productMediaCount: plan.productMediaCount
      });
      setSteps(plan.steps.map((step) => ({ ...step, status: "pending" as const })));

      for (let index = 0; index < plan.steps.length; index += 1) {
        const current = plan.steps[index];
        setSteps((previous) => previous.map((step, stepIndex) => ({
          ...step,
          status: stepIndex === index ? "running" : step.status
        })));
        try {
          const result = await runProductionPromotionStep(current.id);
          setSteps((previous) => previous.map((step, stepIndex) => ({
            ...step,
            status: stepIndex === index ? "done" : step.status
          })));
          if (current.id === "verify") setReport(result.result);
          setProgress(index + 1);
        } catch (stepError) {
          setSteps((previous) => previous.map((step, stepIndex) => ({
            ...step,
            status: stepIndex === index ? "failed" : step.status
          })));
          throw stepError;
        }
      }
    } catch (promotionError) {
      setError(promotionError instanceof Error ? promotionError.message : "The promotion failed. Review the Production logs.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-amber-300/50 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/25 dark:text-amber-100">
        This action publishes the latest approved Staging catalogue and homepage content into Production.
        It preserves recorded stock quantities and does not enable checkout or create delivery zones.
        Running it requires the Super Admin session with verified authenticator MFA.
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Published products</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{summary?.productCount ?? "—"}</p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Variants</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{summary?.variantCount ?? "—"}</p>
        </div>
        <div className="rounded-xl border p-4">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Product images</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{summary?.productMediaCount ?? "—"}</p>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">Content included</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Published products, category hierarchy, variants and actual on-hand inventory.</li>
          <li>Product photographs, current homepage campaign, videos, section content and navigation.</li>
          <li>Published Journal articles, the non-demo collection and Easypaisa QR image.</li>
        </ul>
        <h2 className="pt-2 font-semibold">Intentionally excluded</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Sample legal pages, sample size charts, draft products and demo collections.</li>
          <li>Staging customer accounts, orders, reservations, inventory history and cost/profit records.</li>
          <li>Staging delivery zones and checkout switches. Production checkout remains disabled.</li>
        </ul>
      </div>

      <label className="flex items-start gap-3 rounded-xl border p-4 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-4 accent-black"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          disabled={running}
        />
        <span>
          I confirm that the published Staging catalogue and content should be copied into Production,
          while sample content and Staging operational data stay excluded.
        </span>
      </label>

      <button
        type="button"
        onClick={startPromotion}
        disabled={!confirmed || running}
        className="rounded-full bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
      >
        {running ? "Promoting Staging content…" : "Promote latest Staging content to Production"}
      </button>

      {steps.length > 0 && (
        <div className="space-y-3 rounded-xl border p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Promotion progress</h2>
            <span className="text-sm tabular-nums text-muted-foreground">{progress}/{steps.length}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div className="h-full rounded-full bg-neutral-900 transition-all dark:bg-neutral-100" style={{ width: String(steps.length ? (progress / steps.length) * 100 : 0) + "%" }} />
          </div>
          <ol className="space-y-2 text-sm">
            {steps.map((step) => (
              <li key={step.id} className="flex items-center gap-3">
                <span className="w-5 text-center">
                  {step.status === "done" ? "✓" : step.status === "running" ? "…" : step.status === "failed" ? "!" : "·"}
                </span>
                <span className={step.status === "failed" ? "text-red-600" : step.status === "done" ? "text-foreground" : "text-muted-foreground"}>
                  {step.label}
                </span>
                <span className="ml-auto text-xs uppercase text-muted-foreground">{step.status}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200">
          <p className="font-semibold">Promotion stopped</p>
          <p className="mt-1">{error}</p>
          <p className="mt-2 text-xs">Completed steps are safe to retry. Existing Production stock quantities are not overwritten by a retry.</p>
        </div>
      )}

      {report && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950 dark:bg-emerald-950/25 dark:text-emerald-100">
          <p className="font-semibold">Production promotion verified</p>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs">{JSON.stringify(report, null, 2)}</pre>
        </div>
      )}
    </section>
  );
}
