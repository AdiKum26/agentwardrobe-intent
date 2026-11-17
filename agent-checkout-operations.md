# AgentCart demo operations

The storefront now requires an approved task and browser admission. Start at `/connect`; the merchant dashboard remains at `/agent-sessions`. No payment or fulfillment occurs.

## Managed deployment prerequisites

Lovable must provision `agent_policies`, `shopping_tasks`, `task_evidence`, `agent_rate_limits`, `agent_policy_history`, and the service-role-only `agent_commit_task` and `agent_rate_limit` RPCs described in the schema contract sent in this session. These tables must have RLS and no browser access. `agent_commit_task` must lock policy before task, check expected revision and current unexpired approval, and commit state and evidence in one transaction. Order execution must recheck the persisted review bindings and expiry using `clock_timestamp()` after locks. A policy trigger retains each version atomically. Single-order state and all review attempts live in task JSON; the revision compare-and-set gives concurrent order requests one receipt. Do not expose RPC execution to anon/authenticated roles.

Configure server-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DASHBOARD_KEY`, `DEMO_SHOPPER_KEY`, and `LOVABLE_API_KEY` through Lovable. Shopper and merchant passcodes must differ. Gateway endpoint is `https://ai.gateway.lovable.dev/v1/chat/completions`; judge defaults to `google/gemini-3.8-flash` (override with server-only `AGENTCART_JUDGE_MODEL` if gateway verification requires it). Requested and returned model identifiers are retained with the review. An unavailable key/model or a 15-second timeout pauses checkout.

The MCP SDK fallback serves `/mcp` directly in TanStack request middleware. Its four tools call the same services as the UI. Native Lovable agent integration can replace this adapter once its deployment has been verified; it must preserve the tool contract and shared admission checks. There is no protocol OAuth in this demo. Capability-based task access does not approve shopper consent or disclose merchant evidence.

## Rehearsal

1. Publish the connected GitHub branch through Lovable. Check `/connect`, `/mcp` initialization and four-tool listing. Unadmitted `/`, `/search.md`, `/cart.json`, and `/checkout` must deny access.
2. Open `/agent-sessions`, sign in with merchant passcode, and allow ChatGPT — demo identity.
3. In a compatible MCP client, call `prepare_shopping_task` with instruction `Buy one pair of white size-9 sneakers for at most $120 including tax and shipping.` and constraints `{ "category":"shoes", "type":"Sneakers", "size":"9", "color":"White", "quantity":1, "maxTotal":120, "substitutions":false, "minutes":30 }`.
4. The human shopper opens the returned confirmation link, signs in with the separate shopper passcode, inspects and confirms the instruction and scope. Never give the agent the shopper passcode. The shopper can edit the confirmed instruction while preserving the original agent-reported text. Edits to approved scope create a pending version and revoke browser/launch authority until confirmed again.
5. The MCP client calls `get_shopping_task`, then `create_browser_launch` with task ID and private capability. Open the returned URL in the cloud browser within 60 seconds. One successful redemption creates a Secure/HttpOnly/SameSite=Lax cookie and clears the fragment. Reissue an expired launch if needed.
6. Use Store / Agent View, inspect document tabs, add Essential Sneakers (White, 9, qty 1), and checkout. Total should be $104.75. Rules and the real semantic judge must approve before one server receipt appears.
7. Inspect the dashboard's six stages, timestamps, provenance, rules, model explanation and receipt. Download complete JSON. Export includes all review attempts and paginated evidence, excludes credentials and payment fields, and labels browser telemetry as untrusted supporting evidence.
8. Correction clip: Classic Sneakers total $126.35 and fail the $120 budget. Replace with Essential Sneakers without enlarging consent. Denial clip: block the integration; next protected page/document/tool/cart/review/order request must fail. Reallowing increments policy version, invalidating older reviews.

A cloud browser and Chrome do not share cookies. The site cannot control ChatGPT's preview presentation or its own tool confirmations. A real account-specific MCP/cloud-browser rehearsal remains necessary; do not label local SDK tests as that rehearsal.

## Validation

`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`. Existing repository-wide formatting findings may be reported separately from errors in touched files. Use file-scoped Prettier. `bun.lock` is the only dependency lockfile.
