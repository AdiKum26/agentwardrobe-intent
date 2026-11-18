import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { redeemLaunch } from "@/lib/tasks.functions";

export const Route = createFileRoute("/launch")({
  head: () => ({
    meta: [
      { title: "Open approved shopping task — AgentCart" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Launch,
});

function Launch() {
  const started = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fragment = window.location.hash.slice(1);
    // Keep TanStack's entry key/index when removing the one-use credential.
    history.replaceState(history.state, "", window.location.pathname);
    const [id, code, extra] = fragment.split(":");
    if (!id || !code || extra || fragment.length > 300) {
      setError("This launch link is incomplete. Ask the agent for a new browser launch.");
      return;
    }
    void redeemLaunch({ data: { id, code } })
      .then(() => window.location.replace("/"))
      .catch((e: unknown) =>
        setError(
          e instanceof Error ? e.message : "Launch failed. Ask the agent for a new browser launch.",
        ),
      );
  }, []);
  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-20">
      <h1 className="text-2xl font-bold">Opening your approved task</h1>
      {error ? (
        <>
          <p role="alert" data-testid="launch-error" className="text-sm text-deal">
            {error}
          </p>
          <p className="text-sm">
            Launch links expire after 60 seconds and work once. The agent can issue another while
            your task remains approved.
          </p>
          <Link to="/connect" data-testid="launch-help" className="underline">
            Connection guide
          </Link>
        </>
      ) : (
        <p role="status" data-testid="launch-progress" className="text-sm text-muted-foreground">
          Redeeming the single-use launch and checking merchant admission…
        </p>
      )}
    </div>
  );
}
