import * as Cloudflare from "@alchemy.run/cloudflare";
import * as SQL from "@alchemy.run/cloudflare/D1/SQL";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Layer } from "effect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServer from "effect/http/HttpServer";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { makeAlertEmail, statusPageUrl } from "./alerts.ts";
import { uptimeApiLayer } from "./api-handler.ts";
import {
  ConfigPath,
  DEFAULT_CONFIG_PATH,
  StatusConfigPathSchema,
  configForPath,
  configs,
} from "./config.ts";
import { Database } from "./database.ts";
import { registryAliases } from "./lib/registry-aliases.ts";
import { baseLocale, extractLocaleFromHeader } from "./paraglide/runtime.js";
import { renderStatus } from "./render.ts";
import { statusPath } from "./router.ts";
import { GetStatusReport } from "./services/status/client/index.ts";
import { HttpClientLive, makeStatus } from "./services/status/index.ts";

const selectedConfigPath = globalThis.__ALCHEMY_RUNTIME__
  ? DEFAULT_CONFIG_PATH
  : Schema.decodeUnknownSync(StatusConfigPathSchema)(
      process.env.STATUS_CONFIG_PATH ?? DEFAULT_CONFIG_PATH,
    );
const planConfig = configForPath(selectedConfigPath);

const html = (body: string) =>
  HttpServerResponse.html(body).pipe(
    HttpServerResponse.setHeader("cache-control", "no-store"),
  );

const text = (message: string, status: number) =>
  HttpServerResponse.text(message, {
    status,
    headers: { "cache-control": "no-store" },
  });

const internalServerError = (cause: Cause.Cause<unknown>) =>
  Effect.logError(cause).pipe(Effect.as(text("Internal server error", 500)));

const emailProps: Cloudflare.Email.SendEmailProps = {};
const allowedDestinationAddresses = [
  ...new Set(
    Object.values(configs).flatMap((config) => config.alerts?.emails ?? []),
  ),
];
const allowedSenderAddresses = [
  ...new Set(
    Object.values(configs).flatMap((config) =>
      config.alerts ? [config.alerts.from] : [],
    ),
  ),
];
if (allowedDestinationAddresses.length > 0) {
  emailProps.allowedDestinationAddresses = allowedDestinationAddresses;
}
if (allowedSenderAddresses.length > 0) {
  emailProps.allowedSenderAddresses = allowedSenderAddresses;
}
const Email = Cloudflare.Email.SendEmail("StatusAlertEmail", emailProps);
const baseWorkerProps = {
  main: import.meta.url,
  env: { STATUS_CONFIG_PATH: selectedConfigPath },
  assets: { directory: "./dist" },
  build: globalThis.__ALCHEMY_RUNTIME__
    ? undefined
    : {
        input: { resolve: { alias: registryAliases() } },
      },
};
const workerProps = planConfig.domain
  ? { ...baseWorkerProps, domain: planConfig.domain }
  : baseWorkerProps;

export default class StatusWorker extends Cloudflare.Worker<StatusWorker>()(
  "StatusWorker",
  workerProps,
  Effect.gen(function* () {
    const config = configForPath(yield* ConfigPath);
    const d1 = yield* Cloudflare.D1.QueryDatabase(Database);
    const status = yield* makeStatus({ config }).pipe(
      Effect.provide(SQL.D1Layer(d1)),
      Effect.provide(HttpClientLive),
    );
    const alertConfig = config.alerts;
    const email = alertConfig ? yield* Cloudflare.Email.Send(Email) : undefined;
    const router = yield* HttpRouter.make;

    const checkAllAndAlert = (scheduledTime: number) =>
      status.checkAll(scheduledTime).pipe(
        Effect.flatMap((alerts) =>
          email && alertConfig
            ? Effect.forEach(
                alerts,
                (alert) => {
                  const message = makeAlertEmail({
                    alert,
                    siteName: `${config.siteName.label} ${config.siteName.en}`,
                    statusUrl: statusPageUrl(config),
                    timeZone: config.timeZone,
                  });
                  return email
                    .send({
                      from: {
                        email: alertConfig.from,
                        name: `${config.siteName.label} ${config.siteName.en}`,
                      },
                      to: [...alertConfig.emails],
                      ...message,
                    })
                    .pipe(
                      Effect.tap(() => status.markAlertSent({ id: alert.id })),
                      Effect.tapError(Effect.logError),
                      Effect.ignore,
                    );
                },
                { concurrency: 1, discard: true },
              )
            : Effect.void,
        ),
      );

    const loadFreshSnapshot = status
      .loadSnapshot()
      .pipe(
        Effect.flatMap((snapshot) =>
          Clock.currentTimeMillis.pipe(
            Effect.flatMap((now) =>
              snapshot.monitors.some(
                (monitor) =>
                  monitor.last_checked_at === null ||
                  monitor.last_checked_at < now - 90_000,
              )
                ? status.checkAll().pipe(Effect.andThen(status.loadSnapshot()))
                : Effect.succeed(snapshot),
            ),
          ),
        ),
      );

    const loadReport = loadFreshSnapshot.pipe(
      Effect.flatMap((snapshot) =>
        Clock.currentTimeMillis.pipe(
          Effect.map((generatedAt) => ({ snapshot, generatedAt })),
        ),
      ),
    );

    yield* Layer.build(
      uptimeApiLayer(loadReport).pipe(
        Layer.provide(HttpServer.layerServices),
        Layer.provide(Layer.succeed(HttpRouter.HttpRouter, router)),
      ),
    ).pipe(Effect.scoped);

    yield* router.add(
      "GET",
      statusPath,
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const webRequest = yield* HttpServerRequest.toWeb(request);
        const report = yield* loadReport;
        const page = yield* renderStatus({
          siteName: config.siteName,
          timeZone: config.timeZone ?? "UTC",
          locale: extractLocaleFromHeader(webRequest) ?? baseLocale,
        }).pipe(
          Effect.provide(
            GetStatusReport.toLayer(
              Effect.succeed(() => Effect.succeed(report)),
            ),
          ),
        );
        return html(page);
      }).pipe(Effect.catchCause(internalServerError)),
    );

    yield* router.add(
      "GET",
      "/health",
      HttpServerResponse.json({ status: "ok" }).pipe(
        Effect.catchCause(internalServerError),
      ),
    );
    yield* router.add("*", "/*", text("Not found", 404));

    yield* Cloudflare.Workers.cron("* * * * *", (controller) =>
      checkAllAndAlert(controller.scheduledTime).pipe(
        Effect.tapCause(Effect.logError),
        Effect.ignore,
      ),
    );

    return {
      fetch: router.asHttpEffect().pipe(Effect.catchCause(internalServerError)),
    };
  }).pipe(
    Effect.provide(Cloudflare.D1.QueryDatabaseBinding),
    Effect.provide(Cloudflare.Email.SendBinding),
    Effect.provide(Cloudflare.Workers.CronEventSourceLive),
  ),
) {}
