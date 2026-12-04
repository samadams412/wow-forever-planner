---
type: project
created: 2026-10-31
updated: 2026-11-11
tags: [forevercraft, data-pipeline, runbook]
status: active
---

# Data sync runbook

Back to [[Overview]] · Backlog: [[Roadmap]] · Architecture: [[Architecture]]

The canonical order of operations for the two recurring data syncs. It replaces
the scattered notes that used to live in CLAUDE.md ("Daily data-diff workflow",
the `/reference/items` pull notes), [[Architecture]] "Data pipelines" and the
per-session handoffs. When a sync teaches you something new, fix it **here**,
then mention it in that sync's handoff.

Both syncs: run every script from the repo root, never hand-edit a generated
file (`data/items.json`, `data/dungeons/*`, `data/professions-catalog/*`,
`data/quests/*`, `data/spellbooks.json`, `data/talent-spell-links.json`,
`data/gear/presets/*`, `public/gear-pool/*`), and finish with `npm test`,
`npx tsc --noEmit`, `npm run lint` and `npm run build` (the build runs
`prebuild`: `check-raid-buffs.js` and friends). Restart a running dev server
afterwards: `lib/items.ts` caches the catalog per process.

---

## 1. talentsforever.com talent / spell sync

**Trigger:** a new `data/sources/talentsforever/talentsforever-YYYY-MM-DD.json`
(a verbatim save of `https://talentsforever.com/data.json`). Snapshots are
immutable: a new pull is always a new dated file.

**Inputs:** the new snapshot and the previous one (the newest older dated file
in that folder). **Outputs:** `data/talents/<class>.json`, `data/racials.json`,
`data/legacy-perks.json`, `data/spellbooks.json`,
`data/talent-spell-links.json`, `data/raid-buffs.json` (hand-curated),
`lib/build-code.ts` (only on a tree-shape change), the diff in
`data/sources/talentsforever/diffs/`.

### Steps
1. **Diff:** `node scripts/diff-talentsforever.js [old] [new]` (no arguments =
   the two newest snapshots). Writes `diffs/<old>_to_<new>.{md,json}`. Read all
   of it, then read the vendor's `changelog` array by hand.
2. **Cover the diff's blind spots by hand:**
   - **Tree moves are invisible.** The script matches talents by name and
     reports a talent that changed tree as a row/col change in its *old* tree
     (2026-10-30: Holy Conduit, Divine Intellect, Unyielding Faith, Furor,
     Heart of the Wild). Compare each tree's membership yourself.
   - **Renames look like remove + add.** Check every added talent's
     `classic.renamed` and the vendor's hotfix notes (2026-10-30: Twist of
     Light → Unsealed Wrath was only on talentsforever's hotfix sheet).
   - **"Ahead of the game data" placements.** Since 2026-11-03 the vendor
     can follow Blizzard's notes before the client has them, and when the notes
     give a row but no column, the column is the vendor's guess. Give each such
     talent `confidence: "estimated"` plus a `confidenceNote` (the planner
     tooltip shows the note, not the badge). **Provenance per item, not per
     class:** a talent's `hotfix` field and a `spell_desc` entry's `src` say
     where it came from (`src` "… Blizzard's notes 2026-11-02" = notes only;
     "… server hotfix 2026-11-03" = read from the game's hotfix cache). Count
     both kinds on every pull; when no notes-only entry is left, flip the
     `estimated` talents back to `confirmed` and delete their notes by hand (the
     apply script keeps both). 2026-11-11: all 15 flipped.
   - **The per-class `source` line and `_readme` can be stale.** On 2026-11-11
     both still said "beta client, build 70755 … ahead of any game data",
     while the data was launch build 70888 plus the 10 Nov hotfixes. The
     vendor's real build history is `window.UPDATES` on any talentsforever.com
     calculator page (not in `data.json`): read it in a browser to label the
     snapshot.
   - `spell_desc` "Changed" counts are mostly noise on a client-build bump: every
     entry's `src` string changes (2026-11-03: 1,679 of 1,750). Diff with `src`
     ignored before reading.
   - `spellbooks.<Class>.icons` aren't diffed; `racials` is reported only as
     "changed" (diff per race and ability name); talent `asis` notes and
     per-class `class_abilities` aren't diffed (we don't ingest
     `class_abilities` or the `hotfix` field).
3. **Apply talents.** Match by name across the whole class (never array index;
   Legacy Perks by tree + row + col). Field mapping: `row→tier`, `col`,
   `max→maxRank`, `desc→ranks`, `icon`, `passive`, `cost` (delete if absent),
   `req` → `prereq: {id, ranks: <required talent's max>}`, `classic.status`
   (`same→unchanged`) for both `status` and `classic.status`; when any classic
   field changed, rewrite the whole `classic` block (`row→tier`, `max→maxRank`,
   `renamed→renamedFrom`, keep `replaces`, keep an existing `note`). New
   talents: id `<treePrefix>_<snake_name>`, `confidence: "confirmed"`. A talent
   that moved tree or was renamed gets a new id.
   - **Script:** `node scripts/apply-talent-sync.js <new> --prev <old>` (dry
     run; add `--write`, or `--repo <dir>` to target a copy). It matches by
     name across the class, follows `classic.renamed`, re-ids renamed and
     moved talents, keeps array order (new, renamed and moved talents are
     appended) and prints the id map. It rewrites `classic` **only where the
     vendor's own `classic` changed since `--prev`**, which keeps our hand
     edits (the 4 `renamedFrom` mismatches from 10-22). It keeps `confidence`,
     `confidenceNote` and `reqText` as they are.
   - **Validate first, both ways:** (a) apply the previous pair (e.g.
     `<prev> --prev <prev-1>`) to a copy of HEAD's `data/talents`: nothing may
     change. (b) The stronger check: `git archive <last sync commit>^
     data/talents` into a scratch folder, apply the previous pair there with
     `--repo`, and deep-diff against HEAD. The only differences allowed are the
     hand edits that sync made after the script ran (2026-11-11: the 15
     `confidence`/`confidenceNote` edits of 11-03). `rogue.json` is plain
     `JSON.stringify` output since 11-03, so it reproduces byte for byte now.
   - **Field check after applying:** an independent script (not the apply
     script's logic) comparing every talent's tree, tier, col, maxRank, ranks,
     icon, passive, cost, status, classic and prereq with the snapshot. Key ids
     **per class**: the same id in two classes is normal
     (`protection_shield_specialization`). Expected residue: the 4 deliberate
     `renamedFrom` edits of 10-22.
4. **Build codes, if any tree's membership or order changed** (`lib/build-code.ts`):
   - bump `CURRENT_VERSION`;
   - add `V<old>_TREE_ORDER` with each affected tree's tier/col-sorted ids
     **generated from HEAD's talent files**, not typed by hand. A pure order
     swap counts (2026-10-30 Hunter BM: Pathfinding and Improved Revive Pet,
     though talentsforever said Hunter links were unaffected, because its codec
     isn't positional);
   - add `LEGACY_ID_TRANSLATION` entries: removed → `null`, renamed or moved
     tree → new id (points carry over);
   - wire the new snapshot into `decodeBuild`'s merge chain (older snapshots of
     the same tree win) and the legacy fallback. The new frozen order applies to
     **every** older version, not just the previous one: a tree no older
     snapshot freezes otherwise decodes v1…v(n-1) codes against the live order;
   - a swap in the **same cell** still needs the bump (2026-12-03 Druid
     Balance: Moonfury → Dreamstate kept row 6 col 2; without the bump old
     points silently moved onto Dreamstate). Also note the version is global:
     the bump hides old `?order=` panels for every class;
   - add a decode test for the old version in `lib/build-code.test.ts`, and
     update the `^<version>-` assertion in the round-trip test;
   - don't run `npx prettier` on `lib/build-code.ts`: the repo has no
     Prettier config and it reflows untouched code (2026-11-11);
   - tests that pin a live talent's position break when the data moves
     (2026-11-11: `prereqConnector` in `lib/talent-rules.test.ts`); make such
     cases fixtures derived from a real tree, not live positions.
   - **Pitfall:** `LEGACY_ID_TRANSLATION` is one table for all classes, so a
     removed id can equal a live id in another class (Warrior's removed
     `protection_toughness` is Paladin's Toughness). `translateId()` never
     translates an id the class still has; keep it that way. The same rule
     means a talent that **comes back** under its old id keeps points from old
     links even though its `null` entry stays (2026-11-03: Shaman Call of
     Thunder, removed 10-15). Decide whether that's right, and fix the older
     version's decode test.
5. **Racials / Legacy Perks:** apply by race + ability name / tree + row + col.
   `legacy-perks.json` doesn't round-trip through `JSON.stringify`; edit strings
   in place.
6. **Regenerate:** `node scripts/build-spellbooks.js` (newest snapshot by
   default), then `node scripts/build-talent-spell-links.js`. Compare against a
   rebuild from the *old* snapshot to see the real spell changes, ignoring the
   `source`/`src` strings. **Key spells by name** in that comparison: a removed
   spell shifts its tab's array, and a positional diff then reports every
   later spell as changed (2026-11-11: Binding Heal's removal made Priest Holy
   look like 500 changes; the real total was 292 across about 60 spells).
7. **Bump the planner's snapshot import** in
   `components/planner/TalentTreeGrid.tsx` to the new file.
8. **Raid comp:** `node scripts/check-raid-buffs.js` (names only), then re-read
   every effect's Forever text for changed numbers and scope, remove effects
   whose spells left the spellbook (and fix `lib/raid-comp.test.ts`), and update
   `build` in `data/raid-buffs.json`. Fast way to find what to re-read:
   intersect every effect's source spell/talent with the name-keyed spellbook
   diff and the talent diff's changed list.
9. **What's New:** check `pendingInData` in the newest `data/patch-notes/*.json`
   against the new numbers and drop what has landed; add a
   `data/site-changelog.json` entry for user-visible changes.
10. **Rendered check** (replaces a small spot-check sample): `npm run build`,
   `next start`, then in the browser load each `/planner/<class>` and compare
   every node's grid row/col and icon, and every tooltip (rank-1 text, rank
   cap, each cost part, prereq name, no "estimated"), with
   `https://talentsforever.com/data.json` fetched in the page (CORS allows
   it). Tooltips open on `focus()`, not synthetic `mouseover`, and not inside
   an iframe; the container is `div.fixed.z-50`. Also confirm the live
   calculator's own `window.TALENT_DATA`, `SPELLBOOKS`, `SPELL_DESC`,
   `RACIALS` and `LEGACY` equal the export (2026-11-11: all equal).

### Done when
The diff (and its blind spots) is reviewed; a field check of every talent
against the new snapshot (tree, tier, col, maxRank, ranks, icon, passive, cost,
status, classic, prereq) shows 0 mismatches with no duplicate positions or ids;
build codes are bumped if needed, with a test; the derived files are
regenerated; the four checks pass; a handoff is in `03-Handoffs/talents/`.

---

## 2. foreverchanges.pro item sync

**Trigger:** foreverchanges publishes a new build (check `forever_build` in
`https://foreverchanges.pro/items/new.json`; the page is
`https://foreverchanges.pro/items?level=all`).

**Inputs:** `https://foreverchanges.pro/items/{new,changed,same,missing,sources}.json`.
**Outputs:** `data/sources/foreverchanges/items/*` plus `archive/` and `diffs/`,
then every consumer in step 6.

### Steps
1. **Archive** the current five files to
   `data/sources/foreverchanges/items/archive/<forever_build>-<forever_build_date>/`.
2. **Fetch** the five files over them, verbatim (`curl`). Check that all five carry
   the same `forever_build`.
3. **Diff:** `node scripts/diff-foreverchanges-items.js` (no arguments = newest
   archive vs live files; or `<oldDir> <newDir>`). Read every section. It
   truncates tooltips at 160 characters and doesn't diff `sources.json` or the
   `p/d/v/t/o` fields; write a full report by hand if those matter.
4. **Possible duplicates** (the "⚠" section: a new id whose name matches an
   existing item). The profession recipe resolver
   (`scripts/lib/profession-item-resolver.js`) is first-match-wins and reads
   `new.json` first, so a duplicate silently steals the recipe link. Compare
   the two records. If the new one is a re-issued id, add
   `newId → {canonicalId, name}` to `items/known-duplicate-ids.json` (21
   entries as of 2026-10-31). If it's a genuinely different item that happens to
   share a name (2026-10-31: Serrated Knife), leave it. Don't change the resolver's
   precedence: a blanket "prefer Classic" rule relinked correct Forever recipes
   (Crusader's Boots, Radiant Gloves).
   - **A same-named second tier isn't a duplicate.** 2026-11-11: 60 of 63 hits
     were item level 65 versions of the crafted Artisan sets (Glory, Justice,
     Manaflare and so on: no "Artisan's Tier" line, no class restriction, about
     6% more armor, no source). Leave them out of `known-duplicate-ids.json`,
     then confirm in step 8 that no recipe relinked. None did, but only because
     the crafted ids come first in `new.json`; the resolver is order-dependent.
5. **Build the catalog:** `node scripts/build-items.js` (count = previous + added
   − removed − newly skipped duplicates).
6. **Propagate**, in this order:
   1. **Renames.** `data/professions/*.json` (raw recipes, leveling and
      Merchant's Favor) store item **names only**. For every rename whose old
      name no longer exists anywhere in the catalog, rename it there too, and in
      `scripts/lib/profession-categories/*` name lists. Rename whole JSON string
      values only (`Name`, `Nx Name`, `Namex2`), never substrings. Skip
      ambiguous renames (old name still on another item).
   2. **Dungeons that weren't open yet** (`bosses: []` stubs): run
      `node scripts/extract-foreverchanges-quests.js --slugs=<fc>` and
      `curl https://foreverchanges.pro/dungeons/<fc>.json`. A non-empty
      `bosses` array no longer means loot is published: on 2026-11-11 all five
      launch dungeons had rosters with every `items` array empty. Onboard the
      roster and quests anyway (`fetch-foreverchanges-dungeon-loot.js`, then
      `extract-foreverchanges-dungeon-maps.js --slugs=<our id>`, then trim
      `NOT_OPEN_YET` in that script, which holds **fc** slugs). The boss card
      says "No loot recorded … yet". Never infer drops from item names.
   3. **Quests change with the game too.** Re-fetch
      `https://foreverchanges.pro/quests/list.json` into `quests/list.json` and
      diff it by id. Then run `scrape-foreverchanges-quest-pages.js --build-manifest`,
      the default scrape (new ids only), and `--ids=<changed ids>` (the default
      run never re-scrapes a changed quest). Since launch, quest links carry a
      slug (`/quest/<id>/<name>`). A manifest with 0 ids means the listing
      regex broke; the crawl still overwrites `_manifest.json`, so restore it
      from git.
   4. `node scripts/check-dungeon-drift.js` (read-only, exit 1 on drift), then
      `node scripts/fetch-foreverchanges-dungeon-loot.js --slugs=<printed list>`
      for whatever drifted. Re-pulling is safe: `build-dungeons.js` always takes
      the catalog's record for an item it has.
   5. `node scripts/build-dungeons.js` (bakes item records into all 35 files).
   6. `node scripts/build-professions.js` and
      `node scripts/build-gathering-professions.js`.
   7. `node scripts/build-quests.js` and
      `node scripts/build-quest-dungeon-index.js` (quest shards bake reward
      items).
   8. `node scripts/report-item-stat-coverage.js` (equipment must stay at 0
      unparsed lines; a test enforces it).
   9. After quests, because gear availability reads `data/quests/index.json`:
      `node scripts/build-gear-enchants.js`,
      `node scripts/build-gear-presets.js`,
      `node scripts/build-gear-pool.js warrior` (one per class in
      `GEAR_PLANNER_CLASSES`).
7. **Removed items** drop out with the feed (their `/items/<id>` page 404s).
   Check that no dungeon, quest, profession, gear file or code references them
   (`git grep` the ids, excluding `data/sources/`). On foreverchanges some are
   "Hidden item" pages.
8. **Compare generated outputs with HEAD:** walk every `itemId` in
   `data/dungeons/*` and `data/professions-catalog/*` for ids gone, ids added
   and recipe/reagent links whose id changed. Recipe names repeat, so key by
   recipe *and* position, not by name alone. Diff preset loadouts per variant
   and side. Every change should trace back to the item diff.
9. **Spot-check** a sample of changed and new items against
   `https://foreverchanges.pro/item/<id>` (name plus every tooltip line). The
   item pages carry the tooltip in their HTML, so script it: compare each
   **catalog** (`data/items.json`) tooltip line with the decoded page, about
   1.2 s apart, on a stratified sample (new, bucket-moved, changed in place,
   plus every id flagged by hand).
10. **Re-check `_excludeEnchants` reasons** in `data/gear/preset-overrides.json`
   against the new `sources.json`: "no known source" goes stale when a formula
   gets a source (2026-11-11: 249513).

### Done when
The diff is reviewed in full; duplicates and removals are decided; the catalog
count adds up; renames resolve; drift reports 30/30 raw files matching; every
consumer is rebuilt and the HEAD comparison is explained; the spot-checks
match; the four checks pass; a handoff is in `03-Handoffs/data-pipeline/`.

---

## Not automated yet
One command per pipeline (`npm run sync-items` / `sync-dungeons`), diff-script
fixes and a `verify-data.ts` are designed but not built (the talent apply step
is now `scripts/apply-talent-sync.js`; the diff and field check are still
separate):
`03-Handoffs/data-pipeline/2026-10-06-pipeline-automation-design.md`. Tracked on
the [[Roadmap]], along with promoting the talent apply script.
