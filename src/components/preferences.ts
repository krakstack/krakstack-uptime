import { DateTime, Effect, Option, Schema } from "effect";
import { KeyValueStore } from "effect/persistence";
import { Command, Mount } from "effect/ui";

export const Locale = Schema.Literals(["en", "fr"]).annotate({
  identifier: "StatusLocale",
});
export const Range = Schema.Literals(["minutes", "hours", "days"]).annotate({
  identifier: "UptimeRange",
});
export const Theme = Schema.Literals(["light", "dark", "system"]).annotate({
  identifier: "StatusTheme",
});

const Preferences = Schema.Struct({
  locale: Schema.optional(Locale),
  range: Schema.optional(Range),
  theme: Schema.optional(Theme),
  timeZone: Schema.String,
}).annotate({ identifier: "StatusPreferences" });

export const preferenceKeys = {
  locale: "status-language",
  range: "uptime-range",
  theme: "status-theme",
};

export const ReadPreferences = Mount.make("ReadStatusPreferences", {}, () =>
  Effect.gen(function* () {
    const store = yield* KeyValueStore.KeyValueStore;
    const timeZone = DateTime.zoneToString(DateTime.zoneMakeLocal());
    return yield* Effect.all({
      locale: store.get(preferenceKeys.locale),
      range: store.get(preferenceKeys.range),
      theme: store.get(preferenceKeys.theme),
    }).pipe(
      Effect.map(({ locale, range, theme }): typeof Preferences.Type => ({
        timeZone,
        locale: Option.getOrUndefined(
          Schema.decodeUnknownOption(Locale)(locale),
        ),
        range: Option.getOrUndefined(Schema.decodeUnknownOption(Range)(range)),
        theme: Option.getOrUndefined(Schema.decodeUnknownOption(Theme)(theme)),
      })),
      Effect.orElseSucceed(() => ({ timeZone })),
    );
  }),
);

export class SavePreference extends Command.Service<SavePreference>()(
  "SaveStatusPreference",
  { args: { key: Schema.String, value: Schema.String }, success: Schema.Void },
) {
  static readonly layer = this.toLayer(
    Effect.map(
      KeyValueStore.KeyValueStore,
      (store) =>
        ({ key, value }) =>
          store.set(key, value).pipe(Effect.ignore),
    ),
  );
}

export { Preferences };
