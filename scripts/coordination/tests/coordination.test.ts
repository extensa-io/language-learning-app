import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  apply,
  coveredFiles,
  digest,
  overlaps,
  ownsPath,
  type GitFacts,
  type Result,
} from "../src/engine.js";
import { CoordinationClient, git, makeCommit } from "../src/git.js";
import { argsSchema, main } from "../src/cli.js";
import {
  configSchema,
  definitionSchema,
  ledgerSchema,
  operationSchema,
  pathSchema,
  resourceSchema,
  transportSchema,
  type Definition,
  type Operation,
} from "../src/schema.js";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});
const config = configSchema.parse({
  schemaVersion: 1,
  toolVersion: "1.1.0",
  phase: 0,
  integrationBranch: "phase/0",
  developers: ["alice", "bob", "carol"],
  coordinator: "carol",
  privateRemoteConfirmedBy: "carol",
  activationApprovedBy: "carol",
});
const transport = {
  coordinationRemote: "coordination-private",
  productRemote: "origin",
};
const at = "2026-12-10T00:00:00.000Z";
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}
async function run(repo: string, ...args: string[]): Promise<string> {
  const result = await git(repo, args);
  expect(result.code, args.join(" ")).toBe(0);
  return result.out;
}
function definition(
  id: string,
  resources: Definition["resources"],
  dependsOn: string[] = [],
): Definition {
  return definitionSchema.parse({
    id,
    phase: 0,
    revision: "a".repeat(64),
    sourcePath: `tickets/${id}.md`,
    specPath: ".specs/phase.md",
    kind: "implementation",
    priority: 1,
    dependsOn,
    contractBaseline: null,
    resources,
    approvedBy: "carol",
    approvalEvidence: "Human approved graph",
    scope: "One review unit",
    exclusions: "Other tickets",
    acceptance: ["Gate passes"],
  });
}
const file = (path: string) => resourceSchema.parse({ kind: "file", path });
const directory = (path: string) =>
  resourceSchema.parse({ kind: "directory", path });
const exclusive = (name: string) =>
  resourceSchema.parse({ kind: "exclusive", name });
async function fixture(definitions: Definition[]) {
  const root = await mkdtemp(join(tmpdir(), "coordination-test-"));
  roots.push(root);
  const product = join(root, "product.git");
  const remote = join(root, "ledger.git");
  const author = join(root, "author");
  await mkdir(product);
  await mkdir(remote);
  await mkdir(author);
  await run(product, "init", "--bare");
  await run(remote, "init", "--bare");
  await run(remote, "config", "receive.denyNonFastForwards", "true");
  await run(author, "init");
  await run(author, "config", "user.name", "Test human");
  await run(author, "config", "user.email", "test@localhost");
  await run(author, "checkout", "-b", "phase/0");
  await mkdir(join(author, "tickets"));
  for (const d of definitions) {
    const content = `${d.id} approved definition\n`;
    await writeFile(join(author, d.sourcePath), content);
    d.revision = createHash("sha256").update(content).digest("hex");
  }
  await writeFile(join(author, "baseline.txt"), "baseline\n");
  await run(author, "add", ".");
  await run(author, "commit", "-m", "Initial test baseline");
  await run(author, "remote", "add", "origin", product);
  await run(author, "push", "origin", "phase/0");
  const base = await run(author, "rev-parse", "HEAD");
  const ledger = ledgerSchema.parse({ config, entries: [], history: [] });
  const commit = await makeCommit(remote, ledger);
  await run(remote, "update-ref", "refs/heads/coordination", commit);
  const clients: string[] = [];
  for (const name of ["alice", "bob", "carol"]) {
    const clone = join(root, name);
    await run(root, "clone", "--branch", "phase/0", product, clone);
    await run(clone, "remote", "add", "coordination-private", remote);
    clients.push(clone);
  }
  const [alice, bob, carol] = clients;
  if (!alice || !bob || !carol) throw new Error("Missing test client");
  const a = new CoordinationClient(alice, transport);
  const b = new CoordinationClient(bob, transport);
  const c = new CoordinationClient(carol, transport);
  unwrap(
    await c.execute({
      command: "register",
      operationId: "register",
      actor: "carol",
      definitions,
    }),
  );
  return {
    root,
    product,
    remote,
    author,
    alice,
    bob,
    carol,
    a,
    b,
    c,
    base,
    definitions,
  };
}
function claim(
  base: string,
  actor = "alice",
  ticket = "P0-001",
  operationId = "claim-alice",
): Operation {
  return operationSchema.parse({
    command: "claim",
    actor,
    ticket,
    operationId,
    session: `${actor}-session`,
    claimId: `${actor}-claim`,
    branch: `phase/0-${ticket.toLowerCase()}-test`,
    workingHead: base,
  });
}
function owned(
  command: string,
  operationId: string,
  extra: Record<string, unknown> = {},
): unknown {
  return {
    command,
    operationId,
    actor: "alice",
    ticket: "P0-001",
    session: "alice-session",
    claimId: "alice-claim",
    expectedStatus: "in progress",
    ...(command === "blocker" ? { blocker: null } : {}),
    ...extra,
  };
}

describe("external boundaries and resource grammar", () => {
  it("accepts configured boundaries and rejects unknown fields, wrong versions, identities, thresholds and phases", () => {
    expect(configSchema.safeParse(config).success).toBe(true);
    for (const change of [
      { toolVersion: "2" },
      { developers: [] },
      { coordinator: "unknown" },
      { staleSeconds: 60 },
      { integrationBranch: "phase/1" },
      { secret: "not allowed" },
      { developers: ["alice", "alice"] },
    ])
      expect(configSchema.safeParse({ ...config, ...change }).success).toBe(
        false,
      );
    expect(transportSchema.safeParse(transport).success).toBe(true);
    expect(
      transportSchema.safeParse({ ...transport, coordinationRemote: "-unsafe" })
        .success,
    ).toBe(false);
    expect(argsSchema.safeParse(["inspect", "transport.json"]).success).toBe(
      true,
    );
    expect(
      argsSchema.safeParse(["inspect", "transport.json", "extra"]).success,
    ).toBe(false);
  });
  it("fails closed on unsupported paths and resource patterns", () => {
    for (const path of [
      "/abs",
      "../a",
      "a/../b",
      "a//b",
      "./a",
      "a/",
      "a\\b",
      "a/*",
      "a/[b]",
      "a b",
      "a\n",
    ])
      expect(pathSchema.safeParse(path).success).toBe(false);
    expect(pathSchema.safeParse(".specs/tickets/P0-001.md").success).toBe(true);
    expect(resourceSchema.safeParse({ kind: "glob", path: "**" }).success).toBe(
      false,
    );
    expect(
      resourceSchema.safeParse({ kind: "file", path: "a", extra: true })
        .success,
    ).toBe(false);
  });
  it("detects equality, directory descendants in both directions, and exclusive names without prefix false positives", () => {
    expect(overlaps(directory("apps/web"), file("apps/web/src/index.ts"))).toBe(
      true,
    );
    expect(overlaps(file("apps/web/src/index.ts"), directory("apps"))).toBe(
      true,
    );
    expect(overlaps(directory("apps/web"), directory("apps/web/src"))).toBe(
      true,
    );
    expect(overlaps(file("apps/web"), file("apps/web"))).toBe(true);
    expect(
      overlaps(directory("apps/web"), file("apps/web-other/index.ts")),
    ).toBe(false);
    expect(overlaps(file("apps/web"), file("apps/web/src"))).toBe(false);
    expect(
      overlaps(
        exclusive("workspace-dependencies"),
        exclusive("workspace-dependencies"),
      ),
    ).toBe(true);
    expect(
      overlaps(exclusive("workspace-dependencies"), exclusive("ports")),
    ).toBe(false);
    expect(overlaps(exclusive("apps"), directory("apps"))).toBe(false);
  });
  it("covers the test files beside a reserved source file, for ownership and overlap", () => {
    expect(coveredFiles("apps/web/src/layout/navigation.ts")).toEqual([
      "apps/web/src/layout/navigation.ts",
      "apps/web/src/layout/navigation.test.ts",
      "apps/web/src/layout/navigation.test.tsx",
    ]);
    expect(coveredFiles("src/app.tsx")).toEqual([
      "src/app.tsx",
      "src/app.test.tsx",
      "src/app.test.ts",
    ]);
    expect(coveredFiles("src/app.test.ts")).toEqual(["src/app.test.ts"]);
    expect(coveredFiles("README.md")).toEqual(["README.md"]);
    const nav = [file("apps/web/src/layout/navigation.ts")];
    expect(ownsPath(nav, "apps/web/src/layout/navigation.test.ts")).toBe(true);
    expect(ownsPath(nav, "apps/web/src/layout/app-layout.test.tsx")).toBe(
      false,
    );
    expect(ownsPath(nav, "apps/web/src/layout/navigation.tsx")).toBe(false);
    // Two tickets cannot hold a source file's test file at the same time.
    expect(
      overlaps(
        file("apps/web/src/layout/navigation.ts"),
        file("apps/web/src/layout/navigation.test.ts"),
      ),
    ).toBe(true);
    expect(
      overlaps(
        file("apps/web/src/layout/navigation.ts"),
        file("apps/web/src/layout/navigation.tsx"),
      ),
    ).toBe(true);
    expect(overlaps(directory("tests"), file("src/navigation.ts"))).toBe(false);
    expect(
      overlaps(
        directory("apps/web/src/layout"),
        file("apps/web/src/layout.ts"),
      ),
    ).toBe(false);
  });
  it("keeps reading a 1.1.0 ledger whose claims split a source file and its test, while new claims cannot", async () => {
    const head = "b".repeat(40);
    const source = definition("P0-001", [file("src/x.ts")]);
    const test = definition("P0-002", [file("src/x.test.ts")]);
    const claimFor = (owner: string, id: string, d: Definition) => ({
      owner,
      session: `${owner}-session`,
      claimId: `${owner}-claim`,
      branch: `phase/0-${id}-test`,
      base: head,
      head: null,
      claimedAt: at,
      resources: d.resources,
    });
    const legacy = ledgerSchema.safeParse({
      config,
      entries: [
        {
          definition: source,
          status: "in progress",
          claim: claimFor("alice", "p0-001", source),
          blocker: null,
          handoff: null,
          merge: null,
        },
        {
          definition: test,
          status: "in progress",
          claim: claimFor("bob", "p0-002", test),
          blocker: null,
          handoff: null,
          merge: null,
        },
      ],
      history: [],
    });
    expect(legacy.success).toBe(true);
    if (!legacy.success) return;
    const facts: GitFacts = {
      integrationHead: head,
      ancestor: () => Promise.resolve(true),
      branchHead: () => Promise.resolve(null),
      definitionVerified: () => Promise.resolve(true),
      changedPaths: () => Promise.resolve([]),
      mergeParents: () => Promise.resolve(null),
    };
    // The owner can still release under 1.2.0.
    const released = await apply(
      legacy.data,
      owned("release", "release-legacy", {
        reason: "Upgrade",
        existingWork: false,
        oldSessionStopped: true,
      }),
      facts,
      at,
    );
    expect(released.ok).toBe(true);
    // A new claim of the source file collides with the held test file.
    if (!released.ok) return;
    const reclaim = await apply(
      released.value.ledger,
      claim(head, "carol", "P0-001", "reclaim-source"),
      facts,
      at,
    );
    expect(reclaim.ok).toBe(false);
  });
  it("reads ledgers written by tool 1.1.0 and 1.2.0", () => {
    for (const toolVersion of ["1.1.0", "1.2.0"])
      expect(configSchema.safeParse({ ...config, toolVersion }).success).toBe(
        true,
      );
    expect(
      configSchema.safeParse({ ...config, toolVersion: "1.0.0" }).success,
    ).toBe(false);
  });
  it("validates every operation variant and rejects stale-state, malformed or extra inputs", () => {
    const valid: unknown[] = [
      claim("a".repeat(40)),
      {
        command: "register",
        actor: "carol",
        operationId: "r",
        definitions: [definition("P0-001", [file("a")])],
      },
      {
        command: "claim-next",
        actor: "alice",
        operationId: "c",
        session: "s",
        claimId: "c",
        topic: "test",
        workingHead: "a".repeat(40),
      },
      owned("reopen", "h", { expectedStatus: "ready for review" }),
      owned("blocker", "b", { blocker: null }),
      owned("blocker", "b", {
        blocker: { reason: "blocked", owner: "alice", nextAction: "ask human" },
      }),
      owned("status", "s", { status: "in progress", handoff: null }),
      owned("status", "s", {
        status: "ready for review",
        handoff: {
          head: "a".repeat(40),
          base: "a".repeat(40),
          pr: "https://example.com/pr/1",
          reviewer: "bob",
          checks: ["check passed"],
          evidence: "Real local API verified",
        },
      }),
      owned("extend", "e", {
        resources: [file("b")],
        approvedBy: "carol",
        approvalEvidence: "Approved scope",
      }),
      owned("release", "r", {
        reason: "Plan declined",
        existingWork: false,
        oldSessionStopped: true,
      }),
      {
        command: "handoff",
        actor: "carol",
        operationId: "h",
        ticket: "P0-001",
        expectedStatus: "pending",
        oldSessionStopped: true,
        disposition: "Human agreed disposition",
      },
      owned("reconcile", "m", {
        mergeCommit: "a".repeat(40),
        review: {
          reviewer: "bob",
          author: "alice",
          head: "a".repeat(40),
          pr: "https://example.com/pr/1",
          reviewedAt: at,
          evidence: "Human review link",
        },
      }),
    ];
    for (const op of valid) {
      const parsed = operationSchema.safeParse(op);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(
          operationSchema.safeParse({ ...parsed.data, operationId: "" })
            .success,
        ).toBe(false);
        expect(
          operationSchema.safeParse({ ...parsed.data, extra: true }).success,
        ).toBe(false);
      }
    }
    expect(
      operationSchema.safeParse(
        owned("release", "r", {
          reason: "x",
          existingWork: false,
          oldSessionStopped: false,
        }),
      ).success,
    ).toBe(false);
    expect(
      definitionSchema.safeParse({
        ...definition("P0-001", [file("a")]),
        revision: "unpinned",
      }).success,
    ).toBe(false);
    expect(
      definitionSchema.safeParse({
        ...definition("P0-001", [file("a")]),
        resources: [file("package.json")],
      }).success,
    ).toBe(false);
    expect(
      definitionSchema.safeParse({
        ...definition("P0-001", [file("a")]),
        resources: [file("package.json"), exclusive("workspace-dependencies")],
      }).success,
    ).toBe(true);
    expect(
      ledgerSchema.safeParse({ config, entries: [], history: [] }).success,
    ).toBe(true);
    expect(
      ledgerSchema.safeParse({ config, entries: [], history: [], extra: true })
        .success,
    ).toBe(false);
  });
  it("prepare-init only writes a validated local file and refuses overwrite/unconfirmed config", async () => {
    const root = await mkdtemp(join(tmpdir(), "coord-init-"));
    roots.push(root);
    const configPath = join(root, "config.json");
    const output = join(root, "ledger.json");
    await writeFile(configPath, JSON.stringify(config));
    expect(await main(["prepare-init", configPath, output])).toBe(0);
    expect(
      ledgerSchema.parse(JSON.parse(await readFile(output, "utf8"))).entries,
    ).toEqual([]);
    expect(await main(["prepare-init", configPath, output])).toBe(1);
    await writeFile(
      configPath,
      JSON.stringify({ ...config, coordinator: null }),
    );
    expect(
      await main(["prepare-init", configPath, join(root, "bad.json")]),
    ).toBe(1);
  });
});

describe("real disposable Git transactions", () => {
  it("serializes simultaneous same-ticket claims against the same fetched head with exactly one winner", async () => {
    const f = await fixture([definition("P0-001", [directory("apps/web")])]);
    let arrivals = 0;
    let release: (() => void) | undefined;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const hook = async () => {
      arrivals++;
      if (arrivals === 2) release?.();
      await barrier;
    };
    const results = await Promise.all([
      f.a.execute(claim(f.base), { beforePush: hook }),
      f.b.execute(claim(f.base, "bob", "P0-001", "claim-bob"), {
        beforePush: hook,
      }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const snapshot = unwrap(await f.c.inspect());
    expect(
      snapshot.ledger.history.filter((e) => e.operation.command === "claim"),
    ).toHaveLength(1);
    expect(snapshot.ledger.entries[0]?.claim?.resources).toEqual([
      directory("apps/web"),
    ]);
    const parent = await run(f.remote, "rev-parse", `${snapshot.revision}^`);
    expect(
      await run(
        f.remote,
        "rev-list",
        "--count",
        `${parent}..${snapshot.revision}`,
      ),
    ).toBe("1");
    expect(await run(f.alice, "status", "--porcelain")).toBe("");
  });
  it("re-evaluates overlapping-ticket races and retries independent updates without lost history", async () => {
    const f = await fixture([
      definition("P0-001", [directory("apps/web")]),
      definition("P0-002", [file("apps/web/src/a.ts")]),
      definition("P0-003", [exclusive("ports")]),
    ]);
    unwrap(await f.a.execute(claim(f.base)));
    expect(
      (await f.b.execute(claim(f.base, "bob", "P0-002", "conflict"))).ok,
    ).toBe(false);
    unwrap(await f.b.execute(claim(f.base, "bob", "P0-003", "independent")));
    expect(
      unwrap(await f.c.inspect()).ledger.entries.filter((e) => e.claim),
    ).toHaveLength(2);
  });
  it("retries a real independent concurrent push rejection by rebuilding against the winning head", async () => {
    const f = await fixture([
      definition("P0-001", [file("a")]),
      definition("P0-002", [file("b")]),
    ]);
    let arrivals = 0;
    let release: (() => void) | undefined;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    const observed: string[] = [];
    const hook = async (head: string) => {
      observed.push(head);
      arrivals++;
      if (arrivals === 2) release?.();
      await barrier;
    };
    const results = await Promise.all([
      f.a.execute(claim(f.base), { beforePush: hook }),
      f.b.execute(claim(f.base, "bob", "P0-002", "bob-race"), {
        beforePush: hook,
      }),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(observed[0]).toBe(observed[1]);
    expect(observed).toHaveLength(3);
    expect(observed[2]).not.toBe(observed[0]);
    expect(
      unwrap(await f.c.inspect()).ledger.entries.every((e) => e.claim !== null),
    ).toBe(true);
  });
  it("reconciles an uncertain successful push by operation ID and rejects changed input reuse", async () => {
    const f = await fixture([definition("P0-001", [file("a")])]);
    const op = claim(f.base);
    const result = await f.a.execute(op, {
      push: async (repo, remote, commit) => {
        expect(
          (
            await git(repo, [
              "push",
              remote,
              `${commit}:refs/heads/coordination`,
            ])
          ).code,
        ).toBe(0);
        return -1;
      },
    });
    expect(result.ok).toBe(true);
    expect((await f.a.execute(op)).ok).toBe(true);
    expect((await f.a.execute({ ...op, session: "different" })).ok).toBe(false);
    const heartbeat = owned("blocker", "throw-after-push");
    expect(
      (
        await f.a.execute(heartbeat, {
          push: async (repo, remote, commit) => {
            expect(
              (
                await git(repo, [
                  "push",
                  remote,
                  `${commit}:refs/heads/coordination`,
                ])
              ).code,
            ).toBe(0);
            throw new Error("Simulated lost acknowledgement");
          },
        })
      ).ok,
    ).toBe(true);
    expect(
      unwrap(await f.c.inspect()).ledger.history.filter(
        (e) => e.operation.operationId === op.operationId,
      ),
    ).toHaveLength(1);
  });
  it("keeps stale claims, rejects stale updates, and supports safe explicit release/reassignment", async () => {
    const f = await fixture([definition("P0-001", [file("a")])]);
    unwrap(await f.a.execute(claim(f.base)));
    expect((await f.a.execute(owned("reopen", "not-in-review"))).ok).toBe(
      false,
    );
    expect(
      operationSchema.safeParse(owned("heartbeat", "obsolete")).success,
    ).toBe(false);
    const before = unwrap(await f.c.inspect());
    if (!before.ledger.entries[0]?.claim) throw new Error("No claim");
    before.ledger.entries[0].claim.claimedAt = at;
    const commit = await makeCommit(f.remote, before.ledger, before.revision);
    await run(f.remote, "update-ref", "refs/heads/coordination", commit);
    expect(
      (await f.b.execute(claim(f.base, "bob", "P0-001", "steal"))).ok,
    ).toBe(false);
    expect(
      (
        await f.a.execute(
          owned("blocker", "bad-session", { session: "old-session" }),
        )
      ).ok,
    ).toBe(false);
    unwrap(await f.a.execute(owned("blocker", "heartbeat")));
    unwrap(
      await f.a.execute(
        owned("release", "release", {
          reason: "Plan declined",
          existingWork: false,
          oldSessionStopped: true,
        }),
      ),
    );
    unwrap(await f.b.execute(claim(f.base, "bob", "P0-001", "bob-reassign")));
    expect((await f.a.execute(owned("blocker", "old"))).ok).toBe(false);
    expect(
      (
        await f.a.execute(
          owned("reopen", "old-reopen", { expectedStatus: "ready for review" }),
        )
      ).ok,
    ).toBe(false);
  });
  it("blocks released existing work until a teammate records the stopped session and disposition", async () => {
    const f = await fixture([definition("P0-001", [file("a")])]);
    unwrap(await f.a.execute(claim(f.base)));
    unwrap(
      await f.a.execute(
        owned("release", "release-work", {
          reason: "Abandoned with work",
          existingWork: true,
          oldSessionStopped: true,
        }),
      ),
    );
    expect(
      (await f.b.execute(claim(f.base, "bob", "P0-001", "blocked"))).ok,
    ).toBe(false);
    const handoff = {
      command: "handoff",
      actor: "carol",
      operationId: "handoff",
      ticket: "P0-001",
      expectedStatus: "pending",
      oldSessionStopped: true,
      disposition:
        "Human confirmed old session stopped; remaining work will be continued",
    };
    expect(
      (await f.b.execute({ ...handoff, operationId: "x", actor: "mallory" }))
        .ok,
    ).toBe(false);
    // Any confirmed teammate records the disposition, not only the coordinator.
    unwrap(await f.b.execute({ ...handoff, actor: "bob" }));
    unwrap(await f.b.execute(claim(f.base, "bob", "P0-001", "resumed")));
  });
  it("holds exclusive resources, rejects conflicting extensions, and lets owners extend their own claims", async () => {
    const f = await fixture([
      definition("P0-001", [file("a")]),
      definition("P0-002", [
        exclusive("workspace-dependencies"),
        directory("shared"),
      ]),
      definition("P0-003", [exclusive("workspace-dependencies")]),
    ]);
    unwrap(await f.a.execute(claim(f.base)));
    unwrap(await f.b.execute(claim(f.base, "bob", "P0-002", "bob")));
    expect(
      (
        await f.c.execute(
          claim(f.base, "carol", "P0-003", "exclusive-conflict"),
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await f.a.execute(
          owned("extend", "conflicting-extension", {
            resources: [file("shared/a")],
            approvedBy: "carol",
            approvalEvidence: "Approved",
          }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await f.a.execute(
          owned("extend", "bad-approval", {
            resources: [file("b")],
            approvedBy: "mallory",
            approvalEvidence: "Unknown approver",
          }),
        )
      ).ok,
    ).toBe(false);
    unwrap(
      await f.a.execute(
        owned("extend", "extension", {
          resources: [file("b")],
          approvedBy: "alice",
          approvalEvidence: "Owner extension; no overlapping claim",
        }),
      ),
    );
    unwrap(
      await f.a.execute(
        owned("extend", "teammate-extension", {
          resources: [file("c")],
          approvedBy: "carol",
          approvalEvidence: "Teammate scope approval",
        }),
      ),
    );
    const resources = unwrap(await f.c.inspect()).ledger.entries[0]?.claim
      ?.resources;
    expect(resources).toContainEqual(file("b"));
    expect(resources).toContainEqual(file("c"));
  });
  it("rejects unavailable ledger, invalid definitions, unmerged dependencies, contract baselines, and incorrect checkout heads", async () => {
    const f = await fixture([
      definition("P0-001", [file("a")]),
      definition("P0-002", [file("b")], ["P0-001"]),
    ]);
    expect(
      (await f.b.execute(claim(f.base, "bob", "P0-002", "dependency"))).ok,
    ).toBe(false);
    expect((await f.a.execute(claim("b".repeat(40)))).ok).toBe(false);
    expect(
      (
        await f.c.execute({
          command: "register",
          operationId: "invalid-definition",
          actor: "carol",
          definitions: [{ ...f.definitions[0], revision: "b".repeat(64) }],
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await f.a.execute({
          command: "register",
          operationId: "unauthorized",
          actor: "alice",
          definitions: f.definitions,
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await f.c.execute({
          command: "register",
          operationId: "cycle",
          actor: "carol",
          definitions: f.definitions.map((d) => ({
            ...d,
            dependsOn: [d.id === "P0-001" ? "P0-002" : "P0-001"],
          })),
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await f.c.execute({
          command: "register",
          operationId: "unknown-dep",
          actor: "carol",
          definitions: [{ ...f.definitions[0], dependsOn: ["P0-999"] }],
        })
      ).ok,
    ).toBe(false);
    const d = f.definitions[0];
    if (!d) throw new Error("Missing definition");
    unwrap(
      await f.c.execute({
        command: "register",
        operationId: "contract",
        actor: "carol",
        definitions: [{ ...d, contractBaseline: "f".repeat(40) }],
      }),
    );
    expect((await f.a.execute(claim(f.base))).ok).toBe(false);
    expect(
      (
        await new CoordinationClient(f.alice, {
          ...transport,
          coordinationRemote: "missing",
        }).inspect()
      ).ok,
    ).toBe(false);
  });
  it("claim-next follows priority then ID and skips blocked/conflicting work", async () => {
    const d1 = definition("P0-001", [file("a")]);
    d1.priority = 2;
    const f = await fixture([
      d1,
      definition("P0-003", [file("c")]),
      definition("P0-002", [file("b")]),
    ]);
    const next = {
      command: "claim-next",
      operationId: "next",
      actor: "alice",
      session: "alice-session",
      claimId: "alice-claim",
      topic: "test",
      workingHead: f.base,
    };
    expect(unwrap(await f.a.execute(next)).ticket).toBe("P0-002");
    expect(
      (await f.a.execute({ ...next, operationId: "second-ticket" })).ok,
    ).toBe(false);
  });
  it("validates pushed handoffs, ownership and revisions; reconciles only reachable reviewed head and enables incorporated dependencies", async () => {
    const f = await fixture([
      definition("P0-001", [file("a")]),
      definition("P0-002", [file("b")], ["P0-001"]),
    ]);
    unwrap(await f.a.execute(claim(f.base)));
    await run(f.author, "checkout", "-b", "phase/0-p0-001-test");
    await writeFile(join(f.author, "a"), "implementation\n");
    await run(f.author, "add", ".");
    await run(f.author, "commit", "-m", "Test implementation");
    const head = await run(f.author, "rev-parse", "HEAD");
    const h = {
      head,
      base: f.base,
      pr: "https://example.com/pr/1",
      reviewer: "bob",
      checks: ["pnpm check passed"],
      evidence: "Human-supplied real API evidence",
    };
    expect(
      (
        await f.a.execute(
          owned("status", "not-pushed", {
            status: "ready for review",
            handoff: h,
          }),
        )
      ).ok,
    ).toBe(false);
    await run(f.author, "push", "origin", "phase/0-p0-001-test");
    expect(
      (
        await f.a.execute(
          owned("status", "author-review", {
            status: "ready for review",
            handoff: { ...h, reviewer: "alice" },
          }),
        )
      ).ok,
    ).toBe(false);
    unwrap(
      await f.a.execute(
        owned("blocker", "block", {
          blocker: {
            reason: "Needs check",
            owner: "alice",
            nextAction: "Run gate",
          },
        }),
      ),
    );
    expect(
      (
        await f.a.execute(
          owned("status", "blocked-review", {
            status: "ready for review",
            handoff: h,
          }),
        )
      ).ok,
    ).toBe(false);
    unwrap(await f.a.execute(owned("blocker", "unblock", { blocker: null })));
    unwrap(
      await f.a.execute(
        owned("status", "review", { status: "ready for review", handoff: h }),
      ),
    );
    expect(
      (await f.b.execute(claim(f.base, "bob", "P0-001", "review-steal"))).ok,
    ).toBe(false);
    expect((await f.a.execute(owned("blocker", "wrong-state"))).ok).toBe(false);
    unwrap(
      await f.a.execute(
        owned("reopen", "revision", {
          expectedStatus: "ready for review",
        }),
      ),
    );
    const reopened = unwrap(await f.a.inspect()).ledger.entries[0];
    expect(reopened?.status).toBe("in progress");
    expect(reopened?.handoff).toBeNull();
    expect(reopened?.claim?.resources).toEqual([file("a")]);
    unwrap(
      await f.a.execute(
        owned("status", "review-again", {
          status: "ready for review",
          handoff: h,
        }),
      ),
    );
    const review = {
      reviewer: "bob",
      author: "alice",
      head,
      pr: h.pr,
      reviewedAt: new Date().toISOString(),
      evidence: "Human non-author review URL and confirmation",
    };
    expect(
      (
        await f.a.execute(
          owned("reconcile", "not-merged", {
            expectedStatus: "ready for review",
            mergeCommit: head,
            review,
          }),
        )
      ).ok,
    ).toBe(false);
    await run(f.author, "checkout", "phase/0");
    await run(
      f.author,
      "merge",
      "--no-ff",
      "phase/0-p0-001-test",
      "-m",
      "Human test merge",
    );
    await run(f.author, "push", "origin", "phase/0");
    const merge = await run(f.author, "rev-parse", "HEAD");
    expect(
      (
        await f.c.execute(
          owned("reconcile", "wrong-review", {
            actor: "carol",
            expectedStatus: "ready for review",
            mergeCommit: merge,
            review: { ...review, head: f.base },
          }),
        )
      ).ok,
    ).toBe(false);
    unwrap(
      await f.c.execute(
        owned("reconcile", "merged", {
          actor: "carol",
          expectedStatus: "ready for review",
          mergeCommit: merge,
          review,
        }),
      ),
    );
    expect(unwrap(await f.c.inspect()).ledger.entries[0]?.claim).toBeNull();
    expect(
      (await f.b.execute(claim(f.base, "bob", "P0-002", "not-incorporated")))
        .ok,
    ).toBe(false);
    await run(f.bob, "fetch", "origin");
    await run(f.bob, "merge", "--ff-only", "origin/phase/0");
    unwrap(
      await f.b.execute(claim(merge, "bob", "P0-002", "dependency-ready")),
    );
  });
  it("reconciles with any confirmed non-author reviewer, not only the handoff-named one", async () => {
    const f = await fixture([definition("P0-001", [file("a")])]);
    unwrap(await f.a.execute(claim(f.base)));
    await run(f.author, "checkout", "-b", "phase/0-p0-001-test");
    await writeFile(join(f.author, "a"), "implementation\n");
    await run(f.author, "add", ".");
    await run(f.author, "commit", "-m", "Test implementation");
    await run(f.author, "push", "origin", "phase/0-p0-001-test");
    const head = await run(f.author, "rev-parse", "HEAD");
    const pr = "https://example.com/pr/1";
    unwrap(
      await f.a.execute(
        owned("status", "review", {
          status: "ready for review",
          handoff: {
            head,
            base: f.base,
            pr,
            reviewer: "bob",
            checks: ["pnpm check passed"],
            evidence: "Handoff evidence",
          },
        }),
      ),
    );
    await run(f.author, "checkout", "phase/0");
    await run(
      f.author,
      "merge",
      "--no-ff",
      "phase/0-p0-001-test",
      "-m",
      "Merge",
    );
    await run(f.author, "push", "origin", "phase/0");
    const merge = await run(f.author, "rev-parse", "HEAD");
    const review = {
      reviewer: "carol",
      author: "alice",
      head,
      pr,
      reviewedAt: new Date().toISOString(),
      evidence: "Approved by a teammate other than the named reviewer",
    };
    const reconcile = (id: string, change: Record<string, unknown>) =>
      f.a.execute(
        owned("reconcile", id, {
          expectedStatus: "ready for review",
          mergeCommit: merge,
          review: { ...review, ...change },
        }),
      );
    expect((await reconcile("self", { reviewer: "alice" })).ok).toBe(false);
    expect((await reconcile("outsider", { reviewer: "dave" })).ok).toBe(false);
    expect((await reconcile("stale-head", { head: f.base })).ok).toBe(false);
    unwrap(await reconcile("other-reviewer", {}));
    const entry = unwrap(await f.a.inspect()).ledger.entries[0];
    expect(entry?.status).toBe("merged");
    expect(entry?.merge?.review.reviewer).toBe("carol");
    expect(entry?.claim).toBeNull();
  });
  it("lets any confirmed developer reconcile merges made outside the handoff flow, verifying the merge, review and ownership", async () => {
    const f = await fixture([
      definition("P0-001", [file("a")]),
      definition("P0-002", [file("b"), file("c")]),
    ]);
    unwrap(await f.a.execute(claim(f.base)));
    const mergeBranch = async (
      branch: string,
      files: Record<string, string>,
    ) => {
      await run(f.author, "checkout", "-b", branch, "phase/0");
      for (const [name, content] of Object.entries(files))
        await writeFile(join(f.author, name), content);
      await run(f.author, "add", ".");
      await run(f.author, "commit", "-m", `Work on ${branch}`);
      const head = await run(f.author, "rev-parse", "HEAD");
      await run(f.author, "checkout", "phase/0");
      await run(f.author, "merge", "--no-ff", branch, "-m", `Merge ${branch}`);
      await run(f.author, "push", "origin", "phase/0");
      return { head, merge: await run(f.author, "rev-parse", "HEAD") };
    };
    const first = await mergeBranch("phase/0-p0-001-test", { a: "done\n" });
    const review = {
      reviewer: "bob",
      author: "alice",
      head: first.head,
      pr: "https://example.com/pr/1",
      reviewedAt: new Date().toISOString(),
      evidence: "Merged before the handoff was recorded",
    };
    const external = (
      id: string,
      change: Record<string, unknown> = {},
      reviewChange: Record<string, unknown> = {},
    ): unknown => ({
      command: "reconcile-external",
      operationId: id,
      actor: "carol",
      ticket: "P0-001",
      expectedStatus: "in progress",
      expectedClaimId: "alice-claim",
      mergeCommit: first.merge,
      review: { ...review, ...reviewChange },
      ...change,
    });
    expect(
      (await f.a.execute(external("not-a-developer", { actor: "mallory" }))).ok,
    ).toBe(false);
    expect(
      (
        await f.c.execute(
          external("stale", { expectedStatus: "ready for review" }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (await f.c.execute(external("not-a-merge", { mergeCommit: first.head })))
        .ok,
    ).toBe(false);
    expect(
      (await f.c.execute(external("wrong-head", {}, { head: f.base }))).ok,
    ).toBe(false);
    expect(
      (await f.c.execute(external("self-review", {}, { reviewer: "alice" })))
        .ok,
    ).toBe(false);
    expect(
      (
        await f.c.execute(
          external("not-owner", {}, { author: "bob", reviewer: "carol" }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (await f.c.execute(external("stale-claim", { expectedClaimId: null })))
        .ok,
    ).toBe(false);
    // The claim owner records their own merge, without the coordinator.
    unwrap(await f.a.execute(external("merged", { actor: "alice" })));
    const merged = unwrap(await f.c.inspect()).ledger.entries[0];
    expect(merged?.status).toBe("merged");
    expect(merged?.claim).toBeNull();

    await run(f.bob, "fetch", "origin");
    await run(f.bob, "merge", "--ff-only", "origin/phase/0");
    unwrap(await f.b.execute(claim(first.merge, "bob", "P0-002", "claim-bob")));
    unwrap(
      await f.b.execute(
        owned("release", "release-bob", {
          actor: "bob",
          ticket: "P0-002",
          session: "bob-session",
          claimId: "bob-claim",
          reason: "Stopped before handoff",
          existingWork: true,
          oldSessionStopped: true,
        }),
      ),
    );
    const released = (
      id: string,
      merge: { head: string; merge: string },
    ): unknown => ({
      command: "reconcile-external",
      operationId: id,
      actor: "carol",
      ticket: "P0-002",
      expectedStatus: "pending",
      expectedClaimId: null,
      mergeCommit: merge.merge,
      review: { ...review, author: "bob", reviewer: "alice", head: merge.head },
    });
    const unowned = await mergeBranch("phase/0-p0-002-test", {
      b: "done\n",
      unowned: "outside\n",
    });
    expect((await f.c.execute(released("unowned", unowned))).ok).toBe(false);
    await run(f.author, "checkout", "-b", "phase/0-p0-002-rename", "phase/0");
    await run(f.author, "mv", "baseline.txt", "c");
    await run(f.author, "commit", "-m", "Rename an unowned file into c");
    const renameHead = await run(f.author, "rev-parse", "HEAD");
    await run(f.author, "checkout", "phase/0");
    await run(
      f.author,
      "merge",
      "--no-ff",
      "phase/0-p0-002-rename",
      "-m",
      "Merge rename",
    );
    await run(f.author, "push", "origin", "phase/0");
    const renamed = {
      head: renameHead,
      merge: await run(f.author, "rev-parse", "HEAD"),
    };
    expect(
      (
        await run(
          f.author,
          "diff",
          "--name-only",
          "--find-renames",
          "HEAD^1",
          "HEAD",
        )
      ).split("\n"),
    ).toEqual(["c"]);
    expect((await f.c.execute(released("renamed", renamed))).ok).toBe(false);
    const owned2 = await mergeBranch("phase/0-p0-002-fix", { b: "fixed\n" });
    // A teammate other than the coordinator records a released ticket's merge.
    unwrap(
      await f.a.execute({
        ...(released("released-merged", owned2) as Record<string, unknown>),
        actor: "alice",
      }),
    );
    const second = unwrap(await f.c.inspect()).ledger.entries[1];
    expect(second?.status).toBe("merged");
    expect(second?.blocker).toBeNull();
  });
  it("rejects changed files outside reservation before review handoff", async () => {
    const f = await fixture([definition("P0-001", [file("a")])]);
    unwrap(await f.a.execute(claim(f.base)));
    await run(f.author, "checkout", "-b", "phase/0-p0-001-test");
    await writeFile(join(f.author, "unowned"), "bad\n");
    await run(f.author, "add", ".");
    await run(f.author, "commit", "-m", "Unowned test change");
    await run(f.author, "push", "origin", "phase/0-p0-001-test");
    const head = await run(f.author, "rev-parse", "HEAD");
    expect(
      (
        await f.a.execute(
          owned("status", "ownership", {
            status: "ready for review",
            handoff: {
              head,
              base: f.base,
              pr: "https://example.com/pr/1",
              reviewer: "bob",
              checks: ["passed"],
              evidence: "review",
            },
          }),
        )
      ).ok,
    ).toBe(false);
  });
  it("fails closed on malformed or product-contaminated coordination branches", async () => {
    const f = await fixture([definition("P0-001", [file("a")])]);
    const valid = unwrap(await f.c.inspect());
    const extraBlob = (
      await git(f.remote, ["hash-object", "-w", "--stdin"], "extra")
    ).out;
    const validBlob = (
      await git(
        f.remote,
        ["hash-object", "-w", "--stdin"],
        JSON.stringify(valid.ledger),
      )
    ).out;
    const contaminatedTree = (
      await git(
        f.remote,
        ["mktree"],
        `100644 blob ${validBlob}\tledger.json\n100644 blob ${extraBlob}\tproduct.txt\n`,
      )
    ).out;
    const contaminatedCommit = (
      await git(f.remote, [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@localhost",
        "commit-tree",
        contaminatedTree,
        "-m",
        "Contamination fixture",
      ])
    ).out;
    await run(
      f.remote,
      "update-ref",
      "refs/heads/coordination",
      contaminatedCommit,
    );
    expect((await f.a.inspect()).ok).toBe(false);
    const blob = (await git(f.remote, ["hash-object", "-w", "--stdin"], "{}\n"))
      .out;
    const tree = (
      await git(f.remote, ["mktree"], `100644 blob ${blob}\tledger.json\n`)
    ).out;
    const commit = (
      await git(f.remote, [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@localhost",
        "commit-tree",
        tree,
        "-m",
        "Malformed test ledger",
      ])
    ).out;
    await run(f.remote, "update-ref", "refs/heads/coordination", commit);
    expect((await f.a.inspect()).ok).toBe(false);
    expect((await f.a.execute(claim(f.base))).ok).toBe(false);
  });
});

describe("active ticket limit", () => {
  it("lets a developer claim again once their ticket is in review, but not while one is in progress", async () => {
    const head = "b".repeat(40);
    const facts: GitFacts = {
      integrationHead: head,
      ancestor: () => Promise.resolve(true),
      branchHead: () => Promise.resolve(null),
      definitionVerified: () => Promise.resolve(true),
      changedPaths: () => Promise.resolve([]),
      mergeParents: () => Promise.resolve(null),
    };
    const first = definition("P0-001", [file("a")]);
    const second = definition("P0-002", [file("b")]);
    const claimOf = {
      owner: "alice",
      session: "alice-session",
      claimId: "alice-claim",
      branch: "phase/0-p0-001-test",
      base: head,
      head: "c".repeat(40),
      claimedAt: at,
      resources: first.resources,
    };
    const ledgerWith = (status: string) =>
      ledgerSchema.parse({
        config,
        entries: [
          {
            definition: first,
            status,
            claim: claimOf,
            blocker: null,
            handoff:
              status === "ready for review"
                ? {
                    head: "c".repeat(40),
                    base: head,
                    pr: "https://example.com/pr/1",
                    reviewer: "bob",
                    checks: ["Gate passed"],
                    evidence: "PR open",
                  }
                : null,
            merge: null,
          },
          {
            definition: second,
            status: "pending",
            claim: null,
            blocker: null,
            handoff: null,
            merge: null,
          },
        ],
        history: [],
      });
    const next = operationSchema.parse({
      command: "claim",
      operationId: "claim-second",
      actor: "alice",
      ticket: "P0-002",
      session: "alice-session-2",
      claimId: "alice-claim-2",
      branch: "phase/0-p0-002-test",
      workingHead: head,
    });
    expect((await apply(ledgerWith("in progress"), next, facts, at)).ok).toBe(
      false,
    );
    const claimed = await apply(
      ledgerWith("ready for review"),
      next,
      facts,
      at,
    );
    expect(claimed.ok && claimed.value.ticket).toBe("P0-002");
    // Session and claim IDs stay unique across every claim.
    expect(
      (
        await apply(
          ledgerWith("ready for review"),
          { ...next, operationId: "reuse", session: "alice-session" },
          facts,
          at,
        )
      ).ok,
    ).toBe(false);
  });
});

describe("ledger invariants", () => {
  it("rejects duplicate entries, impossible lifecycle, unknown dependencies and graph cycles", async () => {
    const d = definition("P0-001", [file("a")]);
    const entry = {
      definition: d,
      status: "pending",
      claim: null,
      blocker: null,
      handoff: null,
      merge: null,
    };
    for (const entries of [
      [entry, entry],
      [{ ...entry, status: "merged" }],
      [{ ...entry, status: "in progress" }],
      [{ ...entry, definition: { ...d, dependsOn: ["P0-001"] } }],
    ])
      expect(
        ledgerSchema.safeParse({ config, entries, history: [] }).success,
      ).toBe(false);
    const facts: GitFacts = {
      integrationHead: "a".repeat(40),
      ancestor: () => Promise.resolve(true),
      branchHead: () => Promise.resolve(null),
      definitionVerified: () => Promise.resolve(true),
      changedPaths: () => Promise.resolve([]),
      mergeParents: () => Promise.resolve(null),
    };
    expect((await apply({}, claim("a".repeat(40)), facts, at)).ok).toBe(false);
    expect(digest({ x: 1 })).toHaveLength(64);
  });
});
