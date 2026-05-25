# Changelog

All notable public changes to Mythik are documented in this file.

## Unreleased

No changes yet.

## 0.2.1

Post-0.2.0 hardening focused on AI-agent reliability, real app feedback,
and reusable spec authoring patterns.

### Added

- Added Mythik Sentinel, an advisory CLI guardrail that detects fresh
  agent sessions and repeated full-replacement intent, then surfaces
  machine-readable `protocol.warnings` so agents can realign to the
  canonical `manifest -> elements -> patch -> validate` workflow.
- Added no-diff skipping for identical `push --replace` writes so agents
  do not create needless new versions when a full-spec replacement is
  byte-equivalent after canonicalization.
- Added framework URL resolution through `apiBaseUrl` / URL resolver
  plumbing across runtime fetch surfaces, including dispatcher actions,
  data sources, editor saves, framework fetch, React hosts, and React
  Native hosts.
- Added repeat layout support so repeated children can be arranged through
  framework-managed layout instead of each screen manually wrapping repeated
  items.
- Added interactive text behavior so text elements can participate in
  click and keyboard activation workflows when an action is attached.

### Changed

- Hardened API/auth URL handling around resolved absolute URLs: guards see
  the resolved URL, invalid base URLs fail early, and bearer propagation is
  constrained to the configured trusted origin/domain contract.
- Unified host icon rendering so web and React Native hosts can register a
  renderer once and have icons resolve consistently across primitives and
  action-driven UI such as notifications.
- Tightened primitive prop validation so invalid prop values are rejected
  by the framework contract instead of drifting into renderer-specific
  behavior.
- Clarified docs and the compiled LLM wiki for reusable styling: variants
  are for visual slots, while prop-bearing patterns such as table
  `headerStyle` / `rowStyle`, `columns`, actions, and composed chips should
  use templates or custom elements.

### Fixed

- Fixed contract URL template extraction for leading path parameters so
  contract generation preserves parameterized routes correctly.
- Fixed React DOM output so internal renderer props such as `_tokens` do
  not leak onto rendered `stack` DOM nodes.
- Fixed React Native select option matching so numeric and boolean option
  values normalize consistently.
- Fixed React Native notification icons so notifications created from
  actions render through the host icon pipeline.

## 0.2.0

Release focused on agent-safe Mythik editing. This release introduces the
Agent Protocol and Mythik Reveal as public AI-agent workflows, and makes CLI
spec writes strict by default so persisted changes are explicit, versionable,
and reviewable.

### Added

- Added Mythik Reveal documentation across the public surface so agents
  know how to inspect a running app through the local Reveal Bridge
  before guessing about runtime behavior.
- Added `mythik agent context` and `mythik agent init` to generate
  project-local AI agent operating instructions for Codex, Claude, and
  generic agents.

### Changed

- **BREAKING:** CLI and API spec writes are strict by default. Existing
  specs require explicit `--replace`, and persisted writes require
  `--author <name>` for versioned stores or explicit `--allow-unversioned`
  for intentionally unversioned stores. Machine-readable failures use
  `MYTHIK_AGENT_*` protocol codes.
- Agent-facing docs now distinguish store-backed validation from
  local-file linting and recommend TOON for token-efficient reads where
  supported.

Migration: update scripts that call `mythik push` or `runPush` to pass
`--author <name>` for normal persisted writes, or `--allow-unversioned`
only when the project intentionally has no versioned store. Use `--replace`
only for intentional full-spec replacement.

## 0.1.5

Release focused on React Native public preview readiness and package
positioning alignment.

### Added

- Added `mythik-react-native` to the synchronized public package line as a public preview surface for Expo and React Native.
- Added an explicit React Native primitive support matrix through `REACT_NATIVE_PRIMITIVE_SUPPORT` and `getReactNativePrimitiveSupport()`.
- Added React Native package guidance for Expo SDK 52, 53, and 54, including the required native peer install order and `react-native-worklets` peer.

### Changed

- Aligned public READMEs with the current Mythik positioning: **AI-first JSON-native app framework**.
- Tightened React Native peer ranges around the tested Expo / React Native / Reanimated / Worklets matrix.
- Replaced DOM-dependent SVG sanitization in the core package with a platform-safe sanitizer suitable for browser and React Native bundles.
- Kept `$platform` platform-specific rendering responsive to `/ui/device/platform` changes by tracking it in render dependency scans.

### Fixed

- Fixed React Native / Expo notification IDs in runtimes where `crypto.randomUUID()` is unavailable.
- Fixed React Native modal and drawer behavior on Android, including centered modal layout and full system-bar overlay coverage.
- Fixed React Native accessibility role regressions by avoiding invalid native role values while preserving accessible labels.

## 0.1.4

Patch release focused on install-surface hygiene and runtime diagnostics.

### Changed

- Moved SQL adapters (`mssql`, `pg`, `mysql2`, and `better-sqlite3`) from installed-by-default optional dependencies to optional peer dependencies. Browser-only installs no longer pull database drivers; SQL-backed stores and servers install the selected driver explicitly.

### Added

- Added `fetch.params.errorTarget` so direct `fetch` actions can write HTTP/network failures to a screen-owned error path and clear that path on success. This gives critical `initialActions` screen loads a first-class visible error contract without relying only on global `/ui/lastError`.
- Added `select.props.labelKey` and `select.props.valueKey` for catalog-shaped option rows such as `{ id, name }`.
- Added install-command metadata to missing SQL driver errors so optional peer dependency failures point directly to the required package.

### Fixed

- Hardened `select` option normalization so malformed option data renders disabled diagnostics instead of crashing or producing blank clickable rows.
- Documented SQLite's native `better-sqlite3` install path so transitive native-build warnings are understood as adapter-level warnings, not Mythik runtime failures.

## 0.1.3

Compatible release for the `0.1.x` line. This expands the database foundation
with generic SQL drivers and stores while preserving the existing public package
contracts.

### Added

- Added a dialect-aware SQL boundary under `mythik/server` with drivers for SQL Server, PostgreSQL, MySQL, and SQLite.
- Added generic SQL-backed spec stores: `SqlSpecStore`, `SqlVersionedSpecStore`, and `SqlEnvironmentStore`.
- Added canonical SQL store DDL plus `mythik init-store --dialect <sqlserver|postgres|mysql|sqlite>` for explicit table initialization and `--dry-run` review.
- Extended the CLI store resolver so `manifest`, `elements`, `patch`, `validate`, versioned stores, and environment stores work against SQL Server, PostgreSQL, MySQL, and SQLite with one edit loop.
- Added dialect-aware `mythik-server` support for generated CRUD, catalogs, auth provider queries, scope filters, pagination, totals, query endpoints, and spec serving.
- Added integration and smoke coverage across real SQL-backed workflows, including SQLite, SQL Server, PostgreSQL, and MySQL validation paths.

### Changed

- Moved SQL Server runtime access onto the same SQL driver boundary used by the new dialects while keeping SQL Server compatibility stores available from `mythik/server`.
- Kept the browser-safe `mythik` entry free of Node-only SQL imports; SQL drivers and stores remain behind `mythik/server`.
- Declared SQL adapters (`mssql`, `pg`, `mysql2`, and `better-sqlite3`) as optional dependencies of `mythik`. npm and pnpm install them by default unless optional dependencies are omitted.
- Generated MySQL upsert SQL now targets MySQL 8.0.19+.

### Fixed

- Hardened MySQL insert/update responses for non-`RETURNING` behavior by selecting inserted or updated records back through the primary key path.
- Hardened SQL generation and execution edge cases: table overrides, safe scope-filter composition, deterministic pagination fallback, SQL Server aggregate `ORDER BY` stripping, SQL store initialization, timestamp binding, transaction behavior, and shared-driver cleanup in CLI stores.
- Hardened expression and action contracts: dotted `$let` references for `$ref` and `$template`, `params.skipIf` dispatch-time guards, and event arrays containing both actions and transactions.

### Documentation

- Refreshed `docs/consumer`, bundled docs, package READMEs, and the compiled LLM wiki with the new multi-database, SQL-store, CLI, event-binding, and expression contracts.

## 0.1.2

Patch release focused on published-package hardening.

- Fixed DNA numeric seed normalization so legacy `0-100` values such as `roundness: 79` normalize the same way during initial AppSpec load and runtime `updateTokens`.
- Fixed transaction rollback error handling so `/tx/error` is written after rollback and preserves backend error details (`message`, `code`, HTTP `status`, raw `data`) plus custom `Error` properties.
- Fixed scoped offset-pagination totals for generated counts by applying `scopeFilter` before `COUNT(*)`, so `total` matches the same tenant/role slice as returned rows.
- Added `{{scopeWhere[:alias]}}` and `{{scopeAnd[:alias]}}` macros for custom `endpoint.count` SQL with `scopeFilter`, including bypass-role expansion to an empty clause.

## 0.1.1

Patch release for package identity and install-surface alignment.

- Updated workspace package versions and README install examples to the `0.1.1` public package line.
- Kept package names aligned with the public npm surface: `mythik`, `mythik-react`, `mythik-cli`, `mythik-server`, and `mythik-react-native`.

## 0.1.0

Initial public release.

- Published the public npm package surface: `mythik`, `mythik-react`, `mythik-cli`, `mythik-server`, and `mythik-react-native`.
- Added the core spec runtime, state store, expression engine, action dispatcher, validation rules, spec stores, versioning, and editor session infrastructure.
- Added the React runtime with `MythikApp`, built-in primitives, app navigation, auth integration, forms, data sources, transactions, uploads, exports, and runtime diagnostics.
- Added the `spatial-map` primitive for generic SVG-based spatial editors, including selection, item and zone editing, snap/guides, resize/rotate, polygon zone editing, and JSON-first persistence hooks.
- Added the CLI write gate for safe spec workflows: manifest inspection, element inspection, push, patch, validate, lint, history, rollback, promotion, and programmatic API support.
- Added the declarative REST server package for `ApiSpec`-driven endpoints, auth policy, catalogs, CRUD, row-level scope, and server validation.
- Documented React Native as preview while the web, CLI, core, and server packages are the primary public surface.
