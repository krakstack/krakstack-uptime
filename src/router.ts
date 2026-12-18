import { Route } from "effect/ui";

export const statusPath = "/";
export const AppRoute = Route.union({ Status: Route.make(statusPath) });
