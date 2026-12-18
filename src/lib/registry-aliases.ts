import { Effect, Path } from "effect";

// The registry's published HTML components import the host's menu and class helper.
export const registryAliases = () =>
  Effect.runSync(
    Path.Path.use((path) =>
      path.fromFileUrl(new URL(import.meta.url)).pipe(
        Effect.map((file) => {
          const lib = path.dirname(file);
          return { "@": path.dirname(lib), cn: path.join(lib, "cn.ts") };
        }),
      ),
    ).pipe(Effect.provide(Path.layer)),
  );
