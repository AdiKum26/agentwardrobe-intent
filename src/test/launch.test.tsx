import { render, screen } from "@testing-library/react";
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ redeemLaunch: vi.fn() }));
vi.mock("@/lib/tasks.functions", () => ({ redeemLaunch: mocks.redeemLaunch }));
import { Route } from "@/routes/launch";

afterEach(() => vi.restoreAllMocks());

it("clears the launch credential without discarding router history and redeems once", async () => {
  window.history.replaceState(null, "", "/launch#task-id:single-use-code");
  const history = createBrowserHistory();
  const initialState = { ...window.history.state };
  mocks.redeemLaunch.mockRejectedValue(new Error("Test redemption response"));
  const root = createRootRoute({ component: Outlet });
  const launch = createRoute({
    getParentRoute: () => root,
    path: "/launch",
    component: Route.options.component!,
  });
  const router = createRouter({ routeTree: root.addChildren([launch]), history });
  render(<RouterProvider router={router} />);
  await screen.findByText("Test redemption response");
  expect(window.location.hash).toBe("");
  expect(window.history.state).toMatchObject(initialState);
  expect(mocks.redeemLaunch).toHaveBeenCalledExactlyOnceWith({
    data: { id: "task-id", code: "single-use-code" },
  });
  history.destroy();
});
