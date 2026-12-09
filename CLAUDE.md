# Claude Code

@AGENTS.md

## Notes for Claude Code
- Skills load on demand: `helm-tools` (browsers, databases, sign-in), `ux-check` (UI/UX workflows),
  `helm-supabase`, `helm-sentry`, `finish-task`. Agents for independent review are in `.claude/agents/`.
- Use native Plan/Explore for broad research; brief subagents fully (they cannot ask you questions).
- Run slow commands (`build`, full `test`) in the background to a log file and read the log.
- One task per session; `/clear` between tasks.
