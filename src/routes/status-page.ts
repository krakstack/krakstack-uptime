import { AppBrand } from "@krak-stack/registry/app-brand/html";
import { LocaleSwitcher } from "@krak-stack/registry/locale-switcher/html";
import { ThemeSwitcher } from "@krak-stack/registry/theme-switcher/html";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Head, Mount, UiSchema } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";
import { ToggleGroup } from "effect/ui/kit";
import {
  ToggleGroupItem,
  ToggleGroupRoot,
} from "../components/effectcn/toggle-group.ts";
import {
  Locale,
  Preferences,
  Range,
  ReadPreferences,
  SavePreference,
  Theme,
  preferenceKeys,
} from "../components/preferences.ts";
import {
  overallStatus,
  ranges,
  serviceGroups,
  uptimeIcon,
} from "../components/status-content.ts";
import * as m from "../paraglide/messages.js";
import { LocalizedSiteNameSchema } from "../services/status/schema.ts";
import { GetStatusReport } from "../services/status/client/index.ts";
import { AppRoute } from "../router.ts";

const Model = Schema.Struct({
  locale: Locale,
  range: Range,
  theme: Theme,
  timeZone: Schema.String,
}).annotate({ identifier: "StatusPageModel" });

const Message = UiSchema.TaggedEnum({
  PreferencesLoaded: { preferences: Preferences },
  LocaleChanged: { locale: Locale },
  RangeChanged: { range: Range },
  ThemeChanged: { theme: Theme },
}).annotate({ identifier: "StatusPageMessage" });

const rangeItems = Range.literals.map((value) => ({ value }));
const pageWidth =
  "mx-auto w-[min(58rem,calc(100%-clamp(2rem,8vw,5rem)))] max-[440px]:w-[calc(100%-1.25rem)]";

export const StatusPageProps = Schema.Struct({
  siteName: LocalizedSiteNameSchema,
  timeZone: Schema.String,
  locale: Locale,
  range: Schema.optional(Range),
}).annotate({ identifier: "StatusPageProps" });

export const StatusPage = Html.component({
  name: "StatusPage",
  props: StatusPageProps,
  model: Model,
  message: Message,
  queries: { report: { query: GetStatusReport, args: () => ({}) } },
}).make({
  init: ({ props }) => ({
    locale: props.locale,
    range: props.range ?? "days",
    theme: "system",
    timeZone: props.timeZone,
  }),
  update: {
    PreferencesLoaded: ($, { preferences }) => ({
      locale: preferences.locale ?? $.model.locale,
      range: preferences.range ?? $.model.range,
      theme: preferences.theme ?? $.model.theme,
      timeZone: preferences.timeZone,
    }),
    LocaleChanged: ($, { locale }) =>
      $.evolve({ locale }).run(
        SavePreference.make({ key: preferenceKeys.locale, value: locale }).pipe(
          Command.asNoop,
        ),
      ),
    RangeChanged: ($, { range }) =>
      $.evolve({ range }).run(
        SavePreference.make({ key: preferenceKeys.range, value: range }).pipe(
          Command.asNoop,
        ),
      ),
    ThemeChanged: ($, { theme }) =>
      $.evolve({ theme }).run(
        SavePreference.make({ key: preferenceKeys.theme, value: theme }).pipe(
          Command.asNoop,
        ),
      ),
  },
  head: ({ props, model }) => [
    Head.title(`${props.siteName.label} | ${props.siteName[model.locale]}`),
    HtmlHead.lang(model.locale),
    HtmlHead.htmlData("data-status-theme", model.theme),
  ],
  view: (h, { locale, range, theme, timeZone }) => {
    const options = { locale };
    const { siteName } = h.props;
    const result = h.queries.report;
    const report = AsyncResult.getOrElse(result, () => undefined);
    const refreshFailed = AsyncResult.isFailure(result);
    return h.div
      .onMount(
        ReadPreferences().pipe(
          Mount.map((preferences) =>
            Message.PreferencesLoaded({ preferences }),
          ),
        ),
      )
      .children(
        h.header
          .class(
            pageWidth,
            "flex min-h-20 items-center justify-between gap-4 py-3",
          )
          .children(
            h.a
              .class("min-w-0")
              .attr("href", AppRoute.Status.href())
              .children(
                AppBrand(h, {
                  props: {
                    label: siteName.label,
                    subtitle: siteName[locale],
                  },
                  slots: { icon: uptimeIcon(h, "block size-full") },
                }),
              ),
            h.div.class("flex gap-1.5").children(
              LocaleSwitcher(h, {
                props: { locale, locales: Locale.literals },
                onEmit: {
                  LocaleChanged: ({ locale }) =>
                    locale === "en" || locale === "fr"
                      ? Message.LocaleChanged({ locale })
                      : undefined,
                },
              }),
              ThemeSwitcher(h, {
                props: { value: theme, locale },
                onEmit: {
                  ThemeChanged: ({ value }) =>
                    Message.ThemeChanged({ theme: value }),
                },
              }),
            ),
          ),
        report
          ? h.main
              .id("status-content")
              .class(pageWidth)
              .children(
                overallStatus(h, report, timeZone, refreshFailed, options),
                h.section
                  .class("pb-[clamp(3rem,8vw,6rem)]")
                  .attr("aria-label", m.systems({}, options))
                  .children(
                    h.div
                      .class(
                        "mb-5 flex items-end justify-between gap-4 max-[700px]:grid",
                      )
                      .children(
                        h.div(
                          h.p
                            .class(
                              "mb-1.5 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase",
                            )
                            .children(m.services({}, options)),
                          h.h2
                            .class(
                              "text-[length:clamp(1.35rem,3vw,1.75rem)] font-semibold tracking-tight",
                            )
                            .children(m.systemAvailability({}, options)),
                        ),
                        ToggleGroup(h, {
                          props: { value: [range], items: rangeItems },
                          onEmit: ({ value: [picked] }) => {
                            const range = Range.literals.find(
                              (value) => value === picked,
                            );
                            return range
                              ? Message.RangeChanged({ range })
                              : undefined;
                          },
                          view: (group) =>
                            ToggleGroupRoot(h, group, {
                              class:
                                "gap-1 bg-muted p-1 max-[700px]:grid max-[700px]:grid-cols-3",
                              size: "sm",
                            })
                              .attr("aria-label", m.uptimeRange({}, options))
                              .children(
                                Range.literals.map((value) =>
                                  ToggleGroupItem(h, group, { value })
                                    .key(value)
                                    .children(ranges[value].title({}, options)),
                                ),
                              ),
                        }),
                      ),
                    serviceGroups(
                      h,
                      report.snapshot,
                      range,
                      report.generatedAt,
                      timeZone,
                      options,
                    ),
                  ),
              )
          : h.main
              .id("status-content")
              .class(pageWidth)
              .children(
                h.p
                  .attr("role", "status")
                  .children(
                    refreshFailed
                      ? m.loadFailed({}, options)
                      : m.loading({}, options),
                  ),
              ),
        h.footer
          .class(
            pageWidth,
            "flex items-center justify-between gap-4 border-t pt-6 pb-8 text-[11px] text-muted-foreground max-[700px]:grid",
          )
          .children(
            h.span(`${siteName.label} ${siteName[locale]}`),
            h.a
              .class(
                "inline-flex items-center gap-1.5 hover:text-foreground max-[700px]:justify-self-end",
              )
              .attrs({
                href: "https://github.com/krakcons/krakstack-uptime/",
                rel: "noreferrer",
              })
              .children(
                h.svg
                  .attrs({
                    "aria-hidden": "true",
                    class: "size-3.5 shrink-0",
                    viewBox: "0 0 16 16",
                    fill: "currentColor",
                  })
                  .children(
                    h.path.attr(
                      "d",
                      "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.19 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z",
                    ),
                  ),
                "krakcons/krakstack-uptime",
              ),
          ),
      );
  },
});
