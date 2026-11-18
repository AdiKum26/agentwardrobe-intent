import { render, screen } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import {
  createBrowserHistory,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ redeemLaunch: vi.fn() }));
vi.mock("@/lib/tasks.functions", () => ({ redeemLaunch: mocks.redeemLaunch }));
vi.mock("@/lib/cart", () => ({
  CartProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/store/SiteHeader", () => ({
  SiteHeader: () => null,
  SiteFooter: () => null,
}));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("@/lib/tracker", () => ({ track: vi.fn() }));
import { Route } from "@/routes/launch";
import { Route as root } from "@/routes/__root";

afterEach(() => vi.restoreAllMocks());

it("clears the launch credential without discarding router history and redeems once", async () => {
  window.history.replaceState(null, "", "/launch#task-id:single-use-code");
  const history = createBrowserHistory();
  const initialState = { ...window.history.state };
  mocks.redeemLaunch.mockRejectedValue(new Error("Test redemption response"));
  const options = root.options as typeof root.options & {
    shellComponent: (props: { children: ReactNode }) => ReactNode;
  };
  vi.spyOn(options, "shellComponent").mockImplementation(({ children }) => <>{children}</>);
  vi.spyOn(root.options, "head").mockReturnValue({});
  const launch = createRoute({
    getParentRoute: () => root,
    path: "/launch",
    component: Route.options.component!,
  });
  const router = createRouter({
    routeTree: root.addChildren([launch]),
    history,
    context: { queryClient: new QueryClient() },
  });
  render(<RouterProvider router={router} />);
  await screen.findByText("Test redemption response");
  expect(window.location.hash).toBe("");
  expect(window.history.state).toMatchObject(initialState);
  expect(mocks.redeemLaunch).toHaveBeenCalledExactlyOnceWith({
    data: { id: "task-id", code: "single-use-code" },
  });
  history.destroy();
});
