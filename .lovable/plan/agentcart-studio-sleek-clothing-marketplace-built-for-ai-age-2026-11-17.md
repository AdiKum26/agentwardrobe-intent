# AgentCart Studio — sleek clothing marketplace, built for AI-agent tracking

## Goal
A fake (no real payments) Amazon-style clothing store that both humans and AI agents can shop. Built so you can later plug in intent capture (MCP / Google AP2), an LLM-as-a-judge, and user confirmation messages before checkout.

## Pages
- `/` Home: search bar, category tiles (Men, Women, Kids, Shoes, Accessories), deals strip, best sellers grid.
- `/search?q=&category=&size=&color=&sort=&min=&max=` Results with left filter sidebar, sort, ratings, prices.
- `/product/$id` Product page: image, price, rating, size/color pickers, stock, quantity, Add to cart / Buy now.
- `/cart` Cart: edit quantity, remove, subtotal.
- `/checkout` Shipping + fake payment form, order review, Place order.
- `/order/$id` Confirmation.
- `/agent-sessions` Simple dashboard listing recorded sessions and each session's event timeline.

## Catalog
~40 generated clothing products stored in app code (names, brand, price, sizes, colors, stock, rating, images generated once).

## Agent-friendly design
- Every interactive element gets stable `data-testid` + clear accessible labels, so browser agents navigate reliably.
- All filters/search live in the URL (shareable, deterministic).
- Session ID: created on first visit (or passed as `?session=` by the agent harness), shown discreetly in footer.

## Tracking (page visits, clicks, searches, cart changes)
- A single tracker module emits typed events: `page_view`, `click`, `search`, `filter_change`, `cart_add`, `cart_remove`, `cart_update`, `checkout_start`, `order_placed`.
- Events saved to Lovable Cloud (sessions + events tables) so they persist and are viewable in the dashboard.
- Each session has empty `user_intent` and `judge_verdict` fields reserved for your later work.

## Agent-friendly formats (when agent traffic is detected)
- Detection: known AI user agents (GPTBot, ClaudeBot, PerplexityBot, ChatGPT-User, etc.), `Accept: text/markdown` or `application/json` headers, or `?format=` / `?agent=1` flags.
- Every page also available as Markdown, JSON, or YAML: add `.md` / `.json` / `.yaml` to the URL (e.g. `/product/123.md`, `/search.json?q=jeans`).
- Detected agents are offered (or redirected to) the Markdown version automatically; humans always get the normal site.
- Text versions list products, prices, sizes, stock, and the exact links/actions to take next (add to cart, view cart, checkout).
- `/llms.txt` at the root describes the store and how to navigate it.
- Requests to these versions are logged as tracked events too.

## Checkout hook (stub for your future judge)
- Before "Place order" completes, the app calls one `preCheckoutReview(session, cart)` hook. For now it returns "approved" and logs it. You replace it later with the LLM judge + email/message confirmation.

## Design direction
Marketplace-dense but refined: off-white background, deep ink navy header, amber accent for buy buttons, crisp grid cards, Manrope + Sora typography. Light mode first.

## Technical details
- TanStack Start routes per page above; cart in React context + localStorage.
- Lovable Cloud tables: `agent_sessions(id, created_at, user_agent, user_intent jsonb, judge_verdict jsonb)`, `agent_events(id, session_id, type, path, payload jsonb, created_at)`; anon insert allowed, reads for dashboard.
- Server function `logEvent` batches inserts; `preCheckoutReview` server function stub.
- Server routes serve `.md/.json/.yaml` variants from the same catalog data; a request middleware handles agent detection.
- Later: MCP server exposing `search_products`, `add_to_cart`, `get_cart` tools, plus intent ingestion endpoint for AP2 mandates — out of scope now.
