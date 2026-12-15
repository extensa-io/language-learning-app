import type { FastifyPluginAsync } from "fastify";
import {
  languageListResponseSchema,
  languagesPath,
  type LanguageListResponse,
} from "@parlot/contracts";
import type { LanguagesRepository } from "@parlot/db";

export type LanguageRoutesOptions = {
  readonly languages: LanguagesRepository;
};

/** `GET /api/languages`: enabled languages, sorted by name. Session required by the parent. */
export const languageRoutes: FastifyPluginAsync<LanguageRoutesOptions> = async (
  app,
  { languages },
) => {
  app.get(languagesPath, async (): Promise<LanguageListResponse> => {
    const enabled = await languages.listEnabled();
    return languageListResponseSchema.parse({
      languages: enabled.map(({ _id, name, nativeName }) => ({
        code: _id,
        name,
        nativeName,
      })),
    });
  });

  await Promise.resolve();
};
