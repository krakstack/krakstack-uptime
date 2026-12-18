import { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import * as m from "../paraglide/messages.js";
import type {
  BucketRow,
  PublicMonitor,
  PublicSnapshot,
  StatusReport,
} from "../services/status/schema.ts";
import { formatTimestamp } from "../time.ts";
import { Card, cardVariants } from "./effectcn/card.ts";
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

export const uptimeIcon = <Msg>(h: Html.H<Msg>): View.Element<Msg> =>
  View.build(
    h.el("svg").attrs({
      viewBox: "0 0 32 32",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2.5",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    }),
    [h.el("path").attr("d", "M5 17h6l3-7 5 13 3-7h5")],
  );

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
  step: number,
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
  const timestamp = formatTimestamp(bucket * step, timeZone, options.locale);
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
    .class(cardVariants({ class: "component block" }))
    .children(
      h.div
        .class("component-line")
        .children(
          h.div
            .class("component-name")
            .children(
              h.strong(monitor.name),
              h.a
                .attrs({ href, target: "_blank", rel: "noopener noreferrer" })
                .children(monitor.url),
            ),
          h.span
            .class("component-status", tone)
            .children(
              h.i.attr("aria-hidden", "true"),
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
              interval[range],
              timeZone,
              options,
            );
          }),
        },
      }),
      h.div
        .class("range")
        .children(
          h.span
            .class("range-start")
            .children(
              h.span
                .class("range-wide")
                .children(ranges[range].ago({ count: 90 }, options)),
              h.span
                .class("range-narrow")
                .children(ranges[range].ago({ count: 60 }, options)),
            ),
          h.span(aggregate(rows, options)),
          h.span(m.now({}, options)),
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
    .class("overall", tone)
    .children(
      h.span
        .class("status-icon")
        .attr("aria-hidden", "true")
        .children(uptimeIcon(h)),
      h.p.class("eyebrow").children(m.currentStatus({}, options)),
      h.h1(overallLabels[tone]({}, options)),
      h.p.class("summary").children(m.summary({}, options)),
      h.p
        .class("report-updated")
        .children(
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
        .class("report-warning")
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
    return Card(h, { class: "empty-state" }).children(
      m.noMonitors({}, options),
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
      .class("service-group")
      .attr("aria-labelledby", heading)
      .children(
        h.div.class("group-heading").children(
          h.div
            .class("group-title")
            .children(
              h.h3.attr("id", heading).children(group),
              h.span(
                m.groupOperational(
                  { operational, total: monitors.length },
                  options,
                ),
              ),
            ),
          h.div.class("group-aggregate").children(
            h.strong(
              aggregate(
                monitors.flatMap(({ id }) => rowsByMonitor.get(id) ?? []),
                options,
              ),
            ),
            h.span(ranges[range].aggregate({}, options)),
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
