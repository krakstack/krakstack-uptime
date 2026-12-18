# KrakStack Uptime

Read `AGENTS.md` in the `@krakstack` reference, or use the [shared guide on GitHub](https://github.com/krakcons/krakstack/blob/main/AGENTS.md). Read `PROJECT_AGENTS.md` if present. Local rules take precedence.

- This is a Cloudflare Worker with server-rendered Effect UI and D1. Keep changes compatible with the Workers runtime and escape dynamic HTML. Use Vite to build the browser assets and Paraglide messages.
- Keep both `status.config.json` and `status.internal.json` valid. Preserve monitor IDs to retain D1 history, and add a new numbered migration for D1 schema changes.
- Do not modify, delete, or commit `.alchemy/` state. Run deploy or destroy commands only when explicitly requested.
- Keep behavior tests in `test/`. Use `bun run typecheck` for TypeScript checks.
