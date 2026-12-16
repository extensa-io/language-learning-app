import { articlesPath } from "@parlot/contracts";
import {
  apiErrorRateLimited,
  articleCreateText,
  articleIdParque,
  articleList,
  enrollmentListSpanishB1,
} from "@parlot/contracts/fixtures";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import { setMockEnrollments } from "@/mocks/learn-store";
import { analysisUnavailableMarker } from "@/mocks/handlers/library";
import { setMockArticles } from "@/mocks/library-store";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";

const spanish = enrollmentListSpanishB1.enrollments[0];
const libraryPath = "/learn/es-ES/library";
const articlesUrl = articlesPath("es-ES");

function enroll(): void {
  setMockEnrollments("learner", [spanish]);
}

async function openDialog() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Add text" }),
  );
  return screen.findByRole("dialog");
}

/** Pastes rather than types, so a long text does not take a keystroke each. */
async function pasteText(dialog: HTMLElement, text: string) {
  await userEvent.click(within(dialog).getByLabelText("Text"));
  await userEvent.paste(text);
}

const longText = articleCreateText.text;

afterEach(() => {
  toast.dismiss();
});

describe("Library list", () => {
  it("shows each article as one link with its source, known share and counts", async () => {
    enroll();
    renderApp(libraryPath);
    const card = await screen.findByRole("link", {
      name: "Un día en el parque",
    });
    expect(card).toHaveAttribute(
      "href",
      `/learn/es-ES/read/${articleIdParque}`,
    );
    expect(
      within(card).getByRole("img", { name: "Pasted text" }),
    ).toBeVisible();
    expect(within(card).getByText("63% known")).toBeVisible();
    expect(within(card).getByText("2 new words")).toBeVisible();
    expect(within(card).getByText("9 words")).toBeVisible();
    expect(articleList.articles).toHaveLength(1);
  });

  it("lists the newest article first", async () => {
    enroll();
    renderApp(libraryPath);
    await screen.findByRole("link", { name: "Un día en el parque" });
    await userEvent.click(
      await screen.findByRole("button", { name: "Add text" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Title (optional)"),
      "Más nuevo",
    );
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    await screen.findByRole("link", { name: "Más nuevo" });
    const titles = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("aria-label"))
      .filter(
        (label) => label === "Más nuevo" || label === "Un día en el parque",
      );
    expect(titles).toEqual(["Más nuevo", "Un día en el parque"]);
  });

  it("invites the learner to add text when the library is empty", async () => {
    enroll();
    setMockArticles("learner", []);
    renderApp(libraryPath);
    expect(await screen.findByText("Your library is empty.")).toBeVisible();
    const buttons = screen.getAllByRole("button", { name: "Add text" });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[1] as HTMLElement);
    expect(await screen.findByRole("dialog")).toBeVisible();
  });

  it("is a not-found page for a language the learner is not enrolled in", async () => {
    renderApp(libraryPath);
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });

  it("opens the active language's library from the navigation", async () => {
    enroll();
    const { router } = renderApp("/");
    await userEvent.click(
      (
        await screen.findAllByRole("link", { name: "Library" })
      )[0] as HTMLElement,
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(libraryPath);
    });
  });

  it("sends a learner with no enrollment from /library back to Home", async () => {
    const { router } = renderApp("/library");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("shows a loading state, then an error with a retry", async () => {
    enroll();
    let calls = 0;
    server.use(
      http.get(articlesUrl, async () => {
        calls += 1;
        await delay(50);
        return calls === 1
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json(articleList);
      }),
    );
    renderApp(libraryPath);
    expect(
      await screen.findByRole("status", { name: "Loading your library" }),
    ).toBeVisible();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/a lot of requests/)).toBeVisible();
    await userEvent.click(
      within(alert).getByRole("button", { name: "Try again" }),
    );
    expect(
      await screen.findByRole("link", { name: "Un día en el parque" }),
    ).toBeVisible();
  });

  it("explains a network failure", async () => {
    enroll();
    server.use(http.get(articlesUrl, () => HttpResponse.error()));
    renderApp(libraryPath);
    expect(await screen.findByText(/Could not reach the server/)).toBeVisible();
  });
});

describe("Add text dialog", () => {
  it("names the language and checks the contract's rules before sending", async () => {
    enroll();
    let sent = 0;
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST") sent += 1;
    });
    renderApp(libraryPath);
    const dialog = await openDialog();
    expect(within(dialog).getByText(/into your Spanish library/)).toBeVisible();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText("Paste some text to read."),
    ).toBeVisible();

    await pasteText(dialog, "Muy corto.");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(
        /at least 200 characters, and you have 10/,
      ),
    ).toBeVisible();

    await userEvent.clear(within(dialog).getByLabelText("Text"));
    await userEvent.type(
      within(dialog).getByLabelText("Title (optional)"),
      "x".repeat(201),
      { delay: null },
    );
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/title to 200 characters/),
    ).toBeVisible();
    expect(sent).toBe(0);
  });

  it("refuses text over the limit", async () => {
    enroll();
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, "a".repeat(50_001));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/Paste up to 50,000 characters/),
    ).toBeVisible();
  });

  it("adds the text, closes, confirms with a toast and returns focus to the button", async () => {
    enroll();
    renderApp(libraryPath);
    const opener = await screen.findByRole("button", { name: "Add text" });
    await userEvent.click(opener);
    const dialog = await screen.findByRole("dialog");
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await screen.findAllByText("Added to your library."),
    ).not.toHaveLength(0);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      await screen.findByRole("link", { name: /^Tuvimos una casa/ }),
    ).toBeVisible();
    expect(opener).toHaveFocus();
  });

  it("closes on Escape and keeps nothing for the next time", async () => {
    enroll();
    renderApp(libraryPath);
    const opener = await screen.findByRole("button", { name: "Add text" });
    await userEvent.click(opener);
    await pasteText(await screen.findByRole("dialog"), longText);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(opener).toHaveFocus();
    expect(await openDialog()).toBeVisible();
    expect(screen.getByLabelText("Text")).toHaveValue("");
  });

  it("keeps focus inside the dialog", async () => {
    enroll();
    renderApp(libraryPath);
    const dialog = await openDialog();
    for (let press = 0; press < 8; press += 1) {
      await userEvent.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("shows the analysis failure inside the dialog and keeps the input", async () => {
    enroll();
    renderApp(libraryPath);
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Title (optional)"),
      "Mi título",
    );
    await pasteText(dialog, `${longText} ${analysisUnavailableMarker}`);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/couldn't analyze that text right now/),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Title (optional)")).toHaveValue(
      "Mi título",
    );
    expect(within(dialog).getByLabelText("Text")).toHaveValue(
      `${longText} ${analysisUnavailableMarker}`,
    );
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("shows the server's wording for text it refuses", async () => {
    enroll();
    server.use(
      http.post(articlesUrl, () =>
        HttpResponse.json(
          { code: "validation_error", message: "That text can't be used." },
          { status: 400 },
        ),
      ),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText("That text can't be used."),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Text")).toHaveValue(longText);
  });

  it("explains a rate limit and a lost connection without closing", async () => {
    enroll();
    server.use(
      http.post(articlesUrl, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(await within(dialog).findByText(/a lot of requests/)).toBeVisible();

    server.use(http.post(articlesUrl, () => HttpResponse.error()));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/Could not reach the server/),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Text")).toHaveValue(longText);
  });

  it("sends one request when the button is pressed twice", async () => {
    enroll();
    let posts = 0;
    server.use(
      http.post(articlesUrl, async () => {
        posts += 1;
        await delay(100);
        return HttpResponse.json(articleList.articles[0], { status: 201 });
      }),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    const add = within(dialog).getByRole("button", { name: "Add to library" });
    await userEvent.dblClick(add);
    expect(
      await within(dialog).findByRole("button", { name: "Analyzing…" }),
    ).toBeDisabled();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(posts).toBe(1);
  });
});
