import {
  apiErrorInternal,
  apiErrorNotFound,
  healthDbDown,
  healthInvalidDbValue,
  healthOk,
} from "@parlot/contracts/fixtures";
import { healthPath } from "@parlot/contracts";
import { delay, http, HttpResponse } from "msw";
import { readMockCondition } from "./mock-condition";
import { jsonResponse } from "../json-response";

/**
 * `GET /api/health`. Conditions: `db-down`, `invalid`, `loading`, `network`,
 * and `http:<status>`. Every payload is a contract fixture.
 */
export const healthHandlers = [
  http.get(healthPath, async ({ request }) => {
    const condition = readMockCondition(request);
    switch (condition.kind) {
      case "network":
        return HttpResponse.error();
      case "http":
        return condition.status === 404
          ? HttpResponse.json(apiErrorNotFound, { status: 404 })
          : condition.status >= 500
            ? HttpResponse.json(apiErrorInternal, { status: condition.status })
            : new HttpResponse(null, { status: condition.status });
      case "named":
        if (condition.name === "db-down")
          return HttpResponse.json(healthDbDown);
        if (condition.name === "invalid")
          return jsonResponse(healthInvalidDbValue);
        if (condition.name === "loading") await delay("infinite");
        return HttpResponse.json(healthOk);
      case "default":
        return HttpResponse.json(healthOk);
    }
  }),
];
