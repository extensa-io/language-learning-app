import type { FastifyPluginAsync } from "fastify";
import {
  progressRoute,
  progressSummarySchema,
  type ProgressSummary,
} from "@parlot/contracts";
import { lemmaStatus } from "@parlot/engine";
import { sessionOf } from "../../me/session.ts";
import { learnContextOf, type LearnServices } from "../routes.ts";
import { engineCard } from "./cards.ts";
import { addUtcDays, endOfUtcDay, startOfUtcDay, utcDayKey } from "./days.ts";

/**
 * `GET /api/learn/:lang/progress`. Item statuses use the engine's status rules;
 * due counts and reviews per UTC day are database queries over the learner's
 * items and review events.
 */
export const progressRoutes: FastifyPluginAsync<LearnServices> = async (
  app,
  { learnerItems, lexemes, reviews },
) => {
  app.get(progressRoute, async (request): Promise<ProgressSummary> => {
    const { user } = sessionOf(request);
    const { language, enrollment } = learnContextOf(request);
    const now = new Date();
    const today = startOfUtcDay(now);

    const items = await learnerItems.listLexemeItems(user._id, language._id);
    let known = 0;
    for (const item of items)
      if (
        lemmaStatus(
          { fsrs: engineCard(item.fsrs) },
          undefined,
          enrollment.baselineRank,
          now,
        ) === "known"
      )
        known += 1;

    // Lemmas at or below the baseline count as known unless the learner has an
    // item for them; lexicon ranks are contiguous from 1.
    const ranked = await lexemes.findByIds(
      language._id,
      items.map((item) => item.itemId),
    );
    const itemsAtBaseline = ranked.filter(
      (lexeme) => lexeme.rank <= enrollment.baselineRank,
    ).length;

    const firstDay = addUtcDays(today, -6);
    const perDay = await reviews.countByUtcDay(
      user._id,
      language._id,
      firstDay,
      addUtcDays(today, 1),
    );

    return progressSummarySchema.parse({
      counts: { learning: items.length - known, known },
      dueToday: await learnerItems.countDueBy(
        user._id,
        language._id,
        endOfUtcDay(now),
      ),
      estimatedKnownWords: Math.max(
        0,
        known + enrollment.baselineRank - itemsAtBaseline,
      ),
      reviewsLast7Days: Array.from({ length: 7 }, (_, index) => {
        const day = utcDayKey(addUtcDays(firstDay, index));
        return { day, count: perDay.get(day) ?? 0 };
      }),
    });
  });

  await Promise.resolve();
};
