import { HttpApi, OpenApi } from "effect/http-api";
import { StatusApiGroup } from "./services/status/api.group.ts";

export const UptimeApi = HttpApi.make("UptimeApi")
  .annotateMerge(
    OpenApi.annotations({
      title: "KrakStack Uptime API",
      description: "Current monitor status and aggregated uptime history.",
    }),
  )
  .add(StatusApiGroup)
  .prefix("/api");
