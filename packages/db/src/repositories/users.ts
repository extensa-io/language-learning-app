import { MongoServerError, ObjectId, type Db } from "mongodb";
import {
  userDocumentSchema,
  usersCollection,
  type UserDocument,
} from "../schemas/users.ts";

export type NewUser = Pick<
  UserDocument,
  "email" | "displayName" | "passwordHash" | "role"
> & {
  /** Shared AI access; `false` when omitted. */
  readonly sharedKeyEnabled?: boolean;
};

/** Admin-editable account fields. Omitted fields are left unchanged. */
export type AccountChanges = {
  readonly status?: UserDocument["status"];
  readonly role?: UserDocument["role"];
  readonly sharedKeyEnabled?: boolean;
};

export type CreateUserResult =
  | { readonly ok: true; readonly value: UserDocument }
  | { readonly ok: false; readonly error: "conflict" };

const duplicateKeyCode = 11000;

const parseUser = (doc: unknown): UserDocument => userDocumentSchema.parse(doc);

/**
 * The `users` account collection. Lookups by id take the id from a verified
 * session; documents are validated before they leave the repository.
 */
export const createUsersRepository = (db: Db) => {
  const users = db.collection(usersCollection);

  return {
    findById: async (id: ObjectId): Promise<UserDocument | null> => {
      const doc = await users.findOne({ _id: id });
      return doc === null ? null : parseUser(doc);
    },

    findByEmail: async (email: string): Promise<UserDocument | null> => {
      const doc = await users.findOne({ email: email.toLowerCase() });
      return doc === null ? null : parseUser(doc);
    },

    /**
     * Creates an active user, with shared AI access only when `sharedKeyEnabled`
     * is `true` (default `false`). A taken email is a `conflict`.
     */
    create: async (input: NewUser): Promise<CreateUserResult> => {
      const user = parseUser({
        _id: new ObjectId(),
        email: input.email.toLowerCase(),
        displayName: input.displayName,
        passwordHash: input.passwordHash,
        role: input.role,
        status: "active",
        tokenVersion: 0,
        sharedKeyEnabled: input.sharedKeyEnabled ?? false,
        createdAt: new Date(),
      });
      try {
        await users.insertOne({ ...user });
      } catch (error) {
        if (
          error instanceof MongoServerError &&
          error.code === duplicateKeyCode
        ) {
          return { ok: false, error: "conflict" };
        }
        throw error;
      }
      return { ok: true, value: user };
    },

    /** Every user, sorted by email. Account collection; admin callers only. */
    list: async (): Promise<UserDocument[]> => {
      const docs = await users.find({}).sort({ email: 1 }).toArray();
      return docs.map(parseUser);
    },

    /**
     * Applies admin account changes in one atomic update. `tokenVersion` is
     * incremented only when `status` or `role` actually changes, which ends every
     * existing session of that user. Returns `null` for an unknown id.
     */
    updateAccount: async (
      id: ObjectId,
      changes: AccountChanges,
    ): Promise<UserDocument | null> => {
      const next = {
        status:
          changes.status === undefined
            ? "$status"
            : { $literal: changes.status },
        role: changes.role === undefined ? "$role" : { $literal: changes.role },
        sharedKeyEnabled:
          changes.sharedKeyEnabled === undefined
            ? "$sharedKeyEnabled"
            : { $literal: changes.sharedKeyEnabled },
      };
      const doc = await users.findOneAndUpdate(
        { _id: id },
        [
          {
            $set: {
              tokenVersion: {
                $cond: [
                  {
                    $or: [
                      { $ne: ["$status", next.status] },
                      { $ne: ["$role", next.role] },
                    ],
                  },
                  { $add: ["$tokenVersion", 1] },
                  "$tokenVersion",
                ],
              },
            },
          },
          { $set: next },
        ],
        { returnDocument: "after" },
      );
      return doc === null ? null : parseUser(doc);
    },

    updateDisplayName: async (
      id: ObjectId,
      displayName: string,
    ): Promise<UserDocument | null> => {
      const doc = await users.findOneAndUpdate(
        { _id: id },
        { $set: { displayName } },
        { returnDocument: "after" },
      );
      return doc === null ? null : parseUser(doc);
    },
  };
};

export type UsersRepository = ReturnType<typeof createUsersRepository>;
