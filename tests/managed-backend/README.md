# Managed backend verification

No application, UI, route, or service code is changed by these tests.

Run `python3 tests/managed-backend/task_rpc_test.py -v` with injected `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Four real HTTP RPC tests passed: completion requires a policy version, concurrent revision CAS permits exactly one winner, evidence failure rolls back the state and previous evidence, and successful state/evidence writes are atomic with duplicate evidence IDs ignored. Each test removes its disposable task and evidence.

Run `task_rpc_transaction.sql` through the managed database write tool. This was executed successfully under `service_role`: ten rejection cases, transaction-start versus wall-clock review expiry, successful completion with a JSON-null current order, insert/update history capture, and policy rollback on duplicate history versions. The entire script rolls back.

Three attempts to force expiry during an actual lock wait using parallel managed query-tool calls, including an independent HTTP RPC paired with a managed write call, did not establish overlapping database sessions. The expiry assertion passed in the second attempt, but the minimum lock-wait assertion failed; in the third attempt the HTTP RPC completed before the managed lock holder started. **Expiry after a real lock wait remains unverified**, not passed. Repeat using independent privileged PostgreSQL sessions: hold a task lock while its approved review expires, start completion in another session before expiry, release the first lock, and assert `review_expired` with unchanged revision/evidence. Also exercise merchant revocation versus completion through independent sessions.

Lock-wait testing briefly enabled the demo policy in committed test transactions. It was restored to `allowed=false`; its current version is **5**, and history truthfully retains baseline version 1 (denied), versions 2 and 4 (test-enabled), and versions 3 and 5 (denied). No disposable tasks or evidence remain.

Database privilege checks confirmed history RLS enabled with zero policies and only service-role table grants, plus RPC execution denied to anon/authenticated and allowed to service_role. Follow-up anonymous HTTP requests to both policy history and the RPC returned 401. The exact history columns, nullability, default, live RPC definition, and policy history were re-read from the managed database; all four HTTP RPC tests passed again.

Authenticated gateway discovery returned workspace models, including `google/gemini-3.8-flash`. A real text call using injected `LOVABLE_API_KEY` returned `GATEWAY_OK`. No model override or application change is needed.

Nothing was published. Codex must pull the managed migration and generated types, check them against its application implementation, and push that implementation before publishing.