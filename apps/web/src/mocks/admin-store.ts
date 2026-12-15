import { adminUser, learnerA, learnerB } from "@parlot/contracts/fixtures";
import type { UserSummary, UserUpdate } from "@parlot/contracts";
import { setMockSharedKey } from "./account-store";
import { mockAccounts } from "./fixtures/auth";

/** A disabled account, so the list shows both states from the start. */
const disabledUser = {
  id: "665f1c2ab3d4e5f6a7b8c904",
  email: "cleo@parlot.test",
  displayName: "Cleo Disabled",
  role: "learner",
  status: "disabled",
  sharedKeyEnabled: false,
} as const satisfies UserSummary;

function seed(): UserSummary[] {
  return [adminUser, learnerA, learnerB, disabledUser].map((user) => ({
    ...user,
  }));
}

let users: UserSummary[] | undefined;
let created = 0;

function all(): UserSummary[] {
  users ??= seed();
  return users;
}

/** Sorted by email, like the real list. */
export function listMockUsers(): UserSummary[] {
  return [...all()].sort((a, b) => a.email.localeCompare(b.email));
}

export function findMockUser(id: string): UserSummary | undefined {
  return all().find((user) => user.id === id);
}

/** The id the mock session's account has, so self-protection can compare. */
export function mockAdminId(): string {
  return mockAccounts.admin.user.id;
}

export function createMockUser(
  input: Pick<UserSummary, "email" | "displayName" | "role">,
): UserSummary | null {
  if (all().some((user) => user.email === input.email)) return null;
  created += 1;
  const user: UserSummary = {
    id: `665f1c2ab3d4e5f6a7b8c${(0xa00 + created).toString(16)}`,
    email: input.email,
    displayName: input.displayName,
    role: input.role,
    status: "active",
    sharedKeyEnabled: false,
  };
  all().push(user);
  return user;
}

export function updateMockUser(
  id: string,
  update: UserUpdate,
): UserSummary | null {
  const user = findMockUser(id);
  if (!user) return null;
  if (update.status !== undefined) user.status = update.status;
  if (update.role !== undefined) user.role = update.role;
  if (update.sharedKeyEnabled !== undefined) {
    user.sharedKeyEnabled = update.sharedKeyEnabled;
    // A signed-in persona's Settings banner follows what the admin switch says.
    for (const persona of ["learner", "admin"] as const)
      if (id === mockAccounts[persona].user.id)
        setMockSharedKey(persona, update.sharedKeyEnabled);
  }
  return { ...user };
}

export function resetMockUsers(): void {
  users = undefined;
  created = 0;
}
