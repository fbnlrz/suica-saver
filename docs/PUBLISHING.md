# Publishing Suica Saver to the TREK-Plugins registry

## Current status (2026-08-27)

Version 2.0.0 is code-complete and passes every gate that can be checked offline:

- `trek-plugin validate .` — green
- `trek-plugin status` — green, "ready to publish"
- `npm test` — 20/20
- `trek-plugin pack .` — 6 files, no stray harness in `client/`
- Store screenshot regenerated for the 2.0 UI (`docs/screenshot.png`, 1600×900)

**The release is blocked on one thing: the signing key.**

## ⛔ Blocker: the signing key does not match

v1.0.0 is published **signed**. The registry entry pins:

```
authorPublicKey: kdvtL1DEM+p49J1eVKTwDl//BFzRFJcOtkDoc0Ay2bM=
```

The key currently at `~/.trek-plugin/signing.key` produces a **different** public
key:

```
DJDfduAyHs2Ja/xhOyMkbCAcreMZZyKuz70PqTyfYM0=
```

Verify this yourself at any time — it prints the public half only, never the secret:

```bash
trek-plugin pack .
trek-plugin sign plugin.zip     # compare authorPublicKey with the value above
```

Signing is a one-way door. Releasing 2.0.0 under the wrong key fails in two
places at once:

1. **Registry CI blocks the PR** — `authorPublicKey` differs from the entry on the
   PR base. Lifting it needs a *maintainer* to apply the `allow-key-change` label;
   you cannot self-serve it.
2. **Every existing install refuses the update** with `SIGNATURE_KEY_CHANGED`
   until its admin re-trusts the new key by hand, one instance at a time. There is
   no way to do that for them.

Shipping *unsigned* is not an escape hatch either: that is `SIGNATURE_MISSING`,
which has no override at all, and `publish` refuses it at step 1 before anything
is tagged.

### What to do

**Preferred — find the original key.** It was created wherever v1.0.0 was
released from (the release came off a `claude/suica-saver-plugin-*` branch, so
check any cloud/CI session home directory, a password manager, or another
machine). Drop it back at `~/.trek-plugin/signing.key`, re-run the verification
above, and only proceed once the public key matches. **Then back it up.**

**Fallback — rotate deliberately.** If the original key is genuinely gone, open
the registry PR and ask a TREK-Plugins maintainer for the `allow-key-change`
label, explaining the rotation. Expect to tell existing admins out of band that
they must re-trust; give them both key fingerprints so they can check the new one
against you. Do this knowingly, not by accident.

## Releasing, once the key matches

The plugin work sits on the `claude/suica-saver-v4` branch. Merge it to `main`
first — the registry grades the **commit**, not your working tree, and preflight
re-reads the manifest and README at the pinned commit.

```bash
git checkout main && git merge claude/suica-saver-v4 && git push
trek-plugin publish --repo fbnlrz/suica-saver --tag v2.0.0 --sign
```

That single command runs every offline gate, packs, tags, creates the GitHub
release, re-runs `preflight` over the network, and opens the registry PR (one
file: `registry/plugins/suica-saver.json`). If a later step fails it deletes the
release and tags it created, so you fix and re-run against the same version.

Note `--sign` is only needed in scripts; in a terminal `publish` offers it.

### Do not hand-edit the registry entry

`docs/registry-entry.suica-saver.json` in this repo is a **stale v1 draft** — it
predates the `trek` field and the `icon`, and it lacks the CI-maintained
`reviewedAt` and `boundOwner` stamps. Merging onto it would silently drop the
"Reviewed" badge. Always merge onto the **live** entry:

```bash
curl -sO https://raw.githubusercontent.com/liketrek/TREK-Plugins/main/registry/plugins/suica-saver.json
trek-plugin entry --repo fbnlrz/suica-saver --tag v2.0.0 --sign \
  --merge suica-saver.json --out registry/plugins/suica-saver.json
```

The new version block carries `"trek": ">=4.0.0 <5.0.0"` and no `minTrekVersion`
(deprecated). The existing 1.0.0 block must survive byte-for-byte — CI
re-validates every entry in `versions[]` over the network on each PR.

Take `sha256` and `size` from the **uploaded release asset**, never from a local
re-pack: a re-pack on another machine or SDK version can produce different bytes.

## Audience split, on purpose

2.0.0 declares `>=4.0.0 <5.0.0`. TREK 3.x instances get `NO_COMPATIBLE_UPDATE`
and stay on 1.0.0 forever; the registry has no branch concept. That is the
intended trade — but note the flip side: 1.0.0 declares `<4.0.0` and TREK
re-checks the range at *activation*, so anyone who upgrades to TREK 4.x before
2.0.0 merges has a plugin that refuses to start, with no admin override. TREK
4.0.0 shipped 2026-08-27, so this window is open right now.
