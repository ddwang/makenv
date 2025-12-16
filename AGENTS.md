# Repository Guidelines

## Project Structure

- `src/`: TypeScript source (ESM). Entry point is `src/cli.ts`.
- `tests/`: Vitest tests (`tests/**/*.test.ts`).
- `dist/`: build output from `tsc` (generated; do not edit).
- `package.json`: scripts and CLI bin mapping (`makenv` → `dist/cli.js`).

## Build, Test, and Development Commands

- `npm install`: install dependencies.
- `npm run build`: compile TypeScript to `dist/`.
- `npm start`: run the built CLI (`node dist/cli.js`).
- `npm test`: run tests once (Vitest).
- `npm run test:watch`: run tests in watch mode.
- `npm run dev`: watch/compile during development.
- `npm run typecheck`: type-check without emitting.

Local CLI usage example:
- `npm run build && npm link` then run `makenv generate`.

## Coding Style & Conventions

- Keep changes small and consistent with existing code.
- TypeScript is `strict` (`tsconfig.json`); prefer explicit types at boundaries.
- ESM + NodeNext resolution: use `.js` extensions in TS imports (compiled output is ESM).
- Naming:
  - Files: `lowercase.ts` (e.g., `validator.ts`, `wizard.ts`).
  - Tests: `<area>.test.ts`.

## Testing Guidelines

- Add/adjust tests for behavior changes; keep tests focused and deterministic.
- Prefer table-driven tests (`it.each(...)`) for validators/parsers.
- Run `npm test` before opening a PR.

## Commit & Pull Request Guidelines

- Use clear, imperative commit messages; Conventional Commits are preferred (`feat:`, `fix:`, `chore:`).
- PRs should include:
  - a short description of behavior change
  - a CLI example (`makenv generate ...`) when user-facing
  - tests covering bug fixes or new behavior

## Security & Configuration

- Never commit real `.env` files or secrets.
- Use templates (`sample.env` / `.env.example`) and pass values via CLI flags or a local, untracked vars file.
