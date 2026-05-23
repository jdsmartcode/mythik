---
id: concept-agent-context-protocol
title: Mythik Agent Context and Agent Protocol
kind: concept
sources: [docs/consumer/ai-context.md#required-edit-loop-for-existing-specs, docs/consumer/ai-context.md#rule-100, docs/consumer/reference-doc.md#rule-297]
---

# Mythik Agent Context and Agent Protocol

Mythik Agent Context is the project-specific operating map an AI agent
reads before editing a Mythik app.

Agent Protocol is the mandatory write discipline that keeps the agent
on the validated Mythik workflow instead of drifting into full-spec
rewrites, direct database edits, or stale local files.

## Why it exists

Fresh AI agents often know how to edit JSON but not how Mythik wants
stored specs to be changed. The protocol makes the correct behavior
local, explicit, and repeatable:

- inspect stored structure with `manifest`
- inspect exact target nodes with `elements`
- write a small RFC 6902 patch file
- apply with `patch --from-file --author`
- validate
- verify with `manifest`, `elements`, browser smoke, or Reveal

## Store-backed source of truth

For DB-backed Mythik projects, the active store is the source of
truth. Local spec files are drafts, snapshots, migrations, backups, or
fixtures. They are not the canonical document unless the project has
intentionally configured a file store.

This prevents the common failure where an agent patches the database
correctly, then overwrites the result from an older local `spec.json`.

## Strict write intent

Persisted writes are strict by default:

- Existing full-spec replacement requires `--replace`.
- Normal persisted writes use `--author <name>`.
- `--allow-unversioned` is only for intentionally unversioned stores.

These guardrails preserve version history and make destructive writes
explicit.

## Relationship to Reveal

Agent Protocol edits stored specs. Mythik Reveal inspects the running
app.

Use both:

- `manifest` / `elements` / `patch` to change the stored contract.
- `reveal current`, `reveal screen`, or `reveal element` to understand
  runtime state, resolved props, warnings, render errors, and events
  before guessing.

## Related articles

- [[@cli-agent]]
- [[@cli-existing-spec-edit-loop]]
- [[@cli-versioning-author]]
- [[@cli-reveal]]
- [[@concept-mythik-reveal]]
- [[@concept-source-of-truth-references]]
- [[@pattern-push-vs-patch]]

## Sources

- `docs/consumer/ai-context.md`
- `docs/consumer/reference-doc.md`
