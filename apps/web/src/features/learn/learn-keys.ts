/** Query keys for learning data. Everything except `languages` is scoped to the signed-in user. */
export const learnKeys = {
  languages: ["languages"] as const,
  enrollments: ["enrollments"] as const,
  queue: (language: string) => ["learn", language, "queue"] as const,
  progress: (language: string) => ["learn", language, "progress"] as const,
};
