import { createHash } from "node:crypto";
import { CODE_RABBIT, requiresHumanReview } from "./review-policy.js";
import {
  ledgerSchema,
  operationSchema,
  type Entry,
  type Ledger,
  type Operation,
  type Resource,
} from "./schema.js";

export class AppError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppError";
  }
}
export type Result<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      error: {
        code: "validation" | "conflict" | "unavailable" | "unknown";
        message: string;
      };
    };
export function failure(
  code: "validation" | "conflict" | "unavailable" | "unknown",
  message: string,
): Result<never> {
  return { ok: false, error: { code, message } };
}
export function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function overlaps(a: Resource, b: Resource): boolean {
  if (a.kind === "exclusive" || b.kind === "exclusive")
    return (
      a.kind === "exclusive" && b.kind === "exclusive" && a.name === b.name
    );
  return (
    a.path === b.path ||
    (a.kind === "directory" && b.path.startsWith(`${a.path}/`)) ||
    (b.kind === "directory" && a.path.startsWith(`${b.path}/`))
  );
}
export interface GitFacts {
  integrationHead: string;
  ancestor: (ancestor: string, descendant: string) => Promise<boolean>;
  branchHead: (branch: string) => Promise<string | null>;
  definitionVerified: (path: string, revision: string) => Promise<boolean>;
  changedPaths: (base: string, head: string) => Promise<string[]>;
  mergeParents: (commit: string) => Promise<string[] | null>;
}
export function ownsPath(resources: Resource[], path: string): boolean {
  return resources.some((r) =>
    r.kind === "file"
      ? r.path === path
      : r.kind === "directory" &&
        (r.path === path || path.startsWith(`${r.path}/`)),
  );
}
export async function apply(
  input: unknown,
  rawOperation: unknown,
  facts: GitFacts,
  at: string,
): Promise<Result<{ ledger: Ledger; ticket: string | null }>> {
  const parsed = ledgerSchema.safeParse(input);
  const opParsed = operationSchema.safeParse(rawOperation);
  if (!parsed.success || !opParsed.success)
    return failure("validation", "Invalid ledger or operation boundary");
  const ledger = structuredClone(parsed.data);
  const op = opParsed.data;
  const existing = ledger.history.find(
    (event) => event.operation.operationId === op.operationId,
  );
  if (existing)
    return existing.digest === digest(op)
      ? { ok: true, value: { ledger, ticket: existing.ticket } }
      : failure(
          "conflict",
          "Operation ID was already used with different input",
        );
  const config = ledger.config;
  if (!config.developers.includes(op.actor))
    return failure("conflict", "Actor is not a confirmed developer");
  const coordinator = op.actor === config.coordinator;
  let selected: string | null = null;
  const eligible = async (
    entry: Entry,
    workingHead: string,
  ): Promise<boolean> => {
    if (entry.status !== "pending" || entry.claim || entry.blocker)
      return false;
    if (
      !(await facts.definitionVerified(
        entry.definition.sourcePath,
        entry.definition.revision,
      ))
    )
      return false;
    if (!(await facts.ancestor(facts.integrationHead, workingHead)))
      return false;
    if (
      entry.definition.contractBaseline &&
      (!(await facts.ancestor(
        entry.definition.contractBaseline,
        facts.integrationHead,
      )) ||
        !(await facts.ancestor(entry.definition.contractBaseline, workingHead)))
    )
      return false;
    for (const id of entry.definition.dependsOn) {
      const dep = ledger.entries.find((e) => e.definition.id === id);
      if (
        !dep?.merge ||
        dep.status !== "merged" ||
        !(await facts.ancestor(dep.merge.commit, facts.integrationHead)) ||
        !(await facts.ancestor(dep.merge.commit, workingHead))
      )
        return false;
    }
    return !ledger.entries.some((other) =>
      other.claim?.resources.some((held) =>
        entry.definition.resources.some((requested) =>
          overlaps(held, requested),
        ),
      ),
    );
  };
  if (op.command === "register") {
    if (!coordinator)
      return failure(
        "conflict",
        "Only the confirmed coordinator may register approved definitions",
      );
    if (new Set(op.definitions.map((d) => d.id)).size !== op.definitions.length)
      return failure(
        "validation",
        "Registration batch contains duplicate ticket IDs",
      );
    for (const definition of op.definitions) {
      if (
        !config.developers.includes(definition.approvedBy) ||
        !(await facts.definitionVerified(
          definition.sourcePath,
          definition.revision,
        ))
      )
        return failure(
          "conflict",
          "Definition approval identity or source revision is not verified",
        );
      const entry = ledger.entries.find(
        (e) => e.definition.id === definition.id,
      );
      if (
        entry &&
        (entry.claim ||
          entry.status !== "pending" ||
          entry.blocker ||
          entry.handoff)
      )
        return failure(
          "conflict",
          "Active or previously implemented definitions cannot be replaced; coordinate an amendment",
        );
      if (entry) entry.definition = definition;
      else
        ledger.entries.push({
          definition,
          status: "pending",
          claim: null,
          blocker: null,
          handoff: null,
          merge: null,
        });
    }
  } else if (op.command === "claim" || op.command === "claim-next") {
    if (
      ledger.entries.some(
        (e) =>
          e.claim?.owner === op.actor ||
          e.claim?.session === op.session ||
          e.claim?.claimId === op.claimId,
      )
    )
      return failure(
        "conflict",
        "Developer, session, or claim ID already has an active ticket",
      );
    if (
      ledger.history.some((event) => {
        const past = event.operation;
        return (
          (past.command === "claim" || past.command === "claim-next") &&
          (past.claimId === op.claimId || past.session === op.session)
        );
      })
    )
      return failure(
        "conflict",
        "Released session and claim IDs cannot be reused; create new identities for explicit handoff",
      );
    const candidates =
      op.command === "claim"
        ? ledger.entries.filter((e) => e.definition.id === op.ticket)
        : [...ledger.entries].sort(
            (a, b) =>
              a.definition.priority - b.definition.priority ||
              a.definition.id.localeCompare(b.definition.id),
          );
    let chosen: Entry | undefined;
    for (const entry of candidates) {
      if (await eligible(entry, op.workingHead)) {
        chosen = entry;
        break;
      }
    }
    if (!chosen)
      return failure(
        "conflict",
        "No eligible ticket: check approval revision, dependencies, baseline, blockers, and resources",
      );
    const phase = String(config.phase);
    const branch =
      op.command === "claim"
        ? op.branch
        : `phase/${phase}-${chosen.definition.id.toLowerCase()}-${op.topic}`;
    if (
      !new RegExp(
        `^phase/${phase}-${chosen.definition.id.toLowerCase()}-[a-z0-9]+(?:-[a-z0-9]+)*$`,
      ).test(branch)
    )
      return failure(
        "validation",
        "Ticket branch does not match phase and ticket",
      );
    chosen.claim = {
      owner: op.actor,
      session: op.session,
      claimId: op.claimId,
      branch,
      base: facts.integrationHead,
      head: null,
      claimedAt: at,
      resources: chosen.definition.resources,
    };
    chosen.status = "in progress";
    selected = chosen.definition.id;
  } else if (op.command === "handoff") {
    const entry = ledger.entries.find((e) => e.definition.id === op.ticket);
    if (
      !coordinator ||
      !entry ||
      entry.status !== op.expectedStatus ||
      entry.claim ||
      !entry.blocker
    )
      return failure(
        "conflict",
        "Explicit pending handoff requires coordinator authority and an existing blocker",
      );
    entry.blocker = null;
    entry.handoff = null;
    selected = entry.definition.id;
  } else if (op.command === "reconcile-external") {
    const entry = ledger.entries.find((e) => e.definition.id === op.ticket);
    if (!coordinator || entry?.status !== op.expectedStatus)
      return failure(
        "conflict",
        "External merge reconciliation requires coordinator authority and the expected unmerged state",
      );
    const review = op.review;
    const parents = await facts.mergeParents(op.mergeCommit);
    const first = parents?.[0];
    if (
      parents?.length !== 2 ||
      first === undefined ||
      parents[1] !== review.head ||
      !config.developers.includes(review.author) ||
      (entry.claim !== null && review.author !== entry.claim.owner) ||
      review.reviewer === review.author ||
      (!config.developers.includes(review.reviewer) &&
        review.reviewer !== CODE_RABBIT) ||
      !(await facts.ancestor(op.mergeCommit, facts.integrationHead))
    )
      return failure(
        "conflict",
        "External reconciliation requires a reachable merge commit of the reviewed head with non-author review",
      );
    const paths = await facts.changedPaths(first, op.mergeCommit);
    if (
      paths.length === 0 ||
      paths.some((p) => !ownsPath(entry.definition.resources, p))
    )
      return failure(
        "conflict",
        "Merged changes exceed approved path ownership",
      );
    if (review.reviewer === CODE_RABBIT) {
      if (!review.automatedApproval || paths.some(requiresHumanReview))
        return failure(
          "conflict",
          "Automated review requires approval evidence and no sensitive paths",
        );
    } else if (review.automatedApproval)
      return failure(
        "validation",
        "Human review must not carry bot approval evidence",
      );
    entry.merge = { commit: op.mergeCommit, review, reconciledAt: at };
    entry.status = "merged";
    entry.claim = null;
    entry.blocker = null;
    selected = entry.definition.id;
  } else {
    const entry = ledger.entries.find((e) => e.definition.id === op.ticket);
    if (
      !entry?.claim ||
      entry.status !== op.expectedStatus ||
      entry.claim.session !== op.session ||
      entry.claim.claimId !== op.claimId ||
      (entry.claim.owner !== op.actor &&
        !(op.command === "reconcile" && coordinator))
    )
      return failure(
        "conflict",
        "Stale session, claim, actor, or expected lifecycle state",
      );
    selected = entry.definition.id;
    if (op.command === "reopen") {
      if (entry.status !== "ready for review")
        return failure(
          "conflict",
          "Only review-stage tickets can reopen; merged work needs a follow-up ticket",
        );
      entry.status = "in progress";
      entry.handoff = null;
    }
    if (op.command === "blocker") {
      if (op.blocker && !config.developers.includes(op.blocker.owner))
        return failure("validation", "Blocker owner must be confirmed");
      entry.blocker = op.blocker;
    }
    if (op.command === "extend") {
      if (op.approvedBy !== config.coordinator)
        return failure(
          "conflict",
          "Reservation extension needs coordinator scope approval",
        );
      if (
        ledger.entries.some(
          (e) =>
            e !== entry &&
            e.claim?.resources.some((held) =>
              op.resources.some((r) => overlaps(held, r)),
            ),
        )
      )
        return failure(
          "conflict",
          "Reservation extension conflicts with an active claim",
        );
      const extended = [...entry.claim.resources, ...op.resources];
      entry.claim.resources = extended;
      entry.definition.resources = extended;
    }
    if (op.command === "status") {
      if (op.status === "ready for review") {
        const h = op.handoff;
        if (
          entry.blocker ||
          !h ||
          (!config.developers.includes(h.reviewer) &&
            h.reviewer !== CODE_RABBIT) ||
          h.reviewer === entry.claim.owner ||
          h.base !== facts.integrationHead ||
          !(await facts.ancestor(h.base, h.head)) ||
          (await facts.branchHead(entry.claim.branch)) !== h.head ||
          !(await eligibleDependencies(entry, ledger, facts, h.head))
        )
          return failure(
            "conflict",
            "Review handoff needs fresh pushed head/base, dependencies, non-author reviewer, PR and checks",
          );
        const paths = await facts.changedPaths(h.base, h.head);
        if (paths.some((p) => !ownsPath(entry.claim?.resources ?? [], p)))
          return failure(
            "conflict",
            "Ticket changes exceed approved path ownership",
          );
        entry.handoff = h;
        entry.claim.head = h.head;
        entry.claim.base = h.base;
      } else {
        if (op.handoff !== null)
          return failure(
            "validation",
            "Revisions must invalidate the previous handoff",
          );
        entry.handoff = null;
      }
      entry.status = op.status;
    }
    if (op.command === "release") {
      const activeClaim = entry.claim;
      const remains =
        op.existingWork ||
        entry.handoff !== null ||
        activeClaim.head !== null ||
        (await facts.branchHead(activeClaim.branch)) !== null;
      if (remains)
        entry.blocker = {
          reason: op.reason,
          owner: op.actor,
          nextAction:
            "Human-approved explicit handoff/disposition required; old session must be stopped",
        };
      entry.claim = null;
      entry.status = "pending";
    }
    if (op.command === "reconcile") {
      const h = entry.handoff;
      const review = op.review;
      if (
        entry.status !== "ready for review" ||
        !entry.claim ||
        !h ||
        review.reviewer === entry.claim.owner ||
        review.author !== entry.claim.owner ||
        (!config.developers.includes(review.reviewer) &&
          review.reviewer !== CODE_RABBIT) ||
        review.head !== h.head ||
        review.pr !== h.pr ||
        !(await facts.ancestor(op.mergeCommit, facts.integrationHead)) ||
        !(await facts.ancestor(review.head, op.mergeCommit))
      )
        return failure(
          "conflict",
          "Merge reconciliation requires reachable merge and final reviewed head with non-author human evidence",
        );
      if (review.reviewer === CODE_RABBIT) {
        if (!review.automatedApproval)
          return failure(
            "conflict",
            "Automated review requires final-head approval within the risk limit and successful checks evidence",
          );
        const paths = await facts.changedPaths(h.base, h.head);
        if (paths.length === 0 || paths.some(requiresHumanReview))
          return failure(
            "conflict",
            "Sensitive or unassessed changes require human review",
          );
      } else if (review.automatedApproval)
        return failure(
          "validation",
          "Human review must not carry bot approval evidence",
        );
      entry.merge = { commit: op.mergeCommit, review, reconciledAt: at };
      entry.status = "merged";
      entry.claim = null;
      entry.blocker = null;
    }
  }
  ledger.history.push({
    operation: op,
    digest: digest(op),
    at,
    ticket: selected,
  });
  const validated = ledgerSchema.safeParse(ledger);
  if (!validated.success)
    return failure(
      "validation",
      "Operation violates ledger graph or lifecycle invariants",
    );
  return { ok: true, value: { ledger: validated.data, ticket: selected } };
}
async function eligibleDependencies(
  entry: Entry,
  ledger: Ledger,
  facts: GitFacts,
  head: string,
): Promise<boolean> {
  if (
    entry.definition.contractBaseline &&
    !(await facts.ancestor(entry.definition.contractBaseline, head))
  )
    return false;
  for (const id of entry.definition.dependsOn) {
    const dep = ledger.entries.find((e) => e.definition.id === id);
    if (
      !dep?.merge ||
      !(await facts.ancestor(dep.merge.commit, facts.integrationHead)) ||
      !(await facts.ancestor(dep.merge.commit, head))
    )
      return false;
  }
  return true;
}
export function operationDigest(op: Operation): string {
  return digest(op);
}
