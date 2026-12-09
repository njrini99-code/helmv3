---
paths:
  - ".github/**"
  - "config/review-rules/**"
  - ".gitleaks.toml"
---
# Review tooling
Branch protection on `main` requires `CI aggregate`, `Review Gate aggregate`, CodeQL and
`block-historical-edits` (`.github/branch-protection.md`). Review rules live in `config/review-rules/`
(ast-grep and semgrep). Git hooks run `gitleaks` when it is installed.
