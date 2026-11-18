import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { shopperLogin, confirmationTask, confirmTask } from "@/lib/tasks.functions";
import { constraintsSchema, type Constraints, type PublicTask } from "@/lib/task-types";
import { CATEGORIES, CATEGORY_LABEL, money } from "@/lib/catalog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/confirm")({
  validateSearch: (search: Record<string, unknown>) => ({
    task: typeof search["task"] === "string" ? search["task"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Confirm shopping permission — AgentCart" },
      { name: "description", content: "Review and confirm the scope of one demo shopping task." },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Confirm,
});

function Confirm() {
  const { task: id } = Route.useSearch();
  const [task, setTask] = useState<PublicTask | null>(null);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  useEffect(() => {
    if (!validId) {
      setChecking(false);
      return;
    }
    setChecking(true);
    setTask(null);
    let active = true;
    void confirmationTask({ data: { id } })
      .then((value) => {
        if (active) setTask(value);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : "Shopper sign-in is required.");
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [id, validId]);
  const login = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await shopperLogin({ data: { key } });
      setKey("");
      setTask(await confirmationTask({ data: { id } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open shopper confirmation");
    } finally {
      setBusy(false);
    }
  };
  if (!validId)
    return (
      <div className="mx-auto max-w-lg space-y-4 px-4 py-20">
        <h1 className="text-2xl font-bold">Shopping task link required</h1>
        <p>
          Open the shopper confirmation link returned when the agent prepares your shopping task.
        </p>
        <Link to="/connect" data-testid="confirmation-help" className="underline">
          Connection guide
        </Link>
      </div>
    );
  if (checking)
    return (
      <p role="status" className="p-20 text-center">
        Checking shopper access…
      </p>
    );
  if (!task)
    return (
      <form onSubmit={(e) => void login(e)} className="mx-auto max-w-sm space-y-4 px-4 py-20">
        <h1 className="text-2xl font-bold">Shopper confirmation</h1>
        <p className="text-sm text-muted-foreground">
          Use your separate shopper passcode to review this task. A link or agent capability cannot
          approve purchases.
        </p>
        <label className="block text-sm">
          Shopper passcode
          <input
            required
            type="password"
            autoComplete="off"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            data-testid="shopper-key"
            className="mt-1 w-full rounded border bg-background px-3 py-2"
          />
        </label>
        {error && (
          <p role="alert" data-testid="shopper-login-error" className="text-sm text-deal">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} data-testid="shopper-login" className="w-full">
          {busy ? "Opening task…" : "Review shopping task"}
        </Button>
      </form>
    );
  return (
    <PermissionForm
      key={`${task.id}:${task.taskVersion}:${task.status}`}
      task={task}
      onUpdate={setTask}
    />
  );
}

function PermissionForm({
  task,
  onUpdate,
}: {
  task: PublicTask;
  onUpdate: (value: PublicTask) => void;
}) {
  const [scope, setScope] = useState<Constraints>(task.constraints);
  const [instruction, setInstruction] = useState(task.confirmedInstruction ?? task.instruction);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(Date.now);
  const approved = task.status === "approved";
  const expired = approved && Date.parse(task.expiresAt) <= now;
  useEffect(() => {
    if (!approved) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, Date.parse(task.expiresAt) - Date.now()) + 1,
    );
    return () => clearTimeout(timer);
  }, [approved, task.expiresAt]);
  const completed = task.status === "completed";
  const field = "mt-1 w-full rounded border bg-background px-3 py-2";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const constraints = constraintsSchema.parse(scope);
      const result = await confirmTask({
        data: {
          id: task.id,
          constraints,
          version: task.taskVersion,
          instruction: instruction.trim(),
        },
      });
      setMessage(
        result.status === "pending"
          ? "Changes saved as a new pending version. Review the updated scope and confirm again."
          : "Permission confirmed. Return to your agent and ask it to issue a browser launch.",
      );
      onUpdate(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm permission");
    } finally {
      setBusy(false);
    }
  };
  const update = <K extends keyof Constraints>(name: K, value: Constraints[K]) =>
    setScope((current) => ({ ...current, [name]: value }));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-10">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          ChatGPT — demo identity
        </p>
        <h1 className="mt-2 text-3xl font-bold">Confirm one shopping task</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This grants permission for one demo order. No real payment or fulfillment. Merchant
          admission and ChatGPT's own action confirmations are separate.
        </p>
      </div>
      <section className="rounded-lg border bg-card p-5">
        <h2 className="font-semibold">Original agent-reported instruction</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm">{task.instruction}</p>
        <p className="mt-3 text-xs text-muted-foreground">
          The agent supplied this text explicitly. This site cannot read your full conversation.
        </p>
      </section>
      {task.confirmedInstruction && (
        <section className="rounded-lg border bg-card p-5">
          <h2 className="font-semibold">
            {approved || completed
              ? "Shopper-confirmed instruction"
              : "Shopper-edited instruction — pending confirmation"}
          </h2>
          <p className="mt-3 whitespace-pre-wrap text-sm">{task.confirmedInstruction}</p>
        </section>
      )}
      <div
        role="status"
        data-testid="permission-status"
        className={`rounded-lg border p-4 text-sm ${(approved && !expired) || completed ? "border-success bg-success/10" : "bg-secondary"}`}
      >
        <strong className="capitalize">{expired ? "expired" : task.status}</strong> · permission
        version {task.taskVersion}
        <p className="mt-1">
          {approved
            ? `Confirmed scope: ${task.constraints.quantity} × ${task.constraints.type}, size ${task.constraints.size}, ${task.constraints.color}; at most ${money(task.constraints.maxTotal)} total.`
            : completed
              ? "Your one-order permission has been consumed."
              : "Review these constraints before approving."}
        </p>
        <p className="mt-1">Expires {new Date(task.expiresAt).toLocaleString()}</p>
        {expired && (
          <p className="mt-2">
            This approval has expired. Prepare the displayed scope as a new pending version, then
            confirm it again before asking the agent to shop.
          </p>
        )}
        {approved && !expired && (
          <p className="mt-2">
            Return to your agent and ask it to create a browser launch. Editing below creates a new
            pending version and suspends this permission until you confirm again.
          </p>
        )}
      </div>
      {completed ? (
        <section className="rounded-lg border bg-card p-5">
          <h2 className="font-semibold">Demo receipt</h2>
          <p className="mt-2">
            {task.order?.id} · {money(task.order?.totals.total ?? 0)}
          </p>
        </section>
      ) : (
        <form
          onSubmit={(e) => void submit(e)}
          className="space-y-4 rounded-lg border bg-card p-5"
          data-testid="permission-form"
        >
          <label className="block text-sm font-semibold">
            Instruction to confirm
            <textarea
              required
              maxLength={4000}
              rows={4}
              data-testid="confirmed-instruction"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              className={`${field} font-normal`}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Edit the instruction to match what you authorize. The original agent-reported text
            remains above. Changes to an approved task require a new confirmation.
          </p>
          <h2 className="font-semibold">Shopping constraints</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Category
              <select
                data-testid="permission-category"
                className={field}
                value={scope.category}
                onChange={(e) => update("category", e.target.value as Constraints["category"])}
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABEL[category]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Product type
              <input
                required
                maxLength={100}
                data-testid="permission-type"
                className={field}
                value={scope.type}
                onChange={(e) => update("type", e.target.value)}
              />
            </label>
            <label className="text-sm">
              Size
              <input
                required
                maxLength={30}
                data-testid="permission-size"
                className={field}
                value={scope.size}
                onChange={(e) => update("size", e.target.value)}
              />
            </label>
            <label className="text-sm">
              Color
              <input
                required
                maxLength={50}
                data-testid="permission-color"
                className={field}
                value={scope.color}
                onChange={(e) => update("color", e.target.value)}
              />
            </label>
            <label className="text-sm">
              Quantity
              <input
                required
                type="number"
                min={1}
                max={10}
                step={1}
                data-testid="permission-quantity"
                className={field}
                value={scope.quantity}
                onChange={(e) => update("quantity", Number(e.target.value))}
              />
            </label>
            <label className="text-sm">
              Maximum total, including tax and shipping ($)
              <input
                required
                type="number"
                min={0.01}
                max={10000}
                step={0.01}
                data-testid="permission-budget"
                className={field}
                value={scope.maxTotal}
                onChange={(e) => update("maxTotal", Number(e.target.value))}
              />
            </label>
            <label className="text-sm">
              Permission duration (minutes, maximum 30)
              <input
                required
                type="number"
                min={1}
                max={30}
                step={1}
                data-testid="permission-minutes"
                className={field}
                value={scope.minutes}
                onChange={(e) => update("minutes", Number(e.target.value))}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                data-testid="permission-substitutions"
                checked={scope.substitutions}
                onChange={(e) => update("substitutions", e.target.checked)}
              />{" "}
              Allow substitutions within confirmed scope
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            Review your instruction and scope above. Approval authorizes only this task and one demo
            order within these constraints.
          </p>
          {error && (
            <p role="alert" data-testid="permission-error" className="text-sm text-deal">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          <Button type="submit" disabled={busy} data-testid="confirm-permission">
            {busy
              ? "Saving…"
              : expired
                ? "Prepare renewed permission"
                : approved
                  ? "Save edited scope for confirmation"
                  : "Confirm this shopping permission"}
          </Button>
        </form>
      )}
    </div>
  );
}
