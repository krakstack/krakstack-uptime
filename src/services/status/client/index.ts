import { Layer } from "effect";
import { UiHttpApi } from "effect/ui";
import { UptimeApiClient } from "../../../api-client.ts";
import { UptimeApi } from "../../../api.ts";

export class GetStatusReport extends UiHttpApi.QueryService<GetStatusReport>()(
  "uptime/GetStatusReport",
  {
    api: UptimeApi,
    client: UptimeApiClient,
    group: "status",
    endpoint: "report",
    staleTime: "15 seconds",
    refetchInterval: "15 seconds",
  },
) {}

export const statusBrowserLayer = GetStatusReport.layer.pipe(
  Layer.provide(UptimeApiClient.layer),
);
