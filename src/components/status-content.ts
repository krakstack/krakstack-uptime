import { Activity } from "@krak-stack/registry/lucide-effect";
import { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import * as m from "../paraglide/messages.js";
import type {
  BucketRow,
  PublicMonitor,
  PublicSnapshot,
  StatusReport,
} from "../services/status/schema.ts";
import { formatTimestamp, formatUtcDate } from "../time.ts";
import {
  Card,
  CardContent,
  CardDescription,
  cardVariants,
} from "./effectcn/card.ts";
import type { Locale, Range } from "./preferences.ts";
import { UptimeChart, type UptimeBar } from "./uptime-chart.ts";

type Language = typeof Locale.Type;
type UptimeRange = typeof Range.Type;
type MessageOptions = { readonly locale: Language };

const MINUTE = 60_000;
const interval = {
  minutes: MINUTE,
  hours: 60 * MINUTE,
  days: 24 * 60 * MINUTE,
};

export const ranges = {
  minutes: {
    title: m.minutes,
    aggregate: m.aggregateMinutes,
    ago: m.agoMinutes,
    chart: m.uptimeForMinutes,
  },
  hours: {
    title: m.hours,
    aggregate: m.aggregateHours,
    ago: m.agoHours,
    chart: m.uptimeForHours,
  },
  days: {
    title: m.days,
    aggregate: m.aggregateDays,
    ago: m.agoDays,
    chart: m.uptimeForDays,
  },
};

export const overallTone = (snapshot: PublicSnapshot) => {
  const active = snapshot.monitors.filter((monitor) => monitor.active);
  if (active.length > 0 && active.every(({ last_ok }) => last_ok === 0))
    return "major";
  if (active.some(({ last_ok }) => last_ok === 0)) return "partial";
  if (active.some(({ last_ok }) => last_ok === null)) return "unknown";
  return "operational";
};

const overallLabels = {
  major: m.allDown,
  partial: m.someDown,
  unknown: m.somePending,
  operational: m.allOperational,
};

const monitorLabels = {
  major: m.majorOutage,
  unknown: m.awaitingCheck,
  operational: m.operational,
};

const monitorStatusColors = {
  major: "text-outage",
  unknown: "text-muted-foreground",
  operational: "text-operational",
};

const overallIconColors = {
  major: "[--status-color:var(--outage)] text-white",
  operational: "[--status-color:var(--operational)] text-white",
  partial: "[--status-color:var(--warning)] text-[oklch(0.2_0_0)]",
  unknown: "[--status-color:var(--warning)] text-[oklch(0.2_0_0)]",
};

export const uptimeIcon = <Msg>(
  h: Html.H<Msg>,
  className: string,
): View.Element<Msg> => View.build(Activity(h, { className }), []);

const uptimeLabel = (
  successful: number,
  total: number,
  options: MessageOptions,
) => {
  if (total === 0) return m.noData({}, options);
  const percent = (successful / total) * 100;
  let precision = 2;
  while (percent < 100 && Number(percent.toFixed(precision)) === 100)
    precision++;
  return m.uptime({ percent: percent.toFixed(precision) }, options);
};

const aggregate = (rows: ReadonlyArray<BucketRow>, options: MessageOptions) =>
  uptimeLabel(
    rows.reduce((sum, row) => sum + row.successful, 0),
    rows.reduce((sum, row) => sum + row.total, 0),
    options,
  );

const durationUnits = (locale: Language) =>
  (["day", "hour", "minute"] as const).map(
    (unit) =>
      new Intl.NumberFormat(locale, {
        style: "unit",
        unit,
        unitDisplay: "long",
      }),
  );
const durationFormatters = { en: durationUnits("en"), fr: durationUnits("fr") };

const formatDuration = (minutes: number, locale: Language) =>
  [
    Math.floor(minutes / (24 * 60)),
    Math.floor((minutes % (24 * 60)) / 60),
    minutes % 60,
  ]
    .flatMap((value, index) =>
      value > 0 ? [durationFormatters[locale][index].format(value)] : [],
    )
    .join(" ");

const bar = (
  bucket: number,
  row: BucketRow | undefined,
  range: UptimeRange,
  timeZone: string,
  options: MessageOptions,
): typeof UptimeBar.Type => {
  const total = row?.total ?? 0;
  const successful = row?.successful ?? 0;
  const failed = total - successful;
  const tone =
    total === 0
      ? "empty"
      : failed === 0
        ? "good"
        : successful / total >= 0.95
          ? "warn"
          : "bad";
  const status = uptimeLabel(successful, total, options);
  const bucketStart = bucket * interval[range];
  const timestamp =
    range === "days"
      ? formatUtcDate(bucketStart, options.locale)
      : formatTimestamp(bucketStart, timeZone, options.locale);
  const failures =
    failed > 0
      ? (failed === 1 ? m.failedCheck : m.failedChecks)(
          { duration: formatDuration(failed, options.locale) },
          options,
        )
      : "";
  return {
    bucket,
    tone,
    label: m.bucket({ timestamp, status }, options) + failures,
  };
};

const monitorCard = <Msg>(
  h: Html.H<Msg>,
  monitor: PublicMonitor,
  rows: ReadonlyArray<BucketRow>,
  range: UptimeRange,
  lastBucket: number,
  timeZone: string,
  options: MessageOptions,
) => {
  const tone =
    monitor.last_ok === null
      ? "unknown"
      : monitor.last_ok === 1
        ? "operational"
        : "major";
  const byBucket = new Map(rows.map((row) => [row.bucket, row]));
  const href =
    URL.canParse(monitor.url) && /^https?:/i.test(monitor.url)
      ? monitor.url
      : undefined;
  return h.article
    .key(monitor.id)
    .class(cardVariants({ class: "mt-3" }))
    .children(
      CardContent(h).children(
        h.div
          .class(
            "flex items-start justify-between gap-4 max-[440px]:grid max-[440px]:gap-3",
          )
          .children(
            h.div
              .class("min-w-0")
              .children(
                h.strong
                  .class("block text-[15px] font-semibold")
                  .children(monitor.name),
                h.a
                  .class(
                    "mt-1.25 block truncate text-[0.7rem] text-muted-foreground hover:text-foreground hover:underline max-[440px]:whitespace-normal max-[440px]:[overflow-wrap:anywhere]",
                  )
                  .attrs({ href, target: "_blank", rel: "noopener noreferrer" })
                  .children(monitor.url),
              ),
            h.span
              .class(
                "inline-flex shrink-0 items-center gap-1.75 text-xs font-medium",
                monitorStatusColors[tone],
              )
              .children(
                h.i
                  .class(
                    "size-1.75 rounded-full bg-current shadow-[0_0_0_3px_color-mix(in_oklch,currentColor_14%,transparent)]",
                  )
                  .attr("aria-hidden", "true"),
                monitorLabels[tone]({}, options),
              ),
          ),
        UptimeChart(h, {
          key: monitor.id,
          props: {
            label: ranges[range].chart({ name: monitor.name }, options),
            bars: Array.from({ length: 90 }, (_, index) => {
              const bucket = lastBucket - 89 + index;
              return bar(
                bucket,
                byBucket.get(bucket),
                  range,
                timeZone,
                options,
              );
            }),
          },
        }),
        h.div
          .class(
            "mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 text-[10px] text-muted-foreground",
          )
          .children(
            h.span.children(
              h.span
                .class("max-[700px]:hidden")
                .children(ranges[range].ago({ count: 90 }, options)),
              h.span
                .class("hidden max-[700px]:inline")
                .children(ranges[range].ago({ count: 60 }, options)),
            ),
            h.span
              .class("max-[440px]:text-center")
              .children(aggregate(rows, options)),
            h.span.class("text-right").children(m.now({}, options)),
          ),
      ),
    );
};

export const overallStatus = <Msg>(
  h: Html.H<Msg>,
  report: typeof StatusReport.Type,
  timeZone: string,
  refreshFailed: boolean,
  options: MessageOptions,
) => {
  const tone = overallTone(report.snapshot);
  return h.section
    .class(
      "px-[clamp(1rem,6vw,4rem)] pt-[clamp(3rem,8vw,6rem)] pb-[clamp(3.5rem,8vw,5.5rem)] text-center max-[700px]:px-0 max-[440px]:pt-10 max-[440px]:pb-12",
    )
    .children(
      h.span
        .class(
          "relative mx-auto mb-7 grid size-20 place-items-center rounded-[calc(var(--radius)*1.4)] bg-(--status-color)",
          "shadow-[0_0_2rem_color-mix(in_oklch,var(--status-color)_18%,transparent)]",
          "after:pointer-events-none after:absolute after:-inset-px after:rounded-[inherit] after:border-2 after:border-(--status-color) after:content-[''] motion-safe:after:animate-status-pulse",
          "max-[440px]:mb-[1.35rem] max-[440px]:size-17",
          overallIconColors[tone],
        )
        .attr("aria-hidden", "true")
        .children(
          uptimeIcon(
            h,
            "size-11 motion-safe:animate-status-beat max-[440px]:size-[2.35rem]",
          ),
        ),
      h.p
        .class(
          "mb-3 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase",
        )
        .children(m.currentStatus({}, options)),
      h.h1
        .class(
          "mx-auto max-w-[15ch] text-[length:clamp(2.5rem,8vw,5rem)] leading-[0.98] font-bold tracking-[-0.055em] text-balance",
          "min-[440px]:[&:lang(fr)]:text-[length:clamp(2.25rem,7vw,4.5rem)] max-[440px]:text-[length:clamp(2rem,11vw,2.75rem)]",
        )
        .children(overallLabels[tone]({}, options)),
      h.p
        .class(
          "mx-auto mt-6 max-w-[34rem] text-[length:clamp(0.95rem,2.5vw,1.0625rem)] leading-[1.7] text-muted-foreground",
        )
        .children(m.summary({}, options)),
      h.p.class("mt-2 text-[13px] text-muted-foreground").children(
        m.lastUpdated(
          {
            timestamp: formatTimestamp(
              report.generatedAt,
              timeZone,
              options.locale,
            ),
          },
          options,
        ),
      ),
      h.p
        .class("text-sm font-semibold [&:not(:empty)]:mt-2")
        .attr("role", "status")
        .children(refreshFailed ? m.refreshFailed({}, options) : undefined),
    );
};

export const serviceGroups = <Msg>(
  h: Html.H<Msg>,
  snapshot: PublicSnapshot,
  range: UptimeRange,
  now: number,
  timeZone: string,
  options: MessageOptions,
) => {
  if (snapshot.monitors.length === 0)
    return Card(h, { class: "mt-3" }).children(
      CardContent(h).children(
        CardDescription(h).children(m.noMonitors({}, options)),
      ),
    );
  // Minute checks may still be running, so use the same 90 completed buckets for bars and totals.
  const lastBucket =
    Math.floor(now / interval[range]) - (range === "minutes" ? 1 : 0);
  const rowsByMonitor = Map.groupBy(
    snapshot[range].filter(
      ({ bucket }) => bucket > lastBucket - 90 && bucket <= lastBucket,
    ),
    (row) => row.monitor_id,
  );
  const groups = Map.groupBy(snapshot.monitors, (monitor) => monitor.group);
  return Array.from(groups, ([group, monitors], index) => {
    const heading = `service-group-${index}`;
    const operational = monitors.filter(({ last_ok }) => last_ok === 1).length;
    return h.section
      .key(group)
      .class("mt-8")
      .attr("aria-labelledby", heading)
      .children(
        h.div
          .class(
            "flex items-end justify-between gap-4 px-1 max-[700px]:grid max-[700px]:gap-3",
          )
          .children(
            h.div.children(
              h.h3
                .class("text-base font-semibold [overflow-wrap:anywhere]")
                .attr("id", heading)
                .children(group),
              h.span
                .class("mt-0.75 block text-[11px] text-muted-foreground")
                .children(
                  m.groupOperational(
                    { operational, total: monitors.length },
                    options,
                  ),
                ),
            ),
            h.div.class("text-right max-[700px]:text-left").children(
              h.strong.class("block text-sm font-semibold").children(
                aggregate(
                  monitors.flatMap(({ id }) => rowsByMonitor.get(id) ?? []),
                  options,
                ),
              ),
              h.span
                .class("mt-0.5 block text-[10px] text-muted-foreground")
                .children(ranges[range].aggregate({}, options)),
            ),
          ),
        monitors.map((monitor) =>
          monitorCard(
            h,
            monitor,
            rowsByMonitor.get(monitor.id) ?? [],
            range,
            lastBucket,
            timeZone,
            options,
          ),
        ),
      );
  });
};
