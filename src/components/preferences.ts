import { Effect, Option, Schema } from "effect";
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
}).annotate({ identifier: "StatusPreferences" });

export const preferenceKeys = {
  locale: "status-language",
  range: "uptime-range",
  theme: "status-theme",
};

export const ReadPreferences = Mount.make("ReadStatusPreferences", {}, () =>
  Effect.sync((): typeof Preferences.Type => {
    try {
      return {
        locale: Option.getOrUndefined(
          Schema.decodeUnknownOption(Locale)(
            localStorage.getItem(preferenceKeys.locale),
          ),
        ),
        range: Option.getOrUndefined(
          Schema.decodeUnknownOption(Range)(
            localStorage.getItem(preferenceKeys.range),
          ),
        ),
        theme: Option.getOrUndefined(
          Schema.decodeUnknownOption(Theme)(
            localStorage.getItem(preferenceKeys.theme),
          ),
        ),
      };
    } catch {
      return {};
    }
  }),
);

export const SavePreference = Command.make(
  "SaveStatusPreference",
  { args: { key: Schema.String, value: Schema.String } },
  ({ key, value }) =>
    Effect.sync(() => {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Preferences still work for the current page when storage is disabled.
      }
    }),
);

export { Preferences };
