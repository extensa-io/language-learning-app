import type { UserListResponse, UserSummary } from "../admin.ts";
import type { AiTestResult } from "../ai.ts";
import type { ApiKeyListResponse, ApiKeySummary } from "../apiKeys.ts";
import type { MeResponse, SessionUser } from "../auth.ts";
import type {
  ArticleCreate,
  ArticleDetail,
  ArticleListResponse,
} from "../articles.ts";
import type {
  EnrollmentCreate,
  EnrollmentListResponse,
} from "../enrollments.ts";
import type { ApiError } from "../errors.ts";
import type { HealthResponse } from "../health.ts";
import type { LanguageListResponse } from "../languages.ts";
import type {
  LemmatizeRequest,
  LemmatizeResponse,
  LemmatizerHealthResponse,
} from "../lemmatizer.ts";
import type { ProgressSummary } from "../progress.ts";
import type { ReviewAnswer, ReviewQueue, ReviewResult } from "../reviews.ts";
import type { LearnItem, WordLookup } from "../words.ts";

// Valid payloads, typed against the contracts and verified by fixtures.test.ts.

export const healthOk = {
  status: "ok",
  version: "9e5064f",
  db: "ok",
} as const satisfies HealthResponse;

export const healthDbDown = {
  status: "ok",
  version: "9e5064f",
  db: "down",
} as const satisfies HealthResponse;

export const lemmatizerHealthOk = {
  status: "ok",
} as const satisfies LemmatizerHealthResponse;

export const apiErrorNotFound = {
  code: "not_found",
  message: "Not found.",
} as const satisfies ApiError;

export const apiErrorInternal = {
  code: "internal_error",
  message: "Something went wrong.",
} as const satisfies ApiError;

// Phase 1 accounts: one admin and two learners. learnerA uses the shared key,
// learnerB brings an OpenAI key.

export const adminUser = {
  id: "665f1c2ab3d4e5f6a7b8c901",
  email: "admin@parlot.test",
  displayName: "Ada Admin",
  role: "admin",
  status: "active",
  sharedKeyEnabled: false,
} as const satisfies UserSummary;

export const learnerA = {
  id: "665f1c2ab3d4e5f6a7b8c902",
  email: "lea@parlot.test",
  displayName: "Léa Learner",
  role: "learner",
  status: "active",
  sharedKeyEnabled: true,
} as const satisfies UserSummary;

export const learnerB = {
  id: "665f1c2ab3d4e5f6a7b8c903",
  email: "bruno@parlot.test",
  displayName: "Bruno Learner",
  role: "learner",
  status: "active",
  sharedKeyEnabled: false,
} as const satisfies UserSummary;

export const learnerDisabled = {
  ...learnerB,
  status: "disabled",
} as const satisfies UserSummary;

export const userList = {
  users: [adminUser, learnerB, learnerA],
} as const satisfies UserListResponse;

const toSessionUser = ({
  id,
  email,
  displayName,
  role,
}: UserSummary): SessionUser => ({ id, email, displayName, role });

export const meAdmin = {
  user: toSessionUser(adminUser),
  ai: { source: "none" },
} as const satisfies MeResponse;

export const meLearnerShared = {
  user: toSessionUser(learnerA),
  ai: { source: "shared" },
} as const satisfies MeResponse;

export const meLearnerByok = {
  user: toSessionUser(learnerB),
  ai: { source: "byok" },
} as const satisfies MeResponse;

export const apiKeyOpenAi = {
  provider: "openai",
  last4: "x9Qz",
  createdAt: "2026-12-14T09:30:00.000Z",
} as const satisfies ApiKeySummary;

export const apiKeyListLearnerB = {
  keys: [apiKeyOpenAi],
} as const satisfies ApiKeyListResponse;

export const apiKeyListEmpty = {
  keys: [],
} as const satisfies ApiKeyListResponse;

export const aiTestByok = {
  ok: true,
  source: "byok",
  provider: "openai",
  model: "gpt-5-mini",
  latencyMs: 812,
} as const satisfies AiTestResult;

export const aiTestShared = {
  ok: true,
  source: "shared",
  provider: "bedrock",
  model: "amazon.nova-micro-v1:0",
  latencyMs: 640,
} as const satisfies AiTestResult;

export const apiErrorNeedsApiKey = {
  code: "needs_api_key",
  message: "Add an API key in Settings to use AI features.",
} as const satisfies ApiError;

export const apiErrorProviderError = {
  code: "provider_error",
  message: "The AI provider could not complete the request. Try again.",
} as const satisfies ApiError;

export const apiErrorUnauthenticated = {
  code: "unauthenticated",
  message: "Email or password is incorrect.",
} as const satisfies ApiError;

export const apiErrorRateLimited = {
  code: "rate_limited",
  message: "Too many attempts. Wait a minute and try again.",
} as const satisfies ApiError;

export const apiErrorForbidden = {
  code: "forbidden",
  message: "You do not have access to this.",
} as const satisfies ApiError;

export const apiErrorConflict = {
  code: "conflict",
  message: "A user with this email already exists.",
} as const satisfies ApiError;

export const apiErrorValidation = {
  code: "validation_error",
  message: "Check the highlighted fields.",
} as const satisfies ApiError;

// Phase 2: Spanish (es-ES) learning flow for learnerA. Ids are fixed so MSW
// handlers and component tests can refer to them.

export const languageList = {
  languages: [{ code: "es-ES", name: "Spanish", nativeName: "Español" }],
} as const satisfies LanguageListResponse;

export const enrollmentCreateSpanishB1 = {
  language: "es-ES",
  level: "B1",
} as const satisfies EnrollmentCreate;

export const enrollmentListSpanishB1 = {
  enrollments: [
    {
      language: "es-ES",
      level: "B1",
      path: "reader",
      placementCompletedAt: null,
    },
  ],
} as const satisfies EnrollmentListResponse;

export const enrollmentListEmpty = {
  enrollments: [],
} as const satisfies EnrollmentListResponse;

export const lexemeIdTener = "665f1c2ab3d4e5f6a7b8d001";
export const lexemeIdCasa = "665f1c2ab3d4e5f6a7b8d002";
export const lexemeIdCorrer = "665f1c2ab3d4e5f6a7b8d003";
export const itemIdCasa = "665f1c2ab3d4e5f6a7b8e002";
export const itemIdCorrer = "665f1c2ab3d4e5f6a7b8e003";

// Two due cards (the second has no gloss) followed by a new card, in queue order.
export const reviewQueue = {
  cards: [
    {
      itemId: itemIdCasa,
      lexemeId: lexemeIdCasa,
      lemma: "casa",
      pos: "NOUN",
      gloss: "house, home",
      isNew: false,
    },
    {
      itemId: itemIdCorrer,
      lexemeId: lexemeIdCorrer,
      lemma: "correr",
      pos: "VERB",
      gloss: null,
      isNew: false,
    },
    {
      itemId: null,
      lexemeId: lexemeIdTener,
      lemma: "tener",
      pos: "VERB",
      gloss: "to have",
      isNew: true,
    },
  ],
} as const satisfies ReviewQueue;

export const reviewQueueEmpty = { cards: [] } as const satisfies ReviewQueue;

export const reviewAnswerExisting = {
  itemId: itemIdCasa,
  rating: "good",
  latencyMs: 2300,
} as const satisfies ReviewAnswer;

export const reviewAnswerNew = {
  lexemeId: lexemeIdTener,
  rating: "easy",
  latencyMs: 1500,
} as const satisfies ReviewAnswer;

export const reviewResult = {
  itemId: itemIdCasa,
  due: "2026-12-18T09:30:00.000Z",
} as const satisfies ReviewResult;

export const progressSummary = {
  counts: { learning: 14, known: 96 },
  dueToday: 6,
  estimatedKnownWords: 1480,
  reviewsLast7Days: [
    { day: "2026-12-09", count: 12 },
    { day: "2026-12-10", count: 0 },
    { day: "2026-12-11", count: 20 },
    { day: "2026-12-12", count: 18 },
    { day: "2026-12-13", count: 0 },
    { day: "2026-12-14", count: 9 },
    { day: "2026-12-15", count: 15 },
  ],
} as const satisfies ProgressSummary;

export const progressSummaryEmpty = {
  counts: { learning: 0, known: 0 },
  dueToday: 0,
  estimatedKnownWords: 0,
  reviewsLast7Days: [
    { day: "2026-12-09", count: 0 },
    { day: "2026-12-10", count: 0 },
    { day: "2026-12-11", count: 0 },
    { day: "2026-12-12", count: 0 },
    { day: "2026-12-13", count: 0 },
    { day: "2026-12-14", count: 0 },
    { day: "2026-12-15", count: 0 },
  ],
} as const satisfies ProgressSummary;

export const articleIdParque = "665f1c2ab3d4e5f6a7b8f001";

// Every token status appears: known (casa), learning (correr), unknown with a
// lexeme (tener), unknown without one (parque), ignored (Marta). Known ratio is
// known over non-ignored tokens: 5 of 8.
export const articleText =
  "Tuvimos una casa. Corremos por el parque con Marta.";

export const articleCreateText = {
  kind: "text",
  title: "Un día en el parque",
  text: articleText.repeat(5),
} as const satisfies ArticleCreate;

export const articleDetail = {
  id: articleIdParque,
  title: "Un día en el parque",
  text: articleText,
  tokens: [
    {
      start: 0,
      end: 7,
      lemma: "tener",
      pos: "VERB",
      lexemeId: lexemeIdTener,
      status: "unknown",
    },
    {
      start: 8,
      end: 11,
      lemma: "uno",
      pos: "DET",
      lexemeId: "665f1c2ab3d4e5f6a7b8d005",
      status: "known",
    },
    {
      start: 12,
      end: 16,
      lemma: "casa",
      pos: "NOUN",
      lexemeId: lexemeIdCasa,
      status: "known",
    },
    {
      start: 18,
      end: 26,
      lemma: "correr",
      pos: "VERB",
      lexemeId: lexemeIdCorrer,
      status: "learning",
    },
    {
      start: 27,
      end: 30,
      lemma: "por",
      pos: "ADP",
      lexemeId: "665f1c2ab3d4e5f6a7b8d006",
      status: "known",
    },
    {
      start: 31,
      end: 33,
      lemma: "el",
      pos: "DET",
      lexemeId: "665f1c2ab3d4e5f6a7b8d007",
      status: "known",
    },
    {
      start: 34,
      end: 40,
      lemma: "parque",
      pos: "NOUN",
      lexemeId: null,
      status: "unknown",
    },
    {
      start: 41,
      end: 44,
      lemma: "con",
      pos: "ADP",
      lexemeId: "665f1c2ab3d4e5f6a7b8d008",
      status: "known",
    },
    {
      start: 45,
      end: 50,
      lemma: "Marta",
      pos: "PROPN",
      lexemeId: null,
      status: "ignored",
    },
  ],
  knownRatio: 0.625,
} as const satisfies ArticleDetail;

export const articleList = {
  articles: [
    {
      id: articleIdParque,
      title: "Un día en el parque",
      source: "text",
      knownRatio: 0.625,
      newLemmaCount: 2,
      wordCount: 9,
      createdAt: "2026-12-15T10:00:00.000Z",
    },
  ],
} as const satisfies ArticleListResponse;

export const articleListEmpty = {
  articles: [],
} as const satisfies ArticleListResponse;

export const wordLookupTener = {
  lexemeId: lexemeIdTener,
  lemma: "tener",
  pos: "VERB",
  gloss: "to have",
  status: "unknown",
} as const satisfies WordLookup;

export const wordLookupNoGloss = {
  lexemeId: lexemeIdCorrer,
  lemma: "correr",
  pos: "VERB",
  gloss: null,
  status: "learning",
} as const satisfies WordLookup;

export const learnItemTener = {
  itemId: "665f1c2ab3d4e5f6a7b8e001",
  lexemeId: lexemeIdTener,
  status: "learning",
} as const satisfies LearnItem;

export const lemmatizeRequestSpanish = {
  language: "es-ES",
  text: "Tuvimos una casa.",
} as const satisfies LemmatizeRequest;

export const lemmatizeResponseSpanish = {
  tokens: [
    {
      text: "Tuvimos",
      lemma: "tener",
      pos: "VERB",
      start: 0,
      end: 7,
      isAlpha: true,
      isPunct: false,
    },
    {
      text: "una",
      lemma: "uno",
      pos: "DET",
      start: 8,
      end: 11,
      isAlpha: true,
      isPunct: false,
    },
    {
      text: "casa",
      lemma: "casa",
      pos: "NOUN",
      start: 12,
      end: 16,
      isAlpha: true,
      isPunct: false,
    },
    {
      text: ".",
      lemma: ".",
      pos: "PUNCT",
      start: 16,
      end: 17,
      isAlpha: false,
      isPunct: true,
    },
  ],
  sentences: [{ start: 0, end: 17 }],
} as const satisfies LemmatizeResponse;

export const apiErrorNotEnrolled = {
  code: "not_found",
  message: "You are not enrolled in this language.",
} as const satisfies ApiError;

export const apiErrorArticleTooShort = {
  code: "validation_error",
  message: "Paste at least 200 characters of text.",
} as const satisfies ApiError;

export const apiErrorAnalysisUnavailable = {
  code: "provider_error",
  message: "The article could not be analyzed right now. Try again.",
} as const satisfies ApiError;

// Payloads that must fail validation, for client error-path tests.

export const healthInvalidDbValue: unknown = {
  status: "ok",
  version: "9e5064f",
  db: "maybe",
};

export const healthInvalidMissingVersion: unknown = { status: "ok", db: "ok" };

export const healthInvalidNotJsonObject: unknown = "<html>Bad gateway</html>";

export const userSummaryInvalidRole: unknown = { ...learnerA, role: "owner" };

export const meResponseInvalidAiSource: unknown = {
  user: toSessionUser(learnerA),
  ai: { source: "free" },
};

export const apiKeySummaryInvalidLast4: unknown = {
  ...apiKeyOpenAi,
  last4: "sk-proj-x9Qz",
};

export const aiTestInvalidSourceProvider: unknown = {
  ...aiTestShared,
  provider: "openai",
};

export const reviewCardInvalidNewWithItem: unknown = {
  ...reviewQueue.cards[0],
  isNew: true,
};

export const reviewAnswerInvalidBothIds: unknown = {
  ...reviewAnswerExisting,
  lexemeId: lexemeIdCasa,
};

export const articleTokenInvalidStatus: unknown = {
  ...articleDetail.tokens[0],
  status: "mastered",
};

export const progressInvalidSixDays: unknown = {
  ...progressSummary,
  reviewsLast7Days: progressSummary.reviewsLast7Days.slice(1),
};

export const enrollmentInvalidLevel: unknown = {
  language: "es-ES",
  level: "C2",
};
