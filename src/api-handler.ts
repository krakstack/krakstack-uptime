import { Layer, type Effect } from "effect";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";
import { UptimeApi } from "./api.ts";
import { statusApiHandler } from "./services/status/api.builder.ts";
import type { StatusReport } from "./services/status/schema.ts";

export const uptimeApiLayer = <E>(
  loadReport: Effect.Effect<typeof StatusReport.Type, E>,
) =>
  Layer.merge(
    HttpApiBuilder.layer(UptimeApi, {
      openapiPath: "/api/openapi.json",
    }).pipe(Layer.provide(statusApiHandler(loadReport))),
    HttpApiScalar.layer(UptimeApi, { path: "/api/docs" }),
  );
