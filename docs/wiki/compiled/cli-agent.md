---
id: cli-agent
title: `mythik agent` - project-local AI operating context
kind: cli
sources: [docs/consumer/ai-context.md#cli-workflow, docs/consumer/reference-doc.md#rule-297]
---

# `mythik agent`

`mythik agent` installs and refreshes project-local instructions for AI
agents working in a Mythik project.

Use it when a fresh agent joins a project, before asking the agent to
create or modify specs.

## Commands

```bash
mythik agent init codex
mythik agent init claude
mythik agent init all
mythik agent context --app <app-id> --include-screens --out .mythik/agent/context.md
```

`agent init` creates thin adapter files such as `AGENTS.md` and
`CLAUDE.md`, plus shared instructions under `.mythik/agent/`.

`agent context` generates the project-specific operating map from the
active Mythik store. It can include AppSpec structure, screens, API
specs, commands, storage configuration, and safety rules.

## Required agent loop

Existing stored specs stay on:

```text
manifest -> elements -> patch --from-file --author -> validate -> verify
```

`push` is for new specs or intentional full replacement. Existing
specs require explicit `--replace`. Persisted writes require
`--author <name>` for versioned stores or explicit
`--allow-unversioned` for intentionally unversioned stores.

## Source of truth

The active Mythik store is the source of truth. Local spec files are
drafts, snapshots, migrations, backups, or fixtures unless the project
intentionally uses a file store.

Use `mythik lint` for local drafts, replacement files, bulk
imports/migrations, and relevant consumer code changes. Use TOON for
large reads when supported.

## Related articles

- [[@concept-agent-context-protocol]]
- [[@cli-existing-spec-edit-loop]]
- [[@cli-manifest]]
- [[@cli-elements]]
- [[@cli-patch]]
- [[@cli-push]]
- [[@cli-toon]]
- [[@cli-lint]]
- [[@cli-reveal]]

## Sources

- `docs/consumer/ai-context.md`
- `docs/consumer/reference-doc.md`
