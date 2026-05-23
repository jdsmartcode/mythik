---
id: cli-reveal
title: `mythik reveal` - live runtime context
kind: cli
sources: [docs/consumer/ai-context.md#mythik-reveal-live-context-for-ai-agents, docs/consumer/reference-doc.md#mythik-reveal--live-runtime-context-for-ai-agents]
---

# `mythik reveal`

`mythik reveal` connects the CLI to a running Mythik app through a
local Reveal Bridge.

Start the bridge:

```bash
mythik reveal start --port 17373
```

The command prints:

```text
MYTHIK_REVEAL_URL=http://127.0.0.1:17373
MYTHIK_REVEAL_TOKEN=<generated-token>
```

Pass those values into the host app's development-only `reveal` config.

## Query commands

```bash
mythik reveal apps --json
mythik reveal context --app my-app
mythik reveal current --app my-app
mythik reveal screen dashboard --app my-app
mythik reveal element save-button --app my-app
```

`apps` lists connected sessions. `context` asks for the full app
context. `current`, `screen`, and `element` scope the request.

For Android emulator smoke, reverse the bridge port before loading the
native app:

```bash
adb reverse tcp:17373 tcp:17373
```

## Agent rule

If a running Mythik app misbehaves and Reveal is available, the agent
should inspect Reveal context before proposing a patch. This avoids
debugging from stale pulled specs, screenshots, or source-code
assumptions.

## Related articles

- [[@concept-mythik-reveal]]
- [[@cli-existing-spec-edit-loop]]
- [[@cli-docs]]

## Sources

- `docs/consumer/ai-context.md`
- `docs/consumer/reference-doc.md`
