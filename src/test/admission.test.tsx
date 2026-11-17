import { act, render, screen } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ browserTask: vi.fn() }));
vi.mock("@/lib/tasks.functions", () => ({ browserTask: mocks.browserTask }));
vi.mock("@/lib/cart", () => ({
  CartProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/store/SiteHeader", () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("@/lib/tracker", () => ({ track: vi.fn() }));

import { Route } from "@/routes/__root";

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

afterEach(() => vi.restoreAllMocks());

describe("SPA shopping admission", () => {
  it("hides protected pages until each navigation is admitted and ignores stale approvals", async () => {
    const first = deferred();
    const second = deferred();
    mocks.browserTask.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const content = () => <p data-testid="protected-catalog">Catalog</p>;
    // Skip the document shell and remote styles in jsdom.
    const options = Route.options as typeof Route.options & {
      shellComponent: (props: { children: ReactNode }) => ReactNode;
    };
    vi.spyOn(options, "shellComponent").mockImplementation(
      ({ children }: { children: ReactNode }) => <>{children}</>,
    );
    vi.spyOn(Route.options, "head").mockReturnValue({});
    const routeTree = Route.addChildren([
      createRoute({
        getParentRoute: () => Route,
        path: "/connect",
        component: () => <p>Connection guide</p>,
      }),
      createRoute({ getParentRoute: () => Route, path: "/search", component: content }),
      createRoute({ getParentRoute: () => Route, path: "/cart", component: content }),
    ]);
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/connect"] }),
      context: { queryClient: new QueryClient() },
    });
    render(<RouterProvider router={router} />);
    await screen.findByText("Connection guide");
    expect(mocks.browserTask).not.toHaveBeenCalled();
    await act(async () => {
      await router.navigate({ to: "/search" });
    });
    expect(screen.queryByTestId("protected-catalog")).not.toBeInTheDocument();
    expect(screen.getByTestId("admission-checking")).toBeInTheDocument();
    await act(async () => {
      await router.navigate({ to: "/cart" });
    });
    expect(mocks.browserTask).toHaveBeenCalledTimes(2);
    await act(async () => {
      first.resolve({});
    });
    expect(screen.queryByTestId("protected-catalog")).not.toBeInTheDocument();
    await act(async () => {
      second.reject(new Error("Merchant denied admission"));
    });
    expect(screen.getByTestId("admission-blocked")).toHaveTextContent("Merchant denied admission");
    expect(screen.queryByTestId("protected-catalog")).not.toBeInTheDocument();
    await act(async () => {
      await router.navigate({ to: "/connect" });
    });
    expect(screen.getByText("Connection guide")).toBeInTheDocument();
    expect(mocks.browserTask).toHaveBeenCalledTimes(2);
  });
});
