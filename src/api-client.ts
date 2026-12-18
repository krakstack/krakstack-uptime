import { Context, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { UptimeApi } from "./api.ts";

export class UptimeApiClient extends Context.Service<
  UptimeApiClient,
  HttpApiClient.ForApi<typeof UptimeApi>
>()("uptime/UptimeApiClient") {
  static readonly layer = Layer.effect(
    UptimeApiClient,
    HttpApiClient.make(UptimeApi),
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
