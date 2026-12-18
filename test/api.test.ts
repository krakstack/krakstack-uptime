import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { uptimeApiLayer } from "../src/api-handler.ts";

describe("Uptime API", () => {
  it("serves the status report and documents its public URL", async () => {
    const report = {
      snapshot: { monitors: [], minutes: [], hours: [], days: [] },
      generatedAt: 0,
    };
    const { handler, dispose } = HttpRouter.toWebHandler(
      uptimeApiLayer(Effect.succeed(report)).pipe(
        Layer.provide(HttpServer.layerServices),
      ),
      { disableLogger: true },
    );

    try {
      const status = await handler(
        new Request("https://example.com/api/status"),
      );
      expect(status.status).toBe(200);
      expect(status.headers.get("cache-control")).toBe("no-store");
      expect(await status.json()).toEqual(report);

      const spec = await handler(
        new Request("https://example.com/api/openapi.json"),
      );
      expect(spec.status).toBe(200);
      expect(await spec.json()).toMatchObject({
        paths: { "/api/status": { get: {} } },
      });

      const docs = await handler(new Request("https://example.com/api/docs"));
      expect(docs.status).toBe(200);
      expect(docs.headers.get("content-type")).toContain("text/html");
    } finally {
      await dispose();
    }
  });
});
