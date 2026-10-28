# Sites source history

This repository imports the complete Banner Season — Generations source from the Sites-managed repository at `e3522b524817c8ff252cd36de53a4bae85157b95`.

The seven imported revisions reproduce the original file trees exactly, in chronological order, on top of GitHub's starter commit. The project README replaces the starter README. The ChatGPT GitHub connection supports creating commit objects but does not expose original author/committer metadata fields or raw Git pack import; authenticated command-line Git was unavailable in the import environment. Consequently the imported GitHub commit IDs and commit metadata differ. Original author/committer information is recorded in each imported commit message.

**sites-history.bundle preserves the exact original Git history**, including all seven original commit IDs, authors, timestamps, parent relationships, and historical file contents. It is a complete, verified Git bundle with no prerequisite commits. The Sites repository and deployment were not changed.

## Restore the exact original repository

From this GitHub checkout:

```sh
git bundle verify .source-history/sites-history.bundle
git clone .source-history/sites-history.bundle ../banner-season-sites-original
```

Alternatively, attach the original history to this clone without changing main:

```sh
git fetch .source-history/sites-history.bundle refs/heads/main:refs/remotes/sites-original/main
git log sites-original/main
```

## Revision mapping

| Original Sites commit | Imported GitHub commit |
| --- | --- |
| `aff3943ebb268d68014e054dc2a2a3e417d1952e` | `2bece3c372bc4f1200044abea4c7e2f935374150` |
| `5d7f5a3a8191b34ef3f3533ede9284c070c4432e` | `3f503b765b79335723007b94cfb6cd0a6f866cda` |
| `32c532bb9e41272fa1b5c0494891f34532dd99b2` | `78efb1a74fec9ec4b96590702abea3e50463bc69` |
| `49b76370d61f6f8cf1bec0d03c3e125656c70bad` | `99479523bc35c5b9920950d6394f5a53a57a9424` |
| `de78681e7c47c715f3438aa5014519f37de2080c` | `0561bff4d55572a3b835e9a9e01c1274b7849b50` |
| `7f761dcdd0264bf9e35a41858678acada7dd21d6` | `a85372fc5c77fe00ada4403eb81d567386030e43` |
| `e3522b524817c8ff252cd36de53a4bae85157b95` | `443ac77c2e80197e0248499ac3c983e56cd16ba0` |

Every original file in the latest source snapshot remains byte-for-byte identical. This directory is the only additional content introduced by the import.
