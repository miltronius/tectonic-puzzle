# Tectonic

Static web app that creates Tectonic puzzles and lets you solve them. No build
step, no dependencies. The app itself is in German; issues, pull requests,
commits and the changelog are in English. File overview: [README.md](README.md).

## Checks

- `npm test` is what CI runs before every deploy.
- New files the page loads go into `FILES` in `sw.js` and into `build.sh`,
  otherwise they are missing offline.
- Changes to the generator in `engine.js` change the puzzles behind existing
  links (`#mittel-5x7-abc`) and today's daily puzzles. A test with stored
  puzzles fails when that happens.

## Issues, branches and pull requests

- Every change starts as a GitHub issue. Issue `#12` is written `TEC-12`
  outside GitHub.
- Branch: `TEC-12-short-slug`.
- Pull request title: `<type>(TEC-<issue>): <subject>`, e.g.
  `feat(TEC-4): add daily puzzle`. English, imperative, lowercase, no trailing
  period. CI rejects any title that is not a Conventional Commit.
- The body contains `Closes #12`, so the issue closes on merge.
- Merge with **squash**: the title becomes the single commit on `main` and
  lands verbatim in `CHANGELOG.md`. Write it for someone who was not there.

| Type | Effect |
| --- | --- |
| `fix`, `perf` | changelog entry, patch version |
| `feat` | changelog entry, minor version |
| `!` after the type | breaking change, major version |
| `docs`, `chore`, `refactor`, `test`, `ci`, `build`, `style` | no release |

The scope is optional when there is no issue: `chore: update workflow actions`.

## Releases

Never change the version in `package.json` or `index.html` or push a tag by hand.
release-please keeps a release pull request open on `main` with the next
version and the changelog. Merging it tags the commit and creates the GitHub
release. To reword the changelog, edit it in that pull request and merge right
away: the next push to `main` regenerates it.

Every push to `main` is deployed to GitHub Pages, released or not. A release
marks a version, it does not control what is online.

## Repository settings this depends on

- Actions → General → "Allow GitHub Actions to create and approve pull
  requests" is on. Without it release-please cannot open its pull request.
- Only squash merging is allowed, with the pull request title as the commit.
