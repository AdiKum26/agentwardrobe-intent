import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { resolveAgentRequest } from "./lib/agent-format";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// All store representations share cookie admission; URL/session/UA labels never grant access.
const admissionMiddleware = createMiddleware().server(async ({ next, request }) => {
  const url = new URL(request.url);
  if (url.pathname === "/mcp") return (await import("./lib/mcp.server")).handleMcp(request);
  const hit = resolveAgentRequest(request);
  const storePath =
    /^\/(?:$|index\.(?:md|json|ya?ml)$|search(?:\.(?:md|json|ya?ml))?$|product\/[^/]+$|cart(?:\.(?:md|json|ya?ml))?$|checkout(?:\.(?:md|json|ya?ml))?$|agent-view$|order\/[^/]+$)/.test(
      url.pathname,
    );
  if (!storePath && !hit) return next();
  try {
    const s = await import("./lib/tasks.server");
    const { row, policy } = await s.browserAdmission(
      s.requestBrowserCookie(request),
      url.pathname.startsWith("/order/"),
    );
    if (hit) {
      const { taskDocument } = await import("./lib/task-document.server");
      const body = await taskDocument(
        row,
        hit.path,
        hit.format,
        Object.fromEntries(url.searchParams),
      );
      await s.commit(
        row,
        row.state,
        [
          s.event(
            "agent_doc_view",
            { path: hit.path, format: hit.format },
            "server:admitted-document",
          ),
        ],
        policy.version,
      );
      return new Response(body, {
        headers: {
          "content-type":
            hit.format === "md"
              ? "text/markdown; charset=utf-8"
              : hit.format === "json"
                ? "application/json; charset=utf-8"
                : "application/yaml; charset=utf-8",
          "cache-control": "no-store",
          vary: "cookie, accept, user-agent",
          "referrer-policy": "no-referrer",
        },
      });
    }
  } catch {
    return request.headers.get("accept")?.includes("text/html") && !hit
      ? new Response(null, {
          status: 302,
          headers: { location: "/connect", "cache-control": "no-store" },
        })
      : Response.json(
          {
            error:
              "Approved shopper permission and merchant admission required. Start at /connect.",
          },
          { status: 403, headers: { "cache-control": "no-store" } },
        );
  }
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "no-store");
  setResponseHeader("Vary", "Cookie");
  const result = await next();
  return result;
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// Enabling Lovable Cloud adds functionMiddleware: [attachSupabaseAuth], the bearer token that
// requireSupabaseAuth server functions need. Add it by hand only if Lovable Cloud or a
// user-managed Supabase project is connected, no middleware here sets Authorization, and the
// project did not intentionally replace it.
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, admissionMiddleware, csrfMiddleware],
}));
