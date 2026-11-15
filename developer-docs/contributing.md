# Contributing

Use Bun 1.4.4 or newer; CI pins the same version as `.bun-version`. Do not use npm or npx.

```sh
bun install --frozen-lockfile
cd lambda
bun install --frozen-lockfile
cd ..
bun run lint
bun test
bun dev
```

AI features also require `bun run dev:server` and server-side provider keys; see the root README.

Before committing:

```sh
bun run lint:fix
bun test
bun run typecheck
bun run build
bun run --cwd lambda build
```

`bun test` is the canonical test runner. `bun run test:ui` starts Vitest's optional UI. Audio mocks check graph behavior, not rendered sound; use real browser checks for synthesis and conversion changes.

Keep changes small, use strict TypeScript, and reuse existing helpers. Keep pure processing functions in `src/audio/` or `src/utils/`; browser resource lifetimes belong with their callers. Add regression tests for non-trivial fixes. New features need a concise specification in `docs/features/`. Renew existing docs when behavior changes.

Commit messages are one line describing what changed and why. Stage only intended changes. A push to `main` triggers the deployment workflow; CI must pass before deployment.

The scoped minimatch override and DOMPurify override keep indirect dependencies patched. Monaco and its JSON workers are bundled locally and loaded when the editor opens; their versions come from `bun.lock`. Review overrides when updating their parent packages.
