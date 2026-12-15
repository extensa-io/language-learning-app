import { errorCodeSchema, errorHttpStatus } from "@parlot/contracts";
import { delay, HttpResponse } from "msw";
import { mockErrorBodies } from "../fixtures/auth";
import type { MockCondition } from "./mock-condition";

/** A failure for the shared conditions, or `undefined` to run the handler. */
export async function failureFor(
  condition: MockCondition,
): Promise<Response | undefined> {
  switch (condition.kind) {
    case "network":
      return HttpResponse.error();
    case "http":
      return new HttpResponse(null, { status: condition.status });
    case "named": {
      if (condition.name === "loading") await delay("infinite");
      const code = errorCodeSchema.safeParse(
        condition.name.startsWith("error:")
          ? condition.name.slice("error:".length)
          : "",
      );
      return code.success
        ? HttpResponse.json(mockErrorBodies[code.data], {
            status: errorHttpStatus[code.data],
          })
        : undefined;
    }
    case "default":
      return undefined;
  }
}
