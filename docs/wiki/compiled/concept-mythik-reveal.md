---
id: concept-mythik-reveal
title: Mythik Reveal - live runtime context for AI agents
kind: concept
sources: [docs/consumer/ai-context.md#mythik-reveal-live-context-for-ai-agents, docs/consumer/reference-doc.md#mythik-reveal--live-runtime-context-for-ai-agents]
---

# Mythik Reveal

Mythik Reveal lets a running Mythik app expose its live contract, state,
actions, diagnostics, environment, and render errors as structured
context for AI agents.

Reveal is for runtime truth. It complements the normal spec workflow:

- `manifest` and `elements` read stored specs.
- `lint` and `validate` check candidate specs.
- `patch --from-file` writes validated changes.
- Reveal reads the app that is actually running.

Use Reveal before guessing when a runtime symptom is visible: a button
does not fire, a screen renders the wrong branch, a dataSource fails,
a render error appears, or React Native behaves differently from web.

## What Reveal exposes

Reveal context can include:

- renderer and platform (`react`, `react-native`, `android`, etc.)
- app and environment metadata
- mounted spec summary
- selected screen or element context
- resolved public props and element dependency paths
- selected state paths, with redaction
- render errors and warnings
- action, transaction, dataSource, navigation, lifecycle, and render
  error events
- patch target metadata when available
- redaction and truncation metadata

## Security contract

Reveal is development tooling.

- Do not enable it in production.
- Do not commit or publish Reveal tokens.
- Use narrow `includeStatePaths`.
- Redact `/auth`, `/secrets`, tokens, passwords, API keys, and session
  values.
- Memoize React and React Native `reveal` config objects so bridge
  clients stay stable across renders.

## Related articles

- [[@cli-reveal]]
- [[@cli-existing-spec-edit-loop]]
- [[@concept-debugging-runtime-pointers]]
- [[@concept-render-error-visibility]]

## Sources

- `docs/consumer/ai-context.md`
- `docs/consumer/reference-doc.md`
