# Publishing Suica Saver to the TREK-Plugins registry

## Status: 2.0.0 released, registry PR open and waiting on a label

- Tag `v2.0.0` → commit `7127e07`, pushed
- GitHub release: https://github.com/fbnlrz/suica-saver/releases/tag/v2.0.0
  (asset `plugin.zip`, sha256 `dc5e8daf…`, 23009 bytes)
- Registry PR: **https://github.com/liketrek/TREK-Plugins/pull/78**
- `preflight --entry … --all` — green on every gate except the key rotation

**The PR cannot merge until a TREK-Plugins maintainer applies the
`allow-key-change` label.** That is expected and is called out in the PR body.
It is a label a maintainer applies, not something an author can self-serve.

## Why the key was rotated

v1.0.0 was published signed with:

```
kdvtL1DEM+p49J1eVKTwDl//BFzRFJcOtkDoc0Ay2bM=
```

That key was generated inside the ephemeral cloud session that cut the 1.0.0
release (branch `claude/suica-saver-plugin-yla4nv`) and did not survive it. It is
not on this machine — the whole user profile including OneDrive was searched — and
no local session transcript has ever touched this plugin.

2.0.0 is therefore signed with:

```
DJDfduAyHs2Ja/xhOyMkbCAcreMZZyKuz70PqTyfYM0=
```

which is the key **flight-tracker** is already published under. Consolidating is
the intended usage — one key for all your plugins — and suica-saver was the
outlier.

There was no way around this. The SDK refuses a key change outright (a hard
`throw` in both `dist/cli/entry.js` and `dist/cli/submit.js`, no flag, no env
var), and retro-signing does not help: `needsRetroSign()` is
`authorPublicKey && versions.some(v => !v.signature)`, and 1.0.0 already had a
signature, so it never runs — and `retroSignVersions()` refuses a foreign key
anyway. Retro-signing fills in *missing* signatures; it does not rotate keys.

### What 1.0.0's re-signature is, and is not

1.0.0's artifact was **not** rebuilt. Its release asset was downloaded and
confirmed to still hash to its pinned `80ea3625…` before being signed, so the
bytes users already have are untouched — only the signature over them moved to
the new key. Both versions verify:

```
v2.0.0:  sha256 ✓   signature under authorPublicKey ✓
v1.0.0:  sha256 ✓   signature under authorPublicKey ✓
```

## What existing users will experience

Every instance that already has Suica Saver installed has the **old** key pinned
(trust-on-first-use). Once the PR merges, those instances see
`SIGNATURE_KEY_CHANGED` and will **not** take the update until their admin
re-trusts the new key by hand (Admin → Plugins, or
`POST /api/admin/plugins/suica-saver/retrust`). The re-trust screen shows both
key fingerprints so the admin can check the new one against you out of band —
that is the mechanism working as designed, not a bug.

Until an admin does that, their instance stays on 1.0.0 — which on TREK 4 means
the plugin is installed but **switched off**, because 1.0.0 declares
`<4.0.0` and TREK re-checks the range at activation.

**Tell users.** The release notes carry the warning; the plugin's issue tracker
should too.

## Next time

1. `~/.trek-plugin/signing.key` — **back it up off-machine, now.** Losing it does
   not just cost you a key; it strands every existing install behind a manual
   re-trust, exactly as here.
2. Never cut a release from an ephemeral environment without exporting the key
   first.
3. Verify before tagging, not after — it prints only the public half:
   ```bash
   trek-plugin pack . && trek-plugin sign plugin.zip
   ```

## Releasing a future version (once the key is stable)

Merge to `main` first — the registry grades the **commit**, not the working tree.

```bash
trek-plugin publish --repo fbnlrz/suica-saver --tag v2.1.0 --sign
```

One command: offline gates → pack → tag + GitHub release → `preflight` → registry
PR, with rollback of the release and tags if a later step fails.

Do **not** hand-edit `docs/registry-entry.suica-saver.json` — it is a stale v1
draft kept only for history. Always merge onto the **live** entry from
`liketrek/TREK-Plugins@main`, and take `sha256`/`size` from the uploaded release
asset rather than a local re-pack.

## Audience split, on purpose

2.0.0 declares `>=4.0.0 <5.0.0`. TREK 3.x instances get `NO_COMPATIBLE_UPDATE`
and stay on 1.0.0; the registry has no branch concept, `versions[]` is one flat
newest-first list.
