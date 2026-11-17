<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Store architecture
- Managed task completion validates the locked current state's `taskVersion`, final `reviews` entry, and absent/null `order` before atomic CAS state/evidence writes; policy locks precede task locks to serialize merchant revocation safely.
- Policy history records insert/update facts in the same transaction as each policy write; its table and task RPC remain service-role-only to keep merchant controls private.
- Catalog is static app code in `src/lib/catalog.ts`; HTML pages and agent documents both read from it so they never drift.
- Agent-friendly Markdown/JSON/YAML is served by a request middleware in `src/start.ts` (`src/lib/agent-format.ts`); only text-only agent user agents are auto-switched, browser-driving agents keep HTML so they can click.
- All tracking goes through `track()` in `src/lib/tracker.ts`; `agent_sessions` and `agent_events` are server-only (written/read via `src/lib/sessions.functions.ts` with the service role, dashboard gated by the DASHBOARD_KEY secret) so session data is never exposed to visitors; keep `data-testid` on every interactive element for stable agent targeting.
- Pre-checkout verdicts come from `preCheckoutReview` in `src/lib/checkout.functions.ts`; replace its body for the LLM judge, keep its return shape.
