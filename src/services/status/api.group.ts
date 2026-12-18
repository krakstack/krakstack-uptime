import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  OpenApi,
} from "effect/http-api";
import { StatusReport } from "./schema.ts";

export const StatusApiGroup = HttpApiGroup.make("status")
  .annotate(OpenApi.Description, "Monitor availability and uptime history.")
  .add(
    HttpApiEndpoint.get("report", "/status", {
      success: StatusReport,
      error: HttpApiError.InternalServerError,
    }).annotateMerge(
      OpenApi.annotations({
        summary: "Get the current status report",
        description: "Returns the latest monitor status and aggregated uptime.",
      }),
    ),
  );
