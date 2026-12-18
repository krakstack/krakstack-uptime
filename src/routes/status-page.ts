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
}).annotate({ identifier: "StatusPageModel" });

const Message = UiSchema.TaggedEnum({
  PreferencesLoaded: { preferences: Preferences },
  LocaleChanged: { locale: Locale },
  RangeChanged: { range: Range },
  ThemeChanged: { theme: Theme },
}).annotate({ identifier: "StatusPageMessage" });

const rangeItems = Range.literals.map((value) => ({ value }));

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
  }),
  update: {
    PreferencesLoaded: ($, { preferences }) => ({
      locale: preferences.locale ?? $.model.locale,
      range: preferences.range ?? $.model.range,
      theme: preferences.theme ?? $.model.theme,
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
  view: (h, { locale, range, theme }) => {
    const options = { locale };
    const { siteName, timeZone } = h.props;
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
        h.header.class("page-header").children(
          h.a
            .class("brand-link")
            .attr("href", AppRoute.Status.href())
            .children(
              AppBrand(h, {
                props: {
                  label: siteName.label,
                  subtitle: siteName[locale],
                  classes: {
                    root: "brand",
                    visual: "brand-mark",
                    icon: "",
                    content: "brand-copy",
                    label: "brand-label",
                    subtitle: "brand-subtitle",
                  },
                },
                slots: { icon: uptimeIcon(h) },
              }),
            ),
          h.div.class("header-tools").children(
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
          ? h.main.id("status-content").children(
              overallStatus(h, report, timeZone, refreshFailed, options),
              h.section
                .class("components")
                .attr("aria-label", m.systems({}, options))
                .children(
                  h.div.class("section-heading").children(
                    h.div(
                      h.p.class("eyebrow").children(m.services({}, options)),
                      h.h2(m.systemAvailability({}, options)),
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
                          class: "range-controls",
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
              .children(
                h.p
                  .attr("role", "status")
                  .children(
                    refreshFailed
                      ? m.loadFailed({}, options)
                      : m.loading({}, options),
                  ),
              ),
        h.footer(
          h.span(`${siteName.label} ${siteName[locale]}`),
          h.a
            .attrs({
              href: "https://github.com/krakcons/krakstack-uptime/",
              rel: "noreferrer",
            })
            .children(m.poweredBy({}, options)),
        ),
      );
  },
});
