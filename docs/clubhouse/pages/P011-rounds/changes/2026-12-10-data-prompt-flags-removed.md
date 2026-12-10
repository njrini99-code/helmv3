# P011 — Changelog

## 2026-12-10 — Rounds: the CoachHelm data prompts lose their flags

```text
Design package: none (flag removal; production already ran these on)
PR/commit: agent/flags-w4-rest
Contract IDs: CH-11960, CH-11961, CH-11962
Actions: none
Data impact: none
Held items: none
```

### Changed

- `coachhelm_data_gap_prompt_v1` and `coachhelm_data_prompts_v2` are gone from
  the code. The putt-miss ask, the recovery tap and the course nudge are on
  for every player; the HELM_COACHHELM_TEAMS canary still narrows them when
  it is set (`lib/coachhelm/canary.ts` `isCoachHelmCanaryOpen`).
- `lib/golf/data-prompts/flag.ts` became `lib/golf/data-prompts/canary.ts`
  (the canary read alone); `routes/round-new.tsx` and
  `routes/round-continue.tsx` import it from there. Comments naming the flags
  are updated.

### Why

- Production ran with these flags on while local development ran with them
  off, so audits on `next dev` did not match production.

### Verification

- Targeted vitest on the changed suites, eslint on changed files,
  `npm run check:changed` and `npm run clubhouse:check`. No browser check:
  production already draws these prompts.
