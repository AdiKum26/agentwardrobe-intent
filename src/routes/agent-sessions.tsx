import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  merchantDashboard,
  setAgentPolicy,
  taskEvidence,
  exportEvidence,
} from "@/lib/tasks.functions";
import { money } from "@/lib/catalog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/agent-sessions")({
  head: () => ({
    meta: [
      { title: "Merchant evidence — AgentCart" },
      {
        name: "description",
        content:
          "Merchant policy, confirmed shopping permissions, and recorded demo checkout evidence.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Sessions,
});

function Sessions() {
  const [selected, setSelected] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    setKey(sessionStorage.getItem("agentcart_dash_key") || "");
  }, []);
  const dashboard = useQuery({
    queryKey: ["merchant_dashboard", key],
    enabled: !!key,
    retry: false,
    refetchInterval: 2000,
    queryFn: () => merchantDashboard({ data: { key } }),
  });
  const active = selected ?? dashboard.data?.tasks[0]?.id ?? null;
  const task = dashboard.data?.tasks.find((t) => t.id === active);
  const events = useQuery({
    queryKey: ["task_evidence", active, key, offset],
    enabled: !!active && !!key && dashboard.isSuccess,
    retry: false,
    refetchInterval: 2000,
    queryFn: () => taskEvidence({ data: { key, taskId: active!, offset } }),
  });
  const policy = dashboard.data?.policy;
  const togglePolicy = async () => {
    if (!policy) return;
    setBusy(true);
    setError("");
    try {
      await setAgentPolicy({ data: { key, allowed: !policy.allowed, version: policy.version } });
      await dashboard.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update policy");
    } finally {
      setBusy(false);
    }
  };
  const download = async () => {
    if (!active) return;
    setBusy(true);
    setError("");
    try {
      const bundle = await exportEvidence({ data: { key, taskId: active } });
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `agentcart-evidence-${active}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not export evidence");
    } finally {
      setBusy(false);
    }
  };

  if (!key || dashboard.isError)
    return (
      <form
        className="mx-auto max-w-sm space-y-3 px-4 py-20"
        onSubmit={(e) => {
          e.preventDefault();
          sessionStorage.setItem("agentcart_dash_key", draft);
          if (draft === key) void dashboard.refetch();
          else setKey(draft);
        }}
      >
        <h1 className="text-2xl font-bold">Merchant dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Manage the demo integration and inspect recorded shopping tasks.
        </p>
        <label className="block text-sm">
          Dashboard passcode
          <input
            required
            type="password"
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            data-testid="dashboard-key"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          />
        </label>
        {dashboard.isError && (
          <p role="alert" className="text-sm text-deal">
            {dashboard.error.message}
          </p>
        )}
        <Button type="submit" data-testid="dashboard-login" className="w-full">
          Open dashboard
        </Button>
      </form>
    );

  const stages = task
    ? [
        !!task.admittedAt,
        !!task.confirmedAt,
        task.cart.length > 0 || task.reviews.length > 0,
        task.reviews.length > 0,
        !!task.order,
        !!events.data?.length,
      ]
    : [];
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Merchant dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Live backend state · refreshes every two seconds
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            data-testid="dashboard-refresh"
            onClick={() => {
              void dashboard.refetch();
              void events.refetch();
            }}
          >
            Refresh
          </Button>
          <Button
            variant="outline"
            data-testid="dashboard-logout"
            onClick={() => {
              sessionStorage.removeItem("agentcart_dash_key");
              setKey("");
              setDraft("");
            }}
          >
            Lock dashboard
          </Button>
        </div>
      </div>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <div>
          <h2 className="font-semibold">ChatGPT — demo identity</h2>
          <p className="text-sm text-muted-foreground">
            Merchant integration policy: <strong>{policy?.allowed ? "Allowed" : "Denied"}</strong> ·
            version {policy?.version ?? "…"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Provider attribution is simulated. Revocation applies at the next protected operation.
          </p>
        </div>
        <Button
          disabled={!policy || busy}
          variant={policy?.allowed ? "outline" : "default"}
          data-testid="agent-policy-toggle"
          onClick={() => void togglePolicy()}
        >
          {policy?.allowed ? "Block integration" : "Allow integration"}
        </Button>
      </section>
      {error && (
        <p role="alert" className="text-sm text-deal">
          {error}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <section className="rounded-lg border bg-card">
          <h2 className="border-b p-3 font-semibold">Shopping runs</h2>
          <ul className="max-h-[70vh] overflow-auto text-sm">
            {dashboard.isLoading && <li className="p-4">Loading…</li>}
            {dashboard.data?.tasks.length === 0 && (
              <li className="p-4 text-muted-foreground">
                No tasks yet. Prepare a shopping task through MCP.
              </li>
            )}
            {dashboard.data?.tasks.map((t) => (
              <li key={t.id}>
                <button
                  data-testid={`run-${t.id}`}
                  onClick={() => {
                    setSelected(t.id);
                    setOffset(0);
                  }}
                  className={`w-full border-b p-3 text-left hover:bg-secondary ${t.id === active ? "bg-secondary" : ""}`}
                >
                  <span className="block font-semibold capitalize">
                    {t.status} · {money(t.totals.total)}
                  </span>
                  <span className="mt-1 block line-clamp-2 text-xs">
                    {t.confirmedInstruction ?? t.instruction}
                  </span>
                  <code className="mt-1 block truncate text-[10px] text-muted-foreground">
                    {t.id}
                  </code>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="min-w-0 space-y-4">
          {task && (
            <>
              <ol
                className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"
                aria-label="Recorded run stages"
              >
                {["Admission", "Intent", "Shopping", "Review", "Order", "Evidence"].map(
                  (label, i) => (
                    <li
                      key={label}
                      data-testid={`stage-${label.toLowerCase()}`}
                      className={`rounded border p-3 text-xs ${stages[i] ? "border-success bg-success/10" : "bg-secondary text-muted-foreground"}`}
                    >
                      <strong className="block">
                        {i + 1}. {label}
                      </strong>
                      <span>{stages[i] ? "Recorded" : "Pending"}</span>
                    </li>
                  ),
                )}
              </ol>
              <div className="grid gap-4 md:grid-cols-2">
                <section className="rounded-lg border bg-card p-4">
                  <h2 className="font-semibold">Shopper permission</h2>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {task.confirmedAt
                      ? `Confirmed ${new Date(task.confirmedAt).toLocaleString()}`
                      : "Agent-reported instruction — awaiting shopper confirmation"}
                  </p>
                  {task.confirmedAt && task.confirmationMethod === "mcp-host-form" && (
                    <p
                      className="mt-2 text-xs text-muted-foreground"
                      data-testid="confirmation-method"
                    >
                      Confirmed in ChatGPT · host-mediated demo consent
                    </p>
                  )}
                  <p className="mt-2 whitespace-pre-wrap text-sm">{task.instruction}</p>
                  {task.confirmedInstruction && (
                    <p className="mt-2 whitespace-pre-wrap text-sm">
                      <strong>Shopper-confirmed instruction:</strong> {task.confirmedInstruction}
                    </p>
                  )}
                  <dl className="mt-3 space-y-1 text-sm">
                    <div>
                      <dt className="inline font-semibold">Scope: </dt>
                      <dd className="inline">
                        {task.constraints.quantity} × {task.constraints.type},{" "}
                        {task.constraints.category}, size {task.constraints.size},{" "}
                        {task.constraints.color}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold">Maximum total: </dt>
                      <dd className="inline">
                        {money(task.constraints.maxTotal)} including tax and shipping
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold">Substitutions: </dt>
                      <dd className="inline">
                        {task.constraints.substitutions ? "Allowed within scope" : "Not allowed"}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold">Expires: </dt>
                      <dd className="inline">{new Date(task.expiresAt).toLocaleString()}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold">Permission: </dt>
                      <dd className="inline">One demo order · version {task.taskVersion}</dd>
                    </div>
                  </dl>
                </section>
                <section className="rounded-lg border bg-card p-4">
                  <h2 className="font-semibold">Server cart</h2>
                  <ul className="mt-2 divide-y text-sm">
                    {task.items.map((item) => (
                      <li key={`${item.productId}-${item.size}-${item.color}`} className="py-2">
                        {item.qty} × {item.name}
                        <span className="block text-xs text-muted-foreground">
                          {item.size} · {item.color} · {money(item.price * item.qty)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {task.items.length === 0 && (
                    <p className="mt-2 text-sm text-muted-foreground">Cart empty.</p>
                  )}
                  <p className="mt-3 border-t pt-3 font-semibold">
                    Total {money(task.totals.total)}
                  </p>
                </section>
              </div>
              <section className="rounded-lg border bg-card p-4">
                <h2 className="font-semibold">Review attempts</h2>
                {task.reviews.length === 0 && (
                  <p className="mt-2 text-sm text-muted-foreground">No checkout review yet.</p>
                )}
                {task.reviews.map((review) => (
                  <article key={review.id} className="mt-3 rounded border p-3 text-sm">
                    <p>
                      <strong className="capitalize">{review.decision.replaceAll("_", " ")}</strong>{" "}
                      · {new Date(review.at).toLocaleString()}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{review.reason}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {review.reviewer} · model {review.model} · prompt {review.promptVersion} ·
                      task v{review.taskVersion} · policy v{review.policyVersion}
                    </p>
                    <ul className="mt-2 list-inside list-disc text-xs">
                      {review.rules.map((rule, i) => (
                        <li key={i}>{rule}</li>
                      ))}
                    </ul>
                    <details className="mt-2" data-testid={`review-details-${review.id}`}>
                      <summary
                        className="cursor-pointer"
                        data-testid={`review-summary-${review.id}`}
                      >
                        Review bindings and cart
                      </summary>
                      <pre className="mt-2 overflow-auto whitespace-pre-wrap text-xs">
                        {JSON.stringify(review, null, 2)}
                      </pre>
                    </details>
                  </article>
                ))}
              </section>
              <section className="rounded-lg border bg-card p-4">
                <h2 className="font-semibold">Demo receipt</h2>
                {task.order ? (
                  <>
                    <p className="mt-2 text-sm" data-testid="dashboard-order-id">
                      {task.order.id} · {money(task.order.totals.total)} ·{" "}
                      {new Date(task.order.placedAt).toLocaleString()}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Server-recorded demo order. No payment or fulfillment.
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">No order recorded.</p>
                )}
              </section>
              <section className="rounded-lg border bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">Retained evidence</h2>
                  <Button
                    variant="outline"
                    disabled={busy}
                    data-testid="export-evidence"
                    onClick={() => void download()}
                  >
                    Export complete JSON
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Database records and supporting browser telemetry. This bundle is not tamper-proof
                  or guaranteed dispute evidence. Export includes all retained events and review
                  attempts.
                </p>
                {events.isError && (
                  <p role="alert" className="mt-3 text-sm text-deal">
                    {events.error.message}
                  </p>
                )}
                <ol className="mt-3 space-y-2">
                  {events.data?.map((event) => (
                    <li key={event.id} className="rounded border p-3 text-xs">
                      <p className="font-semibold">
                        {event.type}{" "}
                        <span className="font-normal text-muted-foreground">
                          · {new Date(event.created_at).toLocaleString()} · {event.provenance}
                        </span>
                      </p>
                      <pre className="mt-1 overflow-auto whitespace-pre-wrap break-words">
                        {JSON.stringify(event.payload, null, 2)}
                      </pre>
                    </li>
                  ))}
                </ol>
                {events.data?.length === 0 && (
                  <p className="mt-3 text-sm text-muted-foreground">No events on this page.</p>
                )}
                <div className="mt-3 flex items-center gap-3 text-xs">
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="evidence-previous"
                    disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - 500))}
                  >
                    Previous
                  </Button>
                  <span>
                    Events {offset + 1}–{offset + (events.data?.length ?? 0)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="evidence-next"
                    disabled={(events.data?.length ?? 0) < 500}
                    onClick={() => setOffset(offset + 500)}
                  >
                    Next
                  </Button>
                </div>
              </section>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
