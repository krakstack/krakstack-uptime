import { Effect, Layer, Option, Schema } from "effect";
import { HtmlHydrate } from "effect/ui/html";
import { AppRoute } from "./router.ts";
import { StatusPage } from "./routes/status-page.ts";
import { statusBrowserLayer } from "./services/status/client/index.ts";
import "./styles.css";

declare const __STATUS_DEV__: boolean;

const run = async () => {
  const root = document.getElementById("app");
  const serialized = document.getElementById("state")?.textContent;
  if (!root || !serialized || Option.isNone(AppRoute.parse(location.pathname)))
    return;

  const state = Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
  )(serialized);
  const app = HtmlHydrate.hydrate(
    StatusPage,
    HtmlHydrate.decodeProps(StatusPage, state),
    root,
    state,
  ).pipe(Layer.provide(statusBrowserLayer));

  if (__STATUS_DEV__) {
    const { DevTools } = await import("@effect/ui-devtools");
    Effect.runFork(
      Layer.launch(
        app.pipe(
          Layer.provide(DevTools.layer({ server: "http://127.0.0.1:4774" })),
        ),
      ),
    );
  } else {
    Effect.runFork(Layer.launch(app));
  }
};

void run();
