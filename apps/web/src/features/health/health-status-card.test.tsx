import {
  healthDbDown,
  healthInvalidDbValue,
  healthOk,
} from "@parlot/contracts/fixtures";
import { healthPath } from "@parlot/contracts";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { jsonResponse } from "@/mocks/json-response";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";
import { HealthStatusCard } from "./health-status-card";

function renderCard() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <HealthStatusCard />
    </QueryClientProvider>,
  );
}

function useHealthResponse(response: () => Response | Promise<Response>): void {
  server.use(http.get(healthPath, response));
}

function card(): HTMLElement {
  return screen.getByRole("region", { name: "API status" });
}

describe("HealthStatusCard", () => {
  it("shows loading while the request is pending", () => {
    useHealthResponse(async () => {
      await delay("infinite");
      return HttpResponse.json(healthOk);
    });
    renderCard();
    expect(within(card()).getByRole("status")).toHaveTextContent(
      "Checking the API",
    );
    expect(card()).toHaveAttribute("data-state", "loading");
  });

  it("shows ok with the version", async () => {
    renderCard();
    expect(await within(card()).findByText("Online")).toBeInTheDocument();
    expect(within(card()).getByRole("status")).toHaveTextContent(
      `API and database are online.Version ${healthOk.version}`,
    );
    expect(within(card()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows database down", async () => {
    useHealthResponse(() => HttpResponse.json(healthDbDown));
    renderCard();
    expect(await within(card()).findByText("Degraded")).toBeInTheDocument();
    expect(within(card()).getByRole("status")).toHaveTextContent(
      "database is unreachable",
    );
  });

  it("shows unreachable when the request fails", async () => {
    useHealthResponse(() => HttpResponse.error());
    renderCard();
    expect(await within(card()).findByText("Offline")).toBeInTheDocument();
    expect(card()).toHaveAttribute("data-state", "unreachable");
  });

  it("shows unreachable instead of pausing when the browser is offline", async () => {
    onlineManager.setOnline(false);
    try {
      useHealthResponse(() => HttpResponse.error());
      renderCard();
      expect(await within(card()).findByText("Offline")).toBeInTheDocument();
      expect(card()).toHaveAttribute("data-state", "unreachable");
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it("shows unreachable for a server error", async () => {
    useHealthResponse(() => new HttpResponse(null, { status: 503 }));
    renderCard();
    expect(await within(card()).findByText("Offline")).toBeInTheDocument();
  });

  it("shows invalid response when the body fails the schema", async () => {
    useHealthResponse(() => jsonResponse(healthInvalidDbValue));
    renderCard();
    expect(await within(card()).findByText("Unexpected")).toBeInTheDocument();
    expect(card()).toHaveAttribute("data-state", "invalid-response");
  });

  it("retries and recovers", async () => {
    useHealthResponse(() => HttpResponse.error());
    renderCard();
    const retry = await within(card()).findByRole("button", {
      name: "Try again",
    });
    server.resetHandlers();
    await userEvent.click(retry);
    expect(await within(card()).findByText("Online")).toBeInTheDocument();
  });

  it("appears on the home page", async () => {
    renderApp("/");
    expect(
      screen.getByRole("heading", { level: 1, name: "Parlot" }),
    ).toBeInTheDocument();
    expect(await within(card()).findByText("Online")).toBeInTheDocument();
  });
});
