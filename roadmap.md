# Roadmap

- [x] Shared catalog, storefront, Markdown/JSON/YAML documents, clickable Agent View
- [x] Separate merchant policy, shopper passcode consent and task-scoped browser admission
- [x] Four MCP tools using the official SDK, with capability-gated task access
- [x] Server-owned cart, deterministic budget/variant/stock checks and Lovable gateway judge
- [x] Review bound to cart/task/policy versions; atomic one-order receipt and execution evidence
- [x] Merchant dashboard, two-second polling, complete paginated evidence export
- [x] Supporting telemetry bound to browser admission, deduplicated and scrubbed
- [x] Provision initial managed schema/RPCs + DEMO_SHOPPER_KEY in Lovable
- [ ] Apply final atomic expiry checks and policy-history trigger in Lovable
- [ ] Verify deployed gateway model availability and real judge call
- [ ] Publish/rehearse MCP + ChatGPT cloud-browser flow in presenter's account
- [ ] Record success, budget correction and merchant denial clips

Later: verified provider adapters, shopper/merchant accounts, MCP OAuth, tenant isolation, inventory reservation, real payments. Demo identity is not authenticated provider attribution; evidence is ordinary database records, not tamper-proof.
