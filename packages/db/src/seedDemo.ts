import type { Db, ObjectId } from "mongodb";
import { z } from "zod";
import { parseDataEnv, type DataEnv } from "./dataEnv.ts";
import { createEnrollmentsRepository } from "./repositories/enrollments.ts";
import { createLearnerItemsRepository } from "./repositories/learnerItems.ts";
import { createLexemesRepository } from "./repositories/lexemes.ts";
import { createReviewsRepository } from "./repositories/reviews.ts";
import { createUsersRepository } from "./repositories/users.ts";
import type { FsrsCard, LearnerItemSource } from "./schemas/learnerItems.ts";
import type { PosValue, RatingValue } from "./schemas/values.ts";

export const demoLearnerEmail = "demo.reader@parlot.app";

const lemmatizerEnvSchema = z.object({
  LEMMATIZER_URL: z.url(),
  LEMMATIZER_TOKEN: z.string().min(16),
});

export type SeedDemoEnv = DataEnv & z.infer<typeof lemmatizerEnvSchema>;

/** Environment for `seed:demo`. Failures name variables, never values. */
export const parseSeedDemoEnv = (
  source: Record<string, string | undefined>,
):
  | { readonly ok: true; readonly value: SeedDemoEnv }
  | { readonly ok: false; readonly error: readonly string[] } => {
  const data = parseDataEnv(source);
  const lemmatizer = lemmatizerEnvSchema.safeParse(source);
  if (data.ok && lemmatizer.success)
    return { ok: true, value: { ...data.value, ...lemmatizer.data } };
  return {
    ok: false,
    error: [
      ...(data.ok ? [] : data.error),
      ...(lemmatizer.success
        ? []
        : [
            ...new Set(
              lemmatizer.error.issues.map((issue) => String(issue.path[0])),
            ),
          ]),
    ],
  };
};
export const demoLanguage = "es-ES";

/** Texts written for the project; never copied from published articles. */
export const demoArticles: readonly { title: string; text: string }[] = [
  {
    title: "Una mañana en el mercado",
    text: "Los sábados, Elena se levanta temprano y baja al mercado del barrio antes de que lleguen las prisas. A esa hora los puestos todavía huelen a pan recién hecho y a fruta fría. El frutero la saluda por su nombre y le guarda las mandarinas más dulces, porque sabe que ella siempre vuelve. Elena compra tomates maduros, una docena de huevos y un trozo de queso curado que corta una señora muy seria con un cuchillo enorme. Después se sienta en la barra de un pequeño bar, pide un café con leche y escucha las conversaciones de los vecinos: el precio de las cerezas, la lluvia que no llega, la obra interminable de la plaza. Cuando sale, la calle ya está llena de carritos y de niños con prisa. Elena camina despacio hacia casa, con la bolsa pesada y la sensación tranquila de que el fin de semana acaba de empezar de verdad.",
  },
  {
    title: "El tren de la costa",
    text: "Marcos tenía que llegar a Valencia antes del mediodía, así que eligió el tren de la costa en lugar del autobús. El vagón iba casi vacío y pudo sentarse junto a la ventanilla, con la maleta a sus pies. Durante la primera hora el paisaje fue una sucesión de huertos, naranjos y pueblos blancos que aparecían y desaparecían entre los túneles. Una revisora amable le pidió el billete y le recomendó bajar la persiana, porque el sol de la tarde calentaba mucho en ese lado. Marcos prefirió mirar el mar, que de repente surgió a la izquierda, inmenso y brillante. Pensó en la entrevista de trabajo que le esperaba y repasó mentalmente las respuestas que había preparado. Al llegar a la estación, el andén estaba lleno de viajeros y de ruido. Respiró hondo, comprobó la dirección en el móvil y salió a la calle decidido, convencido de que el viaje le había devuelto la calma que necesitaba.",
  },
  {
    title: "Fiestas del barrio",
    text: "Cada septiembre, las fiestas transforman el barrio durante una semana entera. Los vecinos cuelgan banderines de colores entre los balcones y la asociación organiza un programa que siempre promete más de lo que puede cumplir. Hay concursos de tortillas, partidos de fútbol en la plaza y un baile al aire libre que empieza tarde y termina todavía más tarde. Este año, Lucía se ofreció como voluntaria para ayudar en la caseta de las bebidas. Al principio le pareció un trabajo agotador, pero pronto descubrió que era el mejor lugar para conocer a la gente. Charló con una pareja de jubilados que llevaban cuarenta años en la misma calle, con unos estudiantes recién llegados y con el panadero, que le contó anécdotas de las fiestas de su infancia. La última noche, cuando estallaron los fuegos artificiales sobre los tejados, Lucía sintió que por fin formaba parte del barrio, y no solo que vivía en él.",
  },
];

type DemoReview = { readonly daysAgo: number; readonly rating: RatingValue };

type DemoItem = {
  readonly lemma: string;
  readonly pos: PosValue;
  readonly source: LearnerItemSource;
  /** Oldest first; each answer is applied by the FSRS engine. */
  readonly reviews: readonly DemoReview[];
};

const steady: readonly DemoReview[] = [
  { daysAgo: 5, rating: "good" },
  { daysAgo: 4, rating: "good" },
  { daysAgo: 1, rating: "easy" },
];
const lapsed: readonly DemoReview[] = [
  { daysAgo: 5, rating: "good" },
  { daysAgo: 3, rating: "again" },
  { daysAgo: 2, rating: "hard" },
];
const fresh: readonly DemoReview[] = [{ daysAgo: 0, rating: "good" }];

/** Words from the demo articles, ranked above the B1 baseline in the Spanish lexicon. */
export const demoItems: readonly DemoItem[] = [
  { lemma: "queso", pos: "NOUN", source: "article", reviews: steady },
  { lemma: "fruta", pos: "NOUN", source: "review", reviews: steady },
  { lemma: "billete", pos: "NOUN", source: "review", reviews: steady },
  { lemma: "paisaje", pos: "NOUN", source: "review", reviews: steady },
  { lemma: "maleta", pos: "NOUN", source: "article", reviews: steady },
  { lemma: "amable", pos: "ADJ", source: "review", reviews: steady },
  { lemma: "cuchillo", pos: "NOUN", source: "review", reviews: lapsed },
  { lemma: "devolver", pos: "VERB", source: "review", reviews: lapsed },
  { lemma: "comprobar", pos: "VERB", source: "review", reviews: lapsed },
  { lemma: "prisa", pos: "NOUN", source: "review", reviews: fresh },
  { lemma: "respirar", pos: "VERB", source: "review", reviews: fresh },
  { lemma: "tomate", pos: "NOUN", source: "article", reviews: [] },
];

export type SeedDemoDeps = {
  /** Hashes the generated password; called only when the learner is created. */
  readonly hashPassword: () => Promise<string>;
  /**
   * Called once, right after the learner is created and before any step that can
   * fail, so the caller can show the generated password even if a later step
   * throws. Never called for an existing learner.
   */
  readonly onLearnerCreated?: () => void;
  /** Stores pasted text for the learner through the app's ingestion. */
  readonly ingestArticle: (
    userId: ObjectId,
    article: { language: string; title: string; text: string },
  ) => Promise<void>;
  readonly newCard: (now: Date) => FsrsCard;
  readonly applyRating: (
    card: FsrsCard,
    rating: RatingValue,
    now: Date,
  ) => FsrsCard;
  readonly now?: () => Date;
};

export type SeedDemoResult = {
  readonly email: string;
  readonly learnerCreated: boolean;
  readonly enrollmentCreated: boolean;
  readonly itemsCreated: number;
  readonly reviewsWritten: number;
  /** Demo words missing from the target lexicon (nothing is created for them). */
  readonly missingLexemes: readonly string[];
};

const dayMs = 24 * 60 * 60 * 1000;

/**
 * Creates the Spanish reader-path demo learner and whatever of their data is
 * missing: the B1 enrollment, three articles written for the project, learner
 * items with review history over the last six days. Touches no other user, and
 * a second run creates nothing.
 */
export const seedDemoLearner = async (
  db: Db,
  deps: SeedDemoDeps,
): Promise<SeedDemoResult> => {
  const now = (deps.now ?? (() => new Date()))();
  const users = createUsersRepository(db);
  const enrollments = createEnrollmentsRepository(db);
  const lexemes = createLexemesRepository(db);
  const items = createLearnerItemsRepository(db);
  const reviews = createReviewsRepository(db);

  let learner = await users.findByEmail(demoLearnerEmail);
  const learnerCreated = learner === null;
  if (learner === null) {
    const created = await users.create({
      email: demoLearnerEmail,
      displayName: "Demo Reader",
      passwordHash: await deps.hashPassword(),
      role: "learner",
      sharedKeyEnabled: true,
    });
    if (!created.ok) throw new Error("seed:demo could not create the learner");
    learner = created.value;
    deps.onLearnerCreated?.();
  }
  const userId = learner._id;

  const enrollment = await enrollments.create(userId, {
    language: demoLanguage,
    level: "B1",
    path: "reader",
    baselineRank: 2000,
  });

  for (const article of demoArticles)
    await deps.ingestArticle(userId, { language: demoLanguage, ...article });

  const found = await lexemes.findByKeys(
    demoLanguage,
    demoItems.map(({ lemma, pos }) => ({ lemma, pos })),
  );
  const byKey = new Map(
    found.map((lexeme) => [`${lexeme.lemma}|${lexeme.pos}`, lexeme]),
  );
  const writeHistory =
    (await reviews.listSince(userId, demoLanguage, new Date(0))).length === 0;

  let itemsCreated = 0;
  let reviewsWritten = 0;
  const missingLexemes: string[] = [];
  for (const demo of demoItems) {
    const lexeme = byKey.get(`${demo.lemma}|${demo.pos}`);
    if (lexeme === undefined) {
      missingLexemes.push(`${demo.lemma} (${demo.pos})`);
      continue;
    }
    const firstAt = new Date(
      now.getTime() - (demo.reviews[0]?.daysAgo ?? 0) * dayMs,
    );
    const created = await items.createForLexeme(userId, {
      language: demoLanguage,
      lexemeId: lexeme._id,
      source: demo.source,
      fsrs: deps.newCard(firstAt),
    });
    if (!created.ok) continue;
    itemsCreated += 1;

    let card = created.value.fsrs;
    for (const review of demo.reviews) {
      const at = new Date(now.getTime() - review.daysAgo * dayMs);
      card = deps.applyRating(card, review.rating, at);
      if (writeHistory) {
        await reviews.record(userId, {
          language: demoLanguage,
          itemId: created.value._id,
          rating: review.rating,
          latencyMs: 2500,
          ts: at,
        });
        reviewsWritten += 1;
      }
    }
    if (demo.reviews.length > 0)
      await items.updateCard(userId, created.value._id, card);
  }

  return {
    email: demoLearnerEmail,
    learnerCreated,
    enrollmentCreated: enrollment.ok,
    itemsCreated,
    reviewsWritten,
    missingLexemes,
  };
};
