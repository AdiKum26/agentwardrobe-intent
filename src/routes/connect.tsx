import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/connect")({
  head: () => ({
    meta: [
      { title: "Connect a shopping agent — AgentCart" },
      {
        name: "description",
        content:
          "A merchant-controlled shopping agent demo with shopper permission and recorded evidence.",
      },
    ],
  }),
  component: Connect,
});

function Connect() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-16">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          AgentCart · demonstration
        </p>
        <h1 className="mt-3 text-4xl font-bold">A shopping task, with clear permission.</h1>
        <p className="mt-4 text-muted-foreground">
          The shopper confirms one task. The merchant admits the integration. The agent shops, the
          cart is reviewed, and the server records one demo receipt.
        </p>
      </div>
      <section className="rounded-lg border bg-card p-5">
        <h2 className="text-lg font-semibold">Connect through MCP</h2>
        <p className="mt-2 text-sm">
          Use this site's <code>/mcp</code> endpoint in a compatible MCP client. The deployment must
          be published and reachable by the client. Tool access uses an opaque task capability;
          creating a task grants no shopping permission.
        </p>
        <ol className="mt-4 list-inside list-decimal space-y-3 text-sm">
          <li>
            <code>prepare_shopping_task</code> submits the agent-reported instruction and proposed
            constraints.
          </li>
          <li>
            <code>confirm_shopping_task</code> shows one confirmation of the exact scope inside a
            compatible ChatGPT client. Other clients use the protected confirmation link.
          </li>
          <li>
            <code>get_shopping_task</code> checks approval and progress.
          </li>
          <li>
            <code>create_browser_launch</code> issues a 60-second, single-use launch for the
            approved task.
          </li>
          <li>
            <code>read_agent_page</code> reads authorized Markdown, JSON, or YAML pages. Use the
            admitted browser for cart changes and checkout.
          </li>
        </ol>
      </section>
      <section className="rounded-lg border bg-secondary p-5 text-sm">
        <h2 className="font-semibold">Recording scenario</h2>
        <p className="mt-2">
          Buy one pair of white size-9 sneakers for at most $120 including tax and shipping.
          Essential Sneakers fit this scope. The shopper permission and browser admission last at
          most 30 minutes.
        </p>
        <p className="mt-3">
          Provider attribution is labeled <strong>ChatGPT — demo identity</strong>. This demo does
          not verify the agent provider. ChatGPT manages its own action confirmations separately.
        </p>
        <p className="mt-3">
          No real payments, inventory reservation, shipping, or fulfillment. Do not enter real card
          details.
        </p>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/agent-sessions" data-testid="connect-dashboard">
            Merchant dashboard
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <a href="/llms.txt" data-testid="connect-agent-guide">
            Read agent guide
          </a>
        </Button>
      </div>
    </div>
  );
}
