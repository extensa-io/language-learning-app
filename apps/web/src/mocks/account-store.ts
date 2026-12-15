import {
  type AiSource,
  type ApiKeyProvider,
  type ApiKeySummary,
  type MeResponse,
} from "@parlot/contracts";
import { mockAccounts, type MockUserKey } from "./fixtures/auth";

export type MockAiScenario = "none" | "shared" | "one" | "both";

type MockAccount = {
  displayName: string;
  keys: ApiKeySummary[];
  sharedKeyEnabled: boolean;
};

const knownLast4: Readonly<Record<ApiKeyProvider, string>> = {
  openai: "x9Qz",
  anthropic: "k3Lm",
};

function keyFor(provider: ApiKeyProvider, last4: string): ApiKeySummary {
  return { provider, last4, createdAt: new Date().toISOString() };
}

function scenarioFromPage(): MockAiScenario {
  const search = typeof location === "undefined" ? "" : location.search;
  const value = new URLSearchParams(search).get("ai");
  return value === "none" ||
    value === "one" ||
    value === "both" ||
    value === "shared"
    ? value
    : "shared";
}

/** Starting state for an account: the learner follows `?ai=` in the browser. */
function initial(user: MockUserKey): MockAccount {
  const displayName = mockAccounts[user].user.displayName;
  if (user === "admin")
    return { displayName, keys: [], sharedKeyEnabled: false };
  const scenario = scenarioFromPage();
  return {
    displayName,
    sharedKeyEnabled: scenario === "shared" || scenario === "both",
    keys:
      scenario === "one"
        ? [keyFor("openai", knownLast4.openai)]
        : scenario === "both"
          ? [
              keyFor("openai", knownLast4.openai),
              keyFor("anthropic", knownLast4.anthropic),
            ]
          : [],
  };
}

const accounts = new Map<MockUserKey, MockAccount>();

function account(user: MockUserKey): MockAccount {
  const existing = accounts.get(user);
  if (existing) return existing;
  const created = initial(user);
  accounts.set(user, created);
  return created;
}

/** Same rule as the real API: any own key wins, then the shared key, else none. */
export function sourceFor(user: MockUserKey): AiSource {
  const current = account(user);
  if (current.keys.length > 0) return "byok";
  return current.sharedKeyEnabled ? "shared" : "none";
}

/** The `/api/me` body, reflecting name changes and the keys the account holds. */
export function mockMe(user: MockUserKey): MeResponse {
  const base = mockAccounts[user];
  return {
    user: { ...base.user, displayName: account(user).displayName },
    ai: { source: sourceFor(user) },
  };
}

export function setMockDisplayName(user: MockUserKey, name: string): void {
  account(user).displayName = name;
}

export function listMockKeys(user: MockUserKey): ApiKeySummary[] {
  return [...account(user).keys].sort((a, b) =>
    a.provider.localeCompare(b.provider),
  );
}

/** Only the last four characters are ever kept; the submitted key is dropped. */
export function putMockKey(
  user: MockUserKey,
  provider: ApiKeyProvider,
  last4: string,
): ApiKeySummary {
  const current = account(user);
  const summary = keyFor(provider, last4);
  current.keys = [
    ...current.keys.filter((k) => k.provider !== provider),
    summary,
  ];
  return summary;
}

export function deleteMockKey(
  user: MockUserKey,
  provider: ApiKeyProvider,
): void {
  const current = account(user);
  current.keys = current.keys.filter((k) => k.provider !== provider);
}

/** Test and dev control over the shared-key switch an admin would flip. */
export function setMockSharedKey(user: MockUserKey, enabled: boolean): void {
  account(user).sharedKeyEnabled = enabled;
}

export function resetMockAccounts(): void {
  accounts.clear();
}
