import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import {
  apply,
  AppError,
  digest,
  failure,
  type GitFacts,
  type Result,
} from "./engine.js";
import {
  ledgerSchema,
  operationSchema,
  shaSchema,
  transportSchema,
  type Ledger,
} from "./schema.js";

export async function git(
  cwd: string,
  args: string[],
  input?: string,
): Promise<{ code: number; out: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, {
      cwd,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let size = 0;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, 60000);
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 16 * 1024 * 1024) child.kill("SIGKILL");
      else out += chunk.toString();
    });
    child.stderr.resume();
    child.on("error", (cause) => {
      clearTimeout(timer);
      reject(new AppError("Git could not be executed", { cause }));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, out: out.trimEnd() });
    });
    child.stdin.end(input);
  });
}
async function required(
  cwd: string,
  args: string[],
  input?: string,
): Promise<string> {
  const result = await git(cwd, args, input);
  if (result.code !== 0)
    throw new AppError(
      "Git operation failed; check remote access and repository configuration",
    );
  return result.out;
}
export async function makeCommit(
  repo: string,
  ledger: Ledger,
  parent?: string,
): Promise<string> {
  const blob = shaSchema.parse(
    await required(
      repo,
      ["hash-object", "-w", "--stdin"],
      `${JSON.stringify(ledger, null, 2)}\n`,
    ),
  );
  const tree = shaSchema.parse(
    await required(repo, ["mktree"], `100644 blob ${blob}\tledger.json\n`),
  );
  return shaSchema.parse(
    await required(repo, [
      "-c",
      "user.name=Coordination tooling",
      "-c",
      "user.email=coordination@localhost",
      "commit-tree",
      tree,
      ...(parent ? ["-p", parent] : []),
      "-m",
      "Update coordination data",
    ]),
  );
}
export interface TransactionHooks {
  beforePush?: (head: string, commit: string) => Promise<void>;
  push?: (repo: string, remote: string, commit: string) => Promise<number>;
}
export class CoordinationClient {
  constructor(
    private readonly productRepo: string,
    private readonly transportInput: unknown,
  ) {}
  private async isolated<T>(
    run: (repo: string, coordination: string, product: string) => Promise<T>,
  ): Promise<T> {
    const transport = transportSchema.parse(this.transportInput);
    const coordination = await required(this.productRepo, [
      "remote",
      "get-url",
      "--push",
      transport.coordinationRemote,
    ]);
    const product = await required(this.productRepo, [
      "remote",
      "get-url",
      transport.productRemote,
    ]);
    const repo = await mkdtemp(join(tmpdir(), "parlot-coordination-"));
    try {
      await required(repo, ["init", "--bare"]);
      await required(repo, ["remote", "add", "ledger", coordination]);
      await required(repo, ["remote", "add", "product", product]);
      return await run(repo, "ledger", "product");
    } finally {
      await rm(repo, { recursive: true, force: true });
    }
  }
  private async snapshot(
    repo: string,
    remote: string,
  ): Promise<{ revision: string; ledger: Ledger }> {
    await required(repo, [
      "fetch",
      "--no-tags",
      remote,
      "+refs/heads/coordination:refs/coordination-snapshot",
    ]);
    const revision = shaSchema.parse(
      await required(repo, ["rev-parse", "refs/coordination-snapshot"]),
    );
    if (
      (await required(repo, ["ls-tree", "--name-only", revision])) !==
      "ledger.json"
    )
      throw new AppError("Coordination branch must contain only ledger.json");
    const raw: unknown = JSON.parse(
      await required(repo, ["show", `${revision}:ledger.json`]),
    );
    return { revision, ledger: ledgerSchema.parse(raw) };
  }
  async inspect(): Promise<Result<{ revision: string; ledger: Ledger }>> {
    try {
      return await this.isolated(async (repo, remote) => {
        const snapshot = await this.snapshot(repo, remote);
        return { ok: true, value: snapshot };
      });
    } catch {
      return failure(
        "unavailable",
        "Cannot validate shared ledger; stop coordination operations",
      );
    }
  }
  async execute(
    raw: unknown,
    hooks: TransactionHooks = {},
  ): Promise<
    Result<{ revision: string; ticket: string | null; operationId: string }>
  > {
    const parsed = operationSchema.safeParse(raw);
    if (
      !parsed.success ||
      !transportSchema.safeParse(this.transportInput).success
    )
      return failure(
        "validation",
        "Invalid operation or transport configuration",
      );
    const operation = parsed.data;
    try {
      return await this.isolated(async (repo, remote, product) => {
        for (let attempt = 0; attempt < 5; attempt++) {
          const snapshot = await this.snapshot(repo, remote);
          const event = snapshot.ledger.history.find(
            (e) => e.operation.operationId === operation.operationId,
          );
          if (event)
            return event.digest === digest(operation)
              ? {
                  ok: true,
                  value: {
                    revision: snapshot.revision,
                    ticket: event.ticket,
                    operationId: operation.operationId,
                  },
                }
              : failure("conflict", "Operation ID is bound to different input");
          await required(repo, [
            "fetch",
            "--no-tags",
            product,
            "+refs/heads/*:refs/product/*",
          ]);
          const integrationHead = shaSchema.parse(
            await required(repo, [
              "rev-parse",
              `refs/product/${snapshot.ledger.config.integrationBranch}`,
            ]),
          );
          const ancestor = async (a: string, b: string): Promise<boolean> => {
            if (
              !shaSchema.safeParse(a).success ||
              !shaSchema.safeParse(b).success
            )
              return false;
            return (
              (await git(repo, ["merge-base", "--is-ancestor", a, b])).code ===
              0
            );
          };
          const facts: GitFacts = {
            integrationHead,
            ancestor,
            branchHead: async (branch) => {
              const result = await git(repo, [
                "rev-parse",
                "--verify",
                `refs/product/${branch}`,
              ]);
              return result.code === 0 ? shaSchema.parse(result.out) : null;
            },
            definitionVerified: async (path, revision) => {
              const result = await git(repo, [
                "rev-parse",
                "--verify",
                `${integrationHead}:${path}`,
              ]);
              if (result.code !== 0) return false;
              const hash = shaSchema.parse(result.out);
              const object = await rawBlob(repo, hash);
              return digestBytes(object) === revision;
            },
            changedPaths: async (base, head) => {
              const output = await required(repo, [
                "diff",
                "--name-only",
                "--no-renames",
                "-z",
                base,
                head,
              ]);
              return z
                .array(z.string())
                .parse(output.split("\0").filter(Boolean));
            },
            mergeParents: async (commit) => {
              if (!shaSchema.safeParse(commit).success) return null;
              const result = await git(repo, [
                "rev-list",
                "--parents",
                "-n",
                "1",
                commit,
              ]);
              if (result.code !== 0) return null;
              const parsed = z
                .array(shaSchema)
                .min(1)
                .safeParse(result.out.split(" "));
              return parsed.success ? parsed.data.slice(1) : null;
            },
          };
          if ("workingHead" in operation) {
            const local = await git(this.productRepo, ["rev-parse", "HEAD"]);
            if (local.code !== 0 || local.out !== operation.workingHead)
              return failure(
                "conflict",
                "workingHead must be the actual isolated checkout HEAD",
              );
            await required(repo, [
              "fetch",
              "--no-tags",
              this.productRepo,
              operation.workingHead,
            ]);
          }
          const changed = await apply(
            snapshot.ledger,
            operation,
            facts,
            new Date().toISOString(),
          );
          if (!changed.ok) return changed;
          const commit = await makeCommit(
            repo,
            changed.value.ledger,
            snapshot.revision,
          );
          await hooks.beforePush?.(snapshot.revision, commit);
          let code: number;
          try {
            code = hooks.push
              ? await hooks.push(repo, remote, commit)
              : (
                  await git(repo, [
                    "push",
                    remote,
                    `${commit}:refs/heads/coordination`,
                  ])
                ).code;
          } catch {
            code = -1;
          }
          if (code === 0)
            return {
              ok: true,
              value: {
                revision: commit,
                ticket: changed.value.ticket,
                operationId: operation.operationId,
              },
            };
          // A rejection and an uncertain response both require a fresh fetch and ID reconciliation.
          // The next loop rebuilds the entire operation, never rebases the losing commit.
        }
        return failure(
          "unknown",
          "Retry limit reached; inspect operationId on the shared ledger before retrying identical input",
        );
      });
    } catch {
      return failure(
        "unknown",
        "Operation outcome unavailable; inspect operationId on a fresh ledger before proceeding or retrying identical input",
      );
    }
  }
}
import { createHash } from "node:crypto";
function digestBytes(value: Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}
async function rawBlob(repo: string, hash: string): Promise<Buffer> {
  // cat-file avoids newline normalization in ticket-definition revision checks.
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["cat-file", "blob", hash], {
      cwd: repo,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const chunks: Buffer[] = [];
    let size = 0;
    const timer = setTimeout(() => child.kill("SIGKILL"), 60000);
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 16 * 1024 * 1024) child.kill("SIGKILL");
      else chunks.push(chunk);
    });
    child.on("error", () => {
      clearTimeout(timer);
      reject(new AppError("Cannot read definition blob"));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new AppError("Cannot read definition blob"));
    });
  });
}
