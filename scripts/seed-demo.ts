import {
  closeClients,
  createArticleAnalysesRepository,
  createArticlesRepository,
  getClient,
  type FsrsCard,
} from "../packages/db/src/index.ts";
import {
  parseSeedDemoEnv,
  seedDemoLearner,
} from "../packages/db/src/seedDemo.ts";
import { applyRating, newCard } from "../packages/engine/src/index.ts";
import { hashPassword } from "../apps/server/src/auth/password.ts";
import {
  canShowPassword,
  generatePassword,
} from "../apps/server/src/auth/seed.ts";
import { ingestText } from "../apps/server/src/learn/articles/ingest.ts";
import { engineCard } from "../apps/server/src/learn/reviews/cards.ts";
import { createLemmatizerClient } from "../apps/server/src/lib/lemmatizer.ts";

const env = parseSeedDemoEnv(process.env);
if (!env.ok) {
  console.error(
    `seed:demo: missing or invalid environment variables: ${env.error.join(", ")}`,
  );
  process.exit(1);
}

// Checked before anything is written: a new learner's password is printed once.
if (!canShowPassword(process.stdout)) {
  console.error(
    "seed:demo: run this in an interactive terminal; a new demo learner's password is printed once and must not go to a pipe, file or log",
  );
  process.exit(1);
}

const db = getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB);
const lemmatizer = createLemmatizerClient({
  url: env.value.LEMMATIZER_URL,
  token: env.value.LEMMATIZER_TOKEN,
});
const articles = createArticlesRepository(db);
const articleAnalyses = createArticleAnalysesRepository(db);
const password = generatePassword();

try {
  const result = await seedDemoLearner(db, {
    hashPassword: () => hashPassword(password),
    // Shown as soon as the account exists, so a later failure (for example an
    // unreachable lemmatizer) cannot leave a learner whose password nobody saw.
    // Printed once, to the operator's terminal only; never stored or logged.
    onLearnerCreated: () => {
      console.log(`seed:demo: password (shown once): ${password}`);
    },
    ingestArticle: async (userId, article) => {
      const stored = await ingestText(
        { articles, articleAnalyses, lemmatizer },
        userId,
        article,
      );
      if (!stored.ok)
        throw new Error(
          `seed:demo: could not analyze "${article.title}" (${stored.error.code}); check LEMMATIZER_URL`,
        );
    },
    newCard: (now): FsrsCard => newCard(now),
    applyRating: (card, rating, now): FsrsCard =>
      applyRating(engineCard(card), rating, now),
  });
  console.log(
    `seed:demo: ${result.email}: learner ${result.learnerCreated ? "created" : "existed"}, enrollment ${result.enrollmentCreated ? "created" : "existed"}, ${String(result.itemsCreated)} items created, ${String(result.reviewsWritten)} review events written`,
  );
  if (result.missingLexemes.length > 0)
    console.log(
      `seed:demo: not in the lexicon (run lexicon:import first): ${result.missingLexemes.join(", ")}`,
    );
} finally {
  await closeClients();
}
