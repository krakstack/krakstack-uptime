import { describe, expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { overallTone } from "../src/components/status-content.ts";
import { renderStatus } from "../src/render.ts";
import type { StatusPageProps } from "../src/routes/status-page.ts";
import type { MonitorRow, Snapshot } from "../src/services/status/schema.ts";
import { GetStatusReport } from "../src/services/status/client/index.ts";

const siteName = { label: "Krak", en: "Status", fr: "Statut" };
const checkedAt = Date.UTC(2026, 7, 25, 20, 0, 30);

const snapshot = (overrides: Partial<Snapshot> = {}): Snapshot => ({
  monitors: [],
  minutes: [],
  hours: [],
  days: [],
  ...overrides,
});

const monitor = (overrides: Partial<MonitorRow> = {}): MonitorRow => ({
  id: "api",
  group: "Apps",
  name: "API",
  url: "https://example.com",
  method: "GET",
  expected_status: 200,
  timeout_ms: 10_000,
  active: 1,
  last_ok: 1,
  last_checked_at: checkedAt,
  last_latency_ms: 120,
  ...overrides,
});

const render = (
  data: Snapshot,
  props: Partial<typeof StatusPageProps.Type> = {},
) =>
  renderStatus({ siteName, timeZone: "UTC", locale: "en", ...props }).pipe(
    Effect.provide(
      GetStatusReport.toLayer(
        Effect.succeed(() =>
          Effect.succeed({ snapshot: data, generatedAt: checkedAt }),
        ),
      ),
    ),
    Effect.runPromise,
  );

describe("overallTone", () => {
  it("distinguishes operational, major, partial and unknown", () => {
    expect(overallTone(snapshot())).toBe("operational");
    expect(overallTone(snapshot({ monitors: [monitor({ last_ok: 0 })] }))).toBe(
      "major",
    );
    expect(
      overallTone(
        snapshot({
          monitors: [monitor({ last_ok: 0 }), monitor({ id: "site" })],
        }),
      ),
    ).toBe("partial");
    expect(
      overallTone(snapshot({ monitors: [monitor({ last_ok: null })] })),
    ).toBe("unknown");
  });
});

it("escapes monitor content in HTML and hydration state", async () => {
  const payload = "</script><script>alert(1)</script>";
  const markup = await render(
    snapshot({ monitors: [monitor({ name: payload })] }),
  );
  expect(markup).not.toContain(payload);
  expect(markup).toContain(
    "&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;",
  );
  expect(markup).toContain("\\u003c/script>");
  expect(markup).not.toContain('"timeout_ms"');
});

it("renders HTTP monitor URLs as escaped external links", async () => {
  const markup = await render(
    snapshot({
      monitors: [
        monitor({ url: "https://example.com/path?a=1&b=2" }),
        monitor({ id: "unsafe", url: "javascript:alert(1)" }),
      ],
    }),
  );
  expect(markup).toContain('href="https://example.com/path?a=1&amp;b=2"');
  expect(markup).toContain('rel="noopener noreferrer"');
  expect(markup).not.toContain('href="javascript:');
});

it("renders uptime totals independently for each time range", async () => {
  const data = snapshot({
    monitors: [monitor()],
    minutes: [
      {
        monitor_id: "api",
        bucket: Math.floor(checkedAt / 60_000) - 1,
        successful: 1,
        total: 2,
      },
    ],
    hours: [
      {
        monitor_id: "api",
        bucket: Math.floor(checkedAt / 3_600_000),
        successful: 3,
        total: 4,
      },
    ],
    days: [
      {
        monitor_id: "api",
        bucket: Math.floor(checkedAt / 86_400_000),
        successful: 9,
        total: 10,
      },
    ],
  });
  for (const [range, percent] of [
    ["minutes", "50.00"],
    ["hours", "75.00"],
    ["days", "90.00"],
  ] as const) {
    const markup = await render(data, { range });
    expect(markup).toContain(`>${percent}% uptime</strong>`);
    const dateLabel = range === "days" ? "Aug 25, 2026" : "UTC";
    expect(markup).toContain(`${dateLabel}: ${percent}% uptime · Failed check`);
  }
});

it.each([
  [100_000, "99.999%"],
  [1_000_000, "99.9999%"],
  [10_000_000, "99.99999%"],
  [250_000, "99.9996%"],
])("preserves near-perfect uptime for %i checks", async (total, expected) => {
  const data = snapshot({
    monitors: [monitor()],
    days: [
      {
        monitor_id: "api",
        bucket: Math.floor(checkedAt / 86_400_000),
        successful: total - 1,
        total,
      },
    ],
  });
  const markup = await render(data, { timeZone: "America/Toronto" });
  expect(markup).not.toContain("100.00%");
  expect(markup).toContain(`>${expected} uptime</strong>`);
  expect(markup).toContain(`>${expected} uptime</span>`);
  expect(markup).toContain(`Aug 25, 2026: ${expected} uptime · Failed check:`);
  expect(await render(data, { locale: "fr" })).toContain(
    `${expected} de disponibilité`,
  );
});

it("shows only the last 90 completed minutes in both bars and totals", async () => {
  const current = Math.floor(checkedAt / 60_000);
  const minutes = Array.from({ length: 90 }, (_, index) => ({
    monitor_id: "api",
    bucket: current - 90 + index,
    successful: 1,
    total: 1,
  }));
  const markup = await render(
    snapshot({
      monitors: [monitor()],
      minutes: [
        ...minutes,
        { monitor_id: "api", bucket: current - 91, successful: 0, total: 100 },
        { monitor_id: "api", bucket: current, successful: 0, total: 100 },
      ],
    }),
    { range: "minutes" },
  );
  expect(markup.match(/aria-label="[^"]+: 100\.00% uptime"/g)).toHaveLength(90);
  expect(markup).toContain(">100.00% uptime</strong>");
  expect(markup).not.toContain("Failed check");
  expect(markup).not.toContain("08:00 PM UTC:");
});

it("preserves missing minute buckets and uses the configured tooltip time zone", async () => {
  const markup = await render(
    snapshot({
      monitors: [monitor()],
      minutes: [
        {
          monitor_id: "api",
          bucket: Math.floor(checkedAt / 60_000) - 2,
          successful: 1,
          total: 1,
        },
      ],
    }),
    { range: "minutes", timeZone: "America/Toronto" },
  );
  expect(markup).toContain('aria-label="Aug 25, 2026, 03:59 PM EDT: No data"');
  expect(markup).toContain(
    'aria-label="Aug 25, 2026, 03:58 PM EDT: 100.00% uptime"',
  );
  expect(markup).toContain('role="tooltip"');
});

it("includes failed check duration in uptime tooltips", async () => {
  const markup = await render(
    snapshot({
      monitors: [monitor()],
      hours: [
        {
          monitor_id: "api",
          bucket: Math.floor(checkedAt / 3_600_000),
          successful: 0,
          total: 65,
        },
      ],
    }),
    { range: "hours" },
  );
  expect(markup).toContain("0.00% uptime · Failed checks: 1 hour 5 minutes");
});

it("server-renders localized branding, controls and hydration state", async () => {
  const markup = await render(snapshot(), { locale: "fr" });
  expect(markup).toContain('lang="fr"');
  expect(markup).toMatch(/<title[^>]*>Krak \| Statut<\/title>/);
  expect(markup).toMatch(
    /<a[^>]*href="\/"[^>]*>\s*<div[^>]*data-slot="app-brand"/,
  );
  expect(markup).toMatch(/data-slot="app-brand-label"[^>]*>Krak<\/span>/);
  expect(markup).toMatch(/data-slot="app-brand-subtitle"[^>]*>Statut<\/span>/);
  expect(markup).toContain("Dernière mise à jour :");
  expect(markup).toContain("Tous les systèmes sont opérationnels");
  expect(markup).toContain("Disponibilité des systèmes");
  expect(markup).toContain('aria-label="Période de disponibilité"');
  expect(markup).toContain('aria-pressed="true"');
  expect(markup).toContain(">Minutes</button>");
  expect(markup).toContain(">Heures</button>");
  expect(markup).toContain(">Jours</button>");
  expect(markup).toContain('type="application/json" id="state"');
  expect(markup).toContain('src="/status.js"');
});

it("groups monitors and calculates a weighted group aggregate", async () => {
  const day = Math.floor(checkedAt / 86_400_000);
  const markup = await render(
    snapshot({
      monitors: [monitor(), monitor({ id: "site", name: "Site", last_ok: 0 })],
      days: [
        { monitor_id: "api", bucket: day, successful: 3, total: 3 },
        { monitor_id: "site", bucket: day, successful: 0, total: 1 },
      ],
    }),
  );
  expect(markup).toContain(">Apps</h3>");
  expect(markup).toContain("1/2 operational");
  expect(markup).toContain("75.00% uptime");
  expect(markup).toContain("90-day aggregate");
  expect(
    markup.match(/<section[^>]*aria-labelledby="service-group-/g),
  ).toHaveLength(1);
});
