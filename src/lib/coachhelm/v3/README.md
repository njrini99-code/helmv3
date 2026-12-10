# CoachHelm v3

**v3 is the canonical CoachHelm engine.** New generators, composite insights,
counterfactuals, genome, goals, intent, LLM composition, chat, qualifying,
ranking and visibility code belongs here.

The engine's entry and plumbing live in `../core` (formerly `../v2`, renamed
2026-12-10): the post-round trigger, the orchestrator that runs these
generators, the gate, and `insights/types` and `insights/upsert`, which 25 files
in this folder import. The layout is in [`../README.md`](../README.md).
