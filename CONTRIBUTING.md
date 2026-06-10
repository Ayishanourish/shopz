# Contributing

## Branching

- `main` — always deployable. Protected. PRs only, squash-merged.
- Feature branches: `feat/short-name`, `fix/short-name`, `chore/short-name`.

## Commits

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <subject>

[optional body]
[optional footer(s)]
```

Common types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`, `ci`.

Examples:

```
feat(api): add password reset endpoint
fix(web): correct cart total when quantity is updated
chore(deps): bump fastify to 4.28.1
```

The commit message style isn't just cosmetic — release notes and changelogs are
generated from these in later phases.

## Pre-commit hook

Husky runs `lint-staged` on every commit:

- ESLint (with `--fix`) on staged TS/TSX
- Prettier on staged JSON/MD/YAML

If a hook blocks your commit, fix the underlying issue. Don't bypass with
`--no-verify` unless an actual hook bug is the problem (then file an issue).

## PR checklist

- [ ] Tests added or updated for behavioral changes
- [ ] `pnpm typecheck` and `pnpm lint` pass locally
- [ ] No secrets committed (search for `sk_`, `whsec_`, `AKIA`, etc.)
- [ ] User-facing changes have an entry in the PR description
- [ ] Breaking changes call out the migration path

## Adding a dependency

Prefer the smallest, best-maintained option. Before adding:

1. Does the std lib / existing dep already do this?
2. License compatible? (MIT/Apache/ISC = yes; AGPL = ask.)
3. How many transitive deps does it pull in? (`pnpm why`)
4. Last commit < 12 months ago?

## ADRs

Architecture Decision Records live in [`docs/adr/`](docs/adr/). Add one when:

- Choosing between two real alternatives (Fastify vs Express, RDS vs Aurora)
- Reversing a previous decision
- Locking in a non-obvious tradeoff

Use the next sequential number (`0002-...`) and start from
[`0001-record-architecture-decisions.md`](docs/adr/0001-record-architecture-decisions.md)
as the template.
