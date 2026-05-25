---
id: concept-templates-vs-variants
title: Templates vs Variants — decision table
kind: concept
sources: [docs/consumer/ai-context-patterns.md#reusable-components--templates--variants]
---

# Templates vs Variants — when to pick which

Two underused reuse mechanisms. **Use them before duplicating style blocks.**

## Decision table

| Situation | Pick |
|---|---|
| Same primitive type, different style set | `tokens.components.{type}.{variant}` |
| Primitive style plus repeated primitive props such as table `headerStyle` / `rowStyle` | `appSpec.templates` |
| Composite (custom type wrapping primitive + children slot) | `appSpec.templates` |
| Style varies by state (hover/active/focus) | Variants (built-in state slots) |
| Parametrized via props + children | Templates (with `$prop` + `$children`) |

## Trade-off

- **Variants are lightweight** and integrate natively with primitive
  rendering. Prefer when you only vary style, hover, active, focus,
  transition, or animations.
- **Templates are more flexible** but more verbose. Use when you compose
  structure or need reusable primitive props beyond visual slots.

## Important boundary

`tokens.components` variants do not carry arbitrary primitive props.
For example, a `table` variant is not the right place for `headerStyle`,
`rowStyle`, `columns`, `pagination`, `selection`, `groupBy`, or
`onRowClick`. Those are primitive props, not variant visual slots.

Use a template when the repeated pattern needs those props:

- `box.tableCard` variant for the shared panel shell.
- `ops-table` template for the actual table with shared `headerStyle`
  and `rowStyle`.
- `$prop` pass-through for screen-specific `data`, `columns`, actions,
  pagination, selection, grouping, and empty states.

## Example — variant (style-only)

```json
"tokens": {
  "components": {
    "button": {
      "ctaPulse": {
        "style": { "background": { "$token": "colors.primary" } },
        "animations": {
          "ambient": { "recipe": "pulse-primary" },
          "hover": { "recipe": "lift" }
        }
      }
    }
  }
}
```

Use: `{ "type": "button", "props": { "variant": "ctaPulse", "label": "..." } }`.

## Example — template (composite)

```json
"templates": {
  "button-pulse-cta": {
    "type": "button",
    "defaults": { "variant": "primary" },
    "props": { "label": { "$prop": "label" } },
    "style": { "background": "linear-gradient(135deg, #6366f1, #8b5cf6)", "padding": { "$prop": "padding" } },
    "animations": { "ambient": { "recipe": "pulse-primary" } },
    "children": ["$children"]
  }
}
```

Use: `{ "type": "button-pulse-cta", "props": { "label": "Sign Up", "padding": "10px 20px" } }`.

## Example -> table chrome template

```json
{
  "tokens": {
    "components": {
      "box": {
        "tableCard": {
          "style": {
            "backgroundColor": "#FFFFFF",
            "border": "1px solid #E2E8F0",
            "borderRadius": 16,
            "padding": 12
          }
        }
      }
    }
  },
  "templates": {
    "ops-table": {
      "type": "table",
      "props": {
        "data": { "$prop": "data" },
        "columns": { "$prop": "columns" },
        "headerStyle": { "minHeight": 44, "background": "#F8FAFC" },
        "rowStyle": {
          "base": { "minHeight": 43 },
          "hover": { "backgroundColor": "#F8FAFC" }
        },
        "pagination": { "$prop": "pagination" },
        "onRowClick": { "$prop": "onRowClick" }
      }
    }
  }
}
```

Use the card variant around the template:

```json
{
  "type": "box",
  "props": { "variant": "tableCard" },
  "children": ["orders-table"]
}
```

## Animations cascade across both

`animations` declared at any of these levels merges via the cascade —
identity → variant → elementDef → template → element. See
[[@concept-animation-cascade]].

## Related concepts

- [[@concept-templates]]
- [[@concept-component-variants]]
- [[@concept-animation-cascade]]
- [[@antipattern-style-block-duplication]]

## Sources (raw)

- `docs/consumer/ai-context-patterns.md § Reusable Components — Templates + Variants`
