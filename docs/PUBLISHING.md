# Publishing Suica Saver to the TREK-Plugins registry

Status after the build session (2026-07-05):

- `npx trek-plugin-sdk validate .` — green
- `npx trek-plugin-sdk pack .` — green (6 files; the zip built in the session
  was `sha256 1f0162807c7a3f4cd36665bd5182efce6f6efed60cc77f55c0f3e02ca065e75c`,
  9887 bytes)
- `docs/registry-entry.suica-saver.json` — draft registry entry generated from
  that zip and commit `61d7e89` (tag `v1.0.0`, local only)
- `preflight` — ran, but all four network gates fail for one root cause: the
  tag/release don't exist on GitHub yet **and the repo is private**, so the
  registry CI (which fetches anonymously) gets 401/404 for the tag, raw
  `trek-plugin.json`, `README.md`, and the release asset.

## Remaining steps (run on a machine with `gh` logged in)

0. **Make this repo public** — registry CI and the TREK store fetch
   `README.md`, `trek-plugin.json`, `docs/screenshot.png`, and the release
   asset anonymously. Merge the plugin branch to `main` first if you want the
   release to point at a mainline commit.

1. Recommended one-command path, from the repo root at the commit to release:

   ```bash
   npx trek-plugin-sdk publish --repo fbnlrz/suica-saver --tag v1.0.0 --sign
   ```

   This re-packs, creates tag + GitHub release with the fresh `plugin.zip`,
   re-runs preflight, and opens the registry PR (one file:
   `registry/plugins/suica-saver.json`). `--sign` is optional but recommended
   (`npx trek-plugin-sdk keygen` once first; back up
   `~/.trek-plugin/signing.key` — signing is a one-way door).

2. Manual path, if you prefer each step explicit:

   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   npx trek-plugin-sdk pack .
   gh release create v1.0.0 plugin.zip --title "v1.0.0"
   # re-generate the entry — a re-pack changes sha256/size:
   npx trek-plugin-sdk entry . --repo fbnlrz/suica-saver --tag v1.0.0 --out suica-saver.json
   npx trek-plugin-sdk preflight . --repo fbnlrz/suica-saver --tag v1.0.0   # must be green
   gh repo fork mauriceboe/TREK-Plugins --clone && cd TREK-Plugins
   git checkout -b add-suica-saver
   mkdir -p registry/plugins && cp ../suica-saver.json registry/plugins/suica-saver.json
   git add registry/plugins/suica-saver.json
   git commit -m "Add suica-saver" && git push -u origin add-suica-saver
   gh pr create --repo mauriceboe/TREK-Plugins --fill
   ```

Rules that matter here: the PR must add **exactly one file**
(`registry/plugins/suica-saver.json` — never touch `dist/`, never set
`reviewedAt`/`boundOwner`); the git tag must equal the manifest `version`
(`v1.0.0` ↔ `"1.0.0"`); released bytes are immutable — if anything changes,
bump the version instead of re-uploading. The draft entry in
`docs/registry-entry.suica-saver.json` is only valid for the exact zip hashed
above; regenerate it after any re-pack.
