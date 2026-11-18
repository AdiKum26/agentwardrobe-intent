import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { CartProvider } from "../lib/cart";
import { SiteHeader, SiteFooter } from "../components/store/SiteHeader";
import { Toaster } from "../components/ui/sonner";
import { track } from "../lib/tracker";
import { browserTask } from "../lib/tasks.functions";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            data-testid="not-found-home"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            data-testid="root-error-retry"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            data-testid="root-error-home"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "AgentCart — Clothing marketplace" },
      { name: "description", content: "Shop tees, denim, dresses, outerwear, sneakers and more." },
      { property: "og:title", content: "AgentCart — Clothing marketplace" },
      {
        property: "og:description",
        content: "Shop tees, denim, dresses, outerwear, sneakers and more.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Sora:wght@600;700&display=swap",
      },
      { rel: "alternate", type: "text/markdown", href: "/index.md" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const location = useLocation();

  return (
    <QueryClientProvider client={queryClient}>
      <CartProvider>
        <div className="flex min-h-screen flex-col">
          <SiteHeader />
          <main className="flex-1">
            {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
            <AdmissionGate
              key={`${location.state.__TSR_key ?? ""}:${location.pathname}${location.searchStr}`}
              pathname={location.pathname}
            >
              <Tracking />
              <Outlet />
            </AdmissionGate>
          </main>
          <SiteFooter />
        </div>
        <Toaster />
      </CartProvider>
    </QueryClientProvider>
  );
}

const protectedPage = (pathname: string) =>
  /^\/(?:|search|product\/[^/]+|cart|checkout|agent-view)$/i.test(
    pathname.replace(/\/+$/, "") || "/",
  );

// Initial requests also pass server middleware. Recheck every SPA navigation
// before mounting the route, since its catalog code is already in the browser.
function AdmissionGate({ pathname, children }: { pathname: string; children: ReactNode }) {
  const protectedRoute = protectedPage(pathname);
  const [admission, setAdmission] = useState<"checking" | "allowed" | "denied">("checking");
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (!protectedRoute) return;
    let active = true;
    void browserTask()
      .then(() => {
        if (active) setAdmission("allowed");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setReason(error instanceof Error ? error.message : "Shopping admission is required");
        setAdmission("denied");
      });
    return () => {
      active = false;
    };
  }, [protectedRoute]);
  if (!protectedRoute || admission === "allowed") return children;
  if (admission === "checking")
    return (
      <p role="status" data-testid="admission-checking" className="p-16 text-center">
        Checking shopping admission…
      </p>
    );
  return (
    <section className="mx-auto max-w-lg space-y-4 px-4 py-16">
      <h1 className="text-2xl font-bold">Shopping access required</h1>
      <p role="alert" data-testid="admission-blocked" className="text-sm">
        {reason}
      </p>
      <p className="text-sm text-muted-foreground">
        The shopper must confirm a task and the merchant must allow the integration before a browser
        launch can open the store.
      </p>
      <Link to="/connect" data-testid="admission-connect" className="inline-block underline">
        Open connection guide
      </Link>
    </section>
  );
}

function Tracking() {
  const location = useLocation();
  useEffect(() => {
    if (protectedPage(location.pathname)) track("page_view");
  }, [location.href, location.pathname]);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!protectedPage(window.location.pathname)) return;
      const target = event.target;
      const element =
        target instanceof Element
          ? target.closest("a,button,[role=button],input[type=checkbox],input[type=radio],select")
          : null;
      if (!element) return;
      const testid = element.getAttribute("data-testid");
      // Stable targeting IDs and element tags are enough to describe clicks.
      // Never capture field values, visible text, referrers, or link credentials.
      track("click", {
        testid: testid && /^[a-zA-Z0-9_-]{1,120}$/.test(testid) ? testid : null,
        tag: element.tagName.toLowerCase(),
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
