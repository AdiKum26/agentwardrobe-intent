# Roadmap

- [x] Shared catalog, storefront, Markdown/JSON/YAML documents, clickable Agent View
- [x] Separate merchant policy, shopper passcode consent and task-scoped browser admission
- [x] Five MCP tools using the official SDK, with capability-gated task access and native host-mediated confirmation
- [x] Server-owned cart, deterministic budget/variant/stock checks and Lovable gateway judge
- [x] Review bound to cart/task/policy versions; atomic one-order receipt and execution evidence
- [x] Merchant dashboard, two-second polling, complete paginated evidence export
- [x] Supporting telemetry bound to browser admission, deduplicated and scrubbed
- [x] Provision initial managed schema/RPCs + DEMO_SHOPPER_KEY in Lovable
- [x] Apply final atomic expiry checks and policy-history trigger in Lovable
- [x] Verify gateway model discovery and a real gateway text call in Lovable
- [x] Verify real database rollback, concurrent CAS, transaction-clock expiry, and private access
- [ ] Deterministic expiry-during-lock-wait check — managed query calls did not overlap; requires independent privileged PostgreSQL sessions
- [x] Verify the application judge and server receipt in a deployed Chrome rehearsal — Classic Sneakers rejected at $126.35; Essential Sneakers approved and recorded at $104.75 (task version 2, policy version 6)
- [x] Publish/rehearse MCP + ChatGPT cloud-browser flow in presenter's account
- [x] Verify native in-chat confirmation in presenter's ChatGPT account — one $104.75 receipt, gateway review and matching evidence; normalized US shoe sizing after rehearsal
- [ ] Record the simplified three-scene demo: ChatGPT conversation/confirmation, live browser purchase, merchant dashboard

Later: verified provider adapters, shopper/merchant accounts, MCP OAuth, tenant isolation, inventory reservation, real payments. Demo identity is not authenticated provider attribution; evidence is ordinary database records, not tamper-proof.

Native confirmation uses MCP 2026-07-28 multi-round-trip forms, signed five-minute request state bound to task capability and revision, and atomic consent/evidence writes. This is host-mediated demo consent, not an authenticated shopper identity or cryptographic proof of a human click. Legacy clients retain the passcode confirmation page. Merchant policy, budget rules, judge and one-order enforcement remain server-side.
