# issue-assets

Screenshots embedded in GitHub issues filed by agents. This is an orphan branch: it
shares no history with `main`, so `main` keeps CONTRIBUTING.md's "no screenshots in
the tree" rule. The standard is `docs/operations/ISSUE_STANDARD.md` on `main`.

- Layout: `issues/<issue-slug>/<NN>-<what>-<role>-<viewport>-<theme>.png`.
- Issues embed images by `raw.githubusercontent.com` URL pinned to a commit SHA of
  this branch, never the branch name, so a later commit cannot change what an issue shows.
- Every picture is taken from the dev-only preview fixtures (`/clubhouse-preview/*`),
  never production data. The caption strip at the bottom of each picture names the
  engine and device, size, theme, role, fixture path and the commit the server ran.
- The defect is outlined with a 3 px `#d1242f` box.
- Never delete or rewrite this branch's history: published issues point at its commits.
