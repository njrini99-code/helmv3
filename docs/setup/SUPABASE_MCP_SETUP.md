# Supabase MCP setup

This page used to describe a Cursor `.cursor/mcp.json` setup. That is no
longer how this repo connects to Supabase.

- **Configuration:** one Supabase tool, the claude.ai Supabase connector
  (owner, 2026-12-09). Sign in once in claude.ai Settings, Connectors; Claude
  Code picks it up as `claude.ai Supabase`. It reaches production
  (`qmnssrrolpinvwjjnufo`) and staging (`ybmwektreyrwjscxlogv`) by `project_id`.
  `.mcp.json` defines no Supabase server. Never put an access token in a config file.
- **Usage, traps and judgment:** the `helm-supabase` skill
  (`.agents/skills/helm-supabase/SKILL.md`) covers connected database access,
  key precedence, row caps and applied-vs-recorded migrations.
- **Production changes:** follow AGENTS.md "Database" and
  `docs/operations/APPLY_PATH.md`.
