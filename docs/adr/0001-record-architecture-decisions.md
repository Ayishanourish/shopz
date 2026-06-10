# 1. Record architecture decisions

Date: 2026-05-07

## Status

Accepted.

## Context

Decisions get made in Slack threads, PRs, and offsites. Six months later nobody
remembers _why_ we picked Fastify over Express, or why money is in cents.
The cost is high: people relitigate settled questions, or worse, change them
without realizing why they were that way.

## Decision

We keep an Architecture Decision Record (ADR) per non-trivial decision.
Format inspired by Michael Nygard's original proposal:

- Title (the decision in one line)
- Status (proposed / accepted / superseded)
- Context (the problem; what we know)
- Decision (what we chose)
- Consequences (good and bad — be honest)

Files live in `docs/adr/` and are numbered sequentially.

## Consequences

- Onboarding is faster: a new contributor reads ADRs to understand "the why".
- Reversing a decision is documented (mark old one Superseded, write a new one).
- Cost: someone has to write them. Worth it.
