Managed backend only; no app/UI/routes/service edits. Codex has implemented and tested the application locally.

Add a NEW migration hardening `agent_commit_task`:

- Use `clock_timestamp()` for expiry checks AFTER acquiring locks; `now()` is transaction-start time.
- For `p_state.status='completed'`, require `p_policy_version` non-null. The CURRENT task's last review must have `decision='approved'`, `expiresAt > clock_timestamp()`, `taskVersion` equal to the CURRENT task version, and `policyVersion=p_policy_version`. The proposed `order.reviewId` must equal that review's ID. A CURRENT order must be absent.
- Preserve expected-revision CAS, policy-before-task locking, atomic state/evidence writes, and service-role-only RPC execution.

Add `public.agent_policy_history`:

- `policy_id text NOT NULL`, `version int NOT NULL`, `allowed boolean NOT NULL`, `changed_at timestamptz NOT NULL`, `provenance text NOT NULL DEFAULT 'merchant:passcode'`, primary key `(policy_id, version)`.
- Enable RLS; no anon/authenticated rights or policies; service role only.
- Seed the existing policy as a baseline without resetting it.
- An AFTER INSERT/UPDATE trigger on `agent_policies` must insert NEW id/version/allowed/updated_at facts atomically.

Sync schema/generated types to GitHub. Test real RPC rollback/concurrency/expiry with disposable test tasks, and a real gateway text call with `LOVABLE_API_KEY`. Report a working current fast-text model identifier without revealing secrets. Codex currently defaults to `google/gemini-3.8-flash`; `AGENTCART_JUDGE_MODEL` can override it server-side if verification identifies another model.

Do not publish until Codex pulls and checks these managed changes and pushes the application implementation.
