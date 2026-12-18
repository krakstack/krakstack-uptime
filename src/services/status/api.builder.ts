import { Effect } from "effect";
import { HttpServerResponse } from "effect/http";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";
import { UptimeApi } from "../../api.ts";
import { StatusReport } from "./schema.ts";

export const statusApiHandler = <E>(
  loadReport: Effect.Effect<typeof StatusReport.Type, E>,
) =>
  HttpApiBuilder.group(UptimeApi, "status", (handlers) =>
    handlers.handleRaw("report", () =>
      loadReport.pipe(
        Effect.flatMap(HttpServerResponse.schemaJson(StatusReport)),
        Effect.map(HttpServerResponse.setHeader("cache-control", "no-store")),
        Effect.tapCause(Effect.logError),
        Effect.mapError(() => new HttpApiError.InternalServerError()),
      ),
    ),
  );
