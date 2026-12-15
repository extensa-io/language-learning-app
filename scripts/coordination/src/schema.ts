import { z } from "zod";

export const TOOL_VERSION = "1.2.0";
/** Ledger config versions this tool reads; 1.2.0 only relaxes rules, so 1.1.0 ledgers stay valid. */
export const SUPPORTED_TOOL_VERSIONS = ["1.1.0", TOOL_VERSION] as const;
export const idSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/);
export const shaSchema = z.string().regex(/^[0-9a-f]{40}$/);
export const ticketIdSchema = z.string().regex(/^P\d+-\d{3}$/);
export const textSchema = z.string().trim().min(1).max(2000);
export const timestampSchema = z.iso.datetime();
export const pathSchema = z
  .string()
  .min(1)
  .max(500)
  .refine(
    (value) =>
      !value.startsWith("/") &&
      !value.endsWith("/") &&
      value
        .split("/")
        .every(
          (part) =>
            part !== "" &&
            part !== "." &&
            part !== ".." &&
            /^[a-zA-Z0-9_.@-]+$/.test(part),
        ),
    "Use normalized repository-relative paths; globs and ambiguous paths are unsupported",
  );
export const resourceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file"), path: pathSchema }),
  z.strictObject({ kind: z.literal("directory"), path: pathSchema }),
  z.strictObject({ kind: z.literal("exclusive"), name: idSchema }),
]);
export type Resource = z.infer<typeof resourceSchema>;
const testableSource = /^(.*)\.(ts|tsx|js|jsx|mjs|cjs)$/;

/**
 * Paths a file reservation covers: the file itself and, for a source file, the test
 * files beside it (`x.ts` covers `x.test.ts` and `x.test.tsx`, and likewise for
 * `x.tsx`, `x.js`, ...). Test files cover only themselves.
 */
export function coveredFiles(path: string): string[] {
  const match = testableSource.exec(path);
  const stem = match?.[1];
  if (stem === undefined || /\.test$/.test(stem)) return [path];
  const ext = match?.[2] ?? "";
  const testExts = [
    ...new Set([ext, ext.endsWith("x") ? ext.slice(0, -1) : `${ext}x`]),
  ];
  return [path, ...testExts.map((e) => `${stem}.test.${e}`)];
}
const inDirectory = (dir: string, path: string): boolean =>
  path === dir || path.startsWith(`${dir}/`);
/**
 * Whether two reservations collide. New claims and extensions use this, including the
 * test files a source file covers. `includeTests: false` is the 1.1.0 plain-path rule,
 * used for whole-ledger invariants so ledgers written before test coverage stay readable.
 */
export function overlaps(
  a: Resource,
  b: Resource,
  { includeTests = true }: { includeTests?: boolean } = {},
): boolean {
  const covered = (path: string) =>
    includeTests ? coveredFiles(path) : [path];
  if (a.kind === "exclusive" || b.kind === "exclusive")
    return (
      a.kind === "exclusive" && b.kind === "exclusive" && a.name === b.name
    );
  if (a.kind === "directory" && b.kind === "directory")
    return inDirectory(a.path, b.path) || inDirectory(b.path, a.path);
  if (a.kind === "directory")
    return covered(b.path).some((p) => inDirectory(a.path, p));
  if (b.kind === "directory")
    return covered(a.path).some((p) => inDirectory(b.path, p));
  const right = covered(b.path);
  return covered(a.path).some((p) => right.includes(p));
}
export const resourcesSchema = z.array(resourceSchema).min(1).max(200);
export const configSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    toolVersion: z.enum(SUPPORTED_TOOL_VERSIONS),
    phase: z.number().int().nonnegative(),
    integrationBranch: z.string().regex(/^phase\/\d+$/),
    developers: z.array(idSchema).min(1).max(100),
    coordinator: idSchema,
    privateRemoteConfirmedBy: idSchema,
    activationApprovedBy: idSchema,
  })
  .superRefine((config, ctx) => {
    if (
      config.integrationBranch !== `phase/${String(config.phase)}` ||
      new Set(config.developers).size !== config.developers.length ||
      ![
        config.coordinator,
        config.privateRemoteConfirmedBy,
        config.activationApprovedBy,
      ].every((id) => config.developers.includes(id))
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Inconsistent phase or confirmed identities",
      });
    }
  });
export type Config = z.infer<typeof configSchema>;
export const transportSchema = z.strictObject({
  coordinationRemote: idSchema,
  productRemote: idSchema,
});
export const definitionSchema = z.strictObject({
  id: ticketIdSchema,
  phase: z.number().int().nonnegative(),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  sourcePath: pathSchema,
  specPath: pathSchema,
  kind: z.enum([
    "contract",
    "implementation",
    "integration",
    "coordination",
    "closeout",
  ]),
  priority: z.number().int().nonnegative(),
  dependsOn: z.array(ticketIdSchema),
  contractBaseline: shaSchema.nullable(),
  resources: resourcesSchema.refine((resources) => {
    const dependencyPaths = resources.filter(
      (r) =>
        r.kind !== "exclusive" &&
        (r.path.endsWith("package.json") ||
          r.path.endsWith("pnpm-lock.yaml") ||
          r.path.endsWith("pnpm-workspace.yaml")),
    );
    return (
      dependencyPaths.length === 0 ||
      resources.some(
        (r) => r.kind === "exclusive" && r.name === "workspace-dependencies",
      )
    );
  }, "Manifest and lockfile changes require workspace-dependencies"),
  approvedBy: idSchema,
  approvalEvidence: textSchema,
  scope: textSchema,
  exclusions: textSchema,
  acceptance: z.array(textSchema).min(1),
});
export type Definition = z.infer<typeof definitionSchema>;
export const statusSchema = z.enum([
  "pending",
  "in progress",
  "ready for review",
  "merged",
]);
export const blockerSchema = z.strictObject({
  reason: textSchema,
  owner: idSchema,
  nextAction: textSchema,
});
export const claimSchema = z.strictObject({
  owner: idSchema,
  session: idSchema,
  claimId: idSchema,
  branch: z.string().regex(/^phase\/\d+-p\d+-\d{3}-[a-z0-9-]+$/),
  base: shaSchema,
  head: shaSchema.nullable(),
  claimedAt: timestampSchema,
  resources: resourcesSchema,
});
export const handoffSchema = z.strictObject({
  head: shaSchema,
  base: shaSchema,
  pr: z.url(),
  reviewer: z.union([idSchema, z.literal("coderabbitai[bot]")]),
  checks: z.array(textSchema).min(1),
  evidence: textSchema,
});
export const automatedApprovalSchema = z.strictObject({
  risk: z.enum(["minimal", "low", "moderate", "high"]),
  checksPassed: z.literal(true),
  blockingFindingsResolved: z.literal(true),
  approvalUrl: z.url(),
});
export const reviewSchema = z.strictObject({
  automatedApproval: automatedApprovalSchema.optional(),
  reviewer: z.union([idSchema, z.literal("coderabbitai[bot]")]),
  author: idSchema,
  head: shaSchema,
  pr: z.url(),
  reviewedAt: timestampSchema,
  evidence: textSchema,
});
export const entrySchema = z.strictObject({
  definition: definitionSchema,
  status: statusSchema,
  claim: claimSchema.nullable(),
  blocker: blockerSchema.nullable(),
  handoff: handoffSchema.nullable(),
  merge: z
    .strictObject({
      commit: shaSchema,
      review: reviewSchema,
      reconciledAt: timestampSchema,
    })
    .nullable(),
});
export type Entry = z.infer<typeof entrySchema>;
const common = { operationId: idSchema, actor: idSchema };
const owned = {
  ...common,
  ticket: ticketIdSchema,
  session: idSchema,
  claimId: idSchema,
  expectedStatus: statusSchema,
};
export const operationSchema = z.discriminatedUnion("command", [
  z.strictObject({
    ...common,
    command: z.literal("register"),
    definitions: z.array(definitionSchema).min(1),
  }),
  z.strictObject({
    ...common,
    command: z.literal("claim"),
    ticket: ticketIdSchema,
    session: idSchema,
    claimId: idSchema,
    branch: z.string(),
    workingHead: shaSchema,
  }),
  z.strictObject({
    ...common,
    command: z.literal("claim-next"),
    session: idSchema,
    claimId: idSchema,
    topic: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    workingHead: shaSchema,
  }),
  z.strictObject({ ...owned, command: z.literal("reopen") }),
  z.strictObject({
    ...owned,
    command: z.literal("blocker"),
    blocker: blockerSchema.nullable(),
  }),
  z.strictObject({
    ...owned,
    command: z.literal("status"),
    status: z.enum(["in progress", "ready for review"]),
    handoff: handoffSchema.nullable(),
  }),
  z.strictObject({
    ...owned,
    command: z.literal("extend"),
    resources: resourcesSchema,
    approvalEvidence: textSchema,
    approvedBy: idSchema,
  }),
  z.strictObject({
    ...owned,
    command: z.literal("release"),
    reason: textSchema,
    existingWork: z.boolean(),
    oldSessionStopped: z.literal(true),
  }),
  z.strictObject({
    ...common,
    command: z.literal("handoff"),
    ticket: ticketIdSchema,
    expectedStatus: z.literal("pending"),
    oldSessionStopped: z.literal(true),
    disposition: textSchema,
  }),
  z.strictObject({
    ...owned,
    command: z.literal("reconcile"),
    mergeCommit: shaSchema,
    review: reviewSchema,
  }),
  z.strictObject({
    ...common,
    command: z.literal("reconcile-external"),
    ticket: ticketIdSchema,
    expectedStatus: z.enum(["pending", "in progress", "ready for review"]),
    expectedClaimId: idSchema.nullable(),
    mergeCommit: shaSchema,
    review: reviewSchema,
  }),
]);
export type Operation = z.infer<typeof operationSchema>;
export const eventSchema = z.strictObject({
  operation: operationSchema,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  at: timestampSchema,
  ticket: ticketIdSchema.nullable(),
});
export const ledgerSchema = z
  .strictObject({
    config: configSchema,
    entries: z.array(entrySchema),
    history: z.array(eventSchema),
  })
  .superRefine((ledger, ctx) => {
    const fail = () => {
      ctx.addIssue({ code: "custom", message: "Ledger invariant violated" });
    };
    if (
      new Set(ledger.entries.map((e) => e.definition.id)).size !==
        ledger.entries.length ||
      new Set(ledger.history.map((e) => e.operation.operationId)).size !==
        ledger.history.length
    )
      fail();
    for (const entry of ledger.entries) {
      if (
        entry.definition.phase !== ledger.config.phase ||
        !entry.definition.id.startsWith(`P${String(ledger.config.phase)}-`)
      )
        fail();
      if (
        entry.definition.dependsOn.includes(entry.definition.id) ||
        new Set(entry.definition.dependsOn).size !==
          entry.definition.dependsOn.length ||
        entry.definition.dependsOn.some(
          (id) => !ledger.entries.some((e) => e.definition.id === id),
        )
      )
        fail();
      if (
        (entry.status === "in progress" ||
          entry.status === "ready for review") !==
        (entry.claim !== null)
      )
        fail();
      if ((entry.status === "merged") !== (entry.merge !== null)) fail();
      if (entry.status === "ready for review" && entry.handoff === null) fail();
      if (
        entry.claim &&
        (!ledger.config.developers.includes(entry.claim.owner) ||
          !entry.claim.branch.startsWith(
            `phase/${String(ledger.config.phase)}-${entry.definition.id.toLowerCase()}-`,
          ) ||
          JSON.stringify(entry.claim.resources) !==
            JSON.stringify(entry.definition.resources))
      )
        fail();
      if (
        entry.merge &&
        ((!ledger.config.developers.includes(entry.merge.review.reviewer) &&
          !(
            entry.merge.review.reviewer === "coderabbitai[bot]" &&
            entry.merge.review.automatedApproval
          )) ||
          entry.merge.review.reviewer === entry.merge.review.author)
      )
        fail();
    }
    const claimed = ledger.entries.filter((e) => e.claim !== null);
    for (let i = 0; i < claimed.length; i++) {
      const a = claimed[i]?.claim;
      if (!a) continue;
      for (const other of claimed.slice(i + 1)) {
        const b = other.claim;
        if (!b) continue;
        if (
          (a.owner === b.owner &&
            claimed[i]?.status === "in progress" &&
            other.status === "in progress") ||
          a.session === b.session ||
          a.claimId === b.claimId ||
          a.resources.some((left) =>
            b.resources.some((right) =>
              overlaps(left, right, { includeTests: false }),
            ),
          )
        )
          fail();
      }
    }
    const visits = new Set<string>();
    const done = new Set<string>();
    const visit = (id: string): boolean => {
      if (visits.has(id)) return false;
      if (done.has(id)) return true;
      visits.add(id);
      const entry = ledger.entries.find((e) => e.definition.id === id);
      if (entry?.definition.dependsOn.some((dep) => !visit(dep))) return false;
      visits.delete(id);
      done.add(id);
      return true;
    };
    if (ledger.entries.some((e) => !visit(e.definition.id))) fail();
  });
export type Ledger = z.infer<typeof ledgerSchema>;
