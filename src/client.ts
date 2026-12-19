import { Effect, Layer, Option, Schema } from "effect";
import { KeyValueStore } from "effect/persistence";
import { HtmlHydrate } from "effect/ui/html";
import { SavePreference } from "./components/preferences.ts";
import { AppRoute } from "./router.ts";
import { StatusPage } from "./routes/status-page.ts";
import { statusBrowserLayer } from "./services/status/client/index.ts";
import "./styles.css";

declare const __STATUS_DEV__: boolean;

const preferenceStorageLayer = Layer.unwrap(
  Effect.try(() => globalThis.localStorage).pipe(
    Effect.map((storage) => KeyValueStore.layerStorage(() => storage)),
    Effect.orElseSucceed(() => KeyValueStore.layerMemory),
  ),
);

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
  ).pipe(
    Layer.provide(
      Layer.merge(
        statusBrowserLayer,
        SavePreference.layer.pipe(Layer.provideMerge(preferenceStorageLayer)),
      ),
    ),
  );

  if (
    __STATUS_DEV__ &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  ) {
    const { DevTools } = await import("@effect/ui-devtools");
    Effect.runFork(
      Layer.launch(
        app.pipe(
          Layer.provide(
            DevTools.layer({ server: "http://127.0.0.1:4774", webMcp: false }),
          ),
        ),
      ),
    );
  } else {
    Effect.runFork(Layer.launch(app));
  }
};

void run();
