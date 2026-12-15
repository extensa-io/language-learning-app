import { MongoServerError, ObjectId, type Db } from "mongodb";
import {
  defaultDailyNewLimit,
  enrollmentDocumentSchema,
  enrollmentsCollection,
  type EnrollmentDocument,
} from "../schemas/enrollments.ts";

export type NewEnrollment = Pick<
  EnrollmentDocument,
  "language" | "level" | "path" | "baselineRank"
>;

export type CreateEnrollmentResult =
  | { readonly ok: true; readonly value: EnrollmentDocument }
  | { readonly ok: false; readonly error: "conflict" };

const duplicateKeyCode = 11000;

const parseEnrollment = (doc: unknown): EnrollmentDocument =>
  enrollmentDocumentSchema.parse(doc);

/**
 * The user-owned `enrollments` collection. Every function takes the owner's id
 * first, taken from the verified session, and filters on it.
 */
export const createEnrollmentsRepository = (db: Db) => {
  const enrollments = db.collection(enrollmentsCollection);

  return {
    /** Enrolls the user; a second enrollment in the same language is a `conflict`. */
    create: async (
      userId: ObjectId,
      input: NewEnrollment,
    ): Promise<CreateEnrollmentResult> => {
      const now = new Date();
      const enrollment = parseEnrollment({
        _id: new ObjectId(),
        userId,
        language: input.language,
        level: input.level,
        path: input.path,
        baselineRank: input.baselineRank,
        dailyNewLimit: defaultDailyNewLimit,
        placementCompletedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      try {
        await enrollments.insertOne({ ...enrollment });
      } catch (error) {
        if (
          error instanceof MongoServerError &&
          error.code === duplicateKeyCode
        )
          return { ok: false, error: "conflict" };
        throw error;
      }
      return { ok: true, value: enrollment };
    },

    find: async (
      userId: ObjectId,
      language: string,
    ): Promise<EnrollmentDocument | null> => {
      const doc = await enrollments.findOne({ userId, language });
      return doc === null ? null : parseEnrollment(doc);
    },

    /** The user's enrollments, sorted by language. */
    list: async (userId: ObjectId): Promise<EnrollmentDocument[]> => {
      const docs = await enrollments
        .find({ userId })
        .sort({ language: 1 })
        .toArray();
      return docs.map(parseEnrollment);
    },
  };
};

export type EnrollmentsRepository = ReturnType<
  typeof createEnrollmentsRepository
>;
