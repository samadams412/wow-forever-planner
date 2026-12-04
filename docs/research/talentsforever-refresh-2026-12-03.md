# talentsforever refresh: what changed (2026-12-03)

Research only. Nothing was regenerated, applied or edited apart from saving the
new raw snapshot. Previous snapshot: `talentsforever-2026-11-11.json`
(vendor `generated: 2026-11-10`). New one: `talentsforever-2026-12-03.json`
(vendor `generated: 2026-11-27`).

**Short version.** Only Druid Balance changes shape: 3 talents are swapped in
the same grid cells and Improved Starfire drops from 5 ranks to 2. Text-only
hotfixes affect Paladin (Oath of Light), Priest (Vampiric Embrace), Druid
(Eclipse, Moonkin Form, Wild Growth coefficient) and Shaman (Windfury Weapon
and Flametongue Weapon tooltips). Hunter loses two spellbook spells. The schema
is unchanged and the apply script should run as is. Druid build links need the
usual version bump (v10 → v11).

## 1. The existing pipeline

| What | Where |
|---|---|
| Source URL | `https://talentsforever.com/data.json` (recorded in `Forevercraft-Knowledge-Base/01-Projects/Forevercraft/Data-Sync-Runbook.md` §1) |
| Raw snapshots | `data/sources/talentsforever/talentsforever-YYYY-MM-DD.json`, immutable, one per pull (25 before this one). **Committed, not gitignored** (`git check-ignore` matches nothing). |
| Diff tool | `scripts/diff-talentsforever.js [old] [new]` → `data/sources/talentsforever/diffs/<old>_to_<new>.{md,json}` (committed) |
| Transform | `scripts/apply-talent-sync.js <new> --prev <old> [--write] [--repo]`: matches by name across the class, follows `classic.renamed`, re-ids renamed or moved talents |
| Other generators | `scripts/build-spellbooks.js` → `data/spellbooks.json`; `scripts/build-talent-spell-links.js` → `data/talent-spell-links.json` |
| Generated or applied outputs | `data/talents/<class>.json` (9), `data/spellbooks.json`, `data/talent-spell-links.json` |
| Hand-applied outputs | `data/racials.json`, `data/legacy-perks.json`, `data/raid-buffs.json` (hand-curated), `lib/build-code.ts` (frozen orders and translations) |
| Consumers | `lib/wow-data.ts` (server; planner pages `app/planner/[[...slug]]`, OG route, raid comp, Beta Wrapped, gear planner), `lib/build-code.ts`, `lib/talent-order.ts`, `lib/talent-rules.ts`, `lib/spellbooks.ts` / `lib/class-abilities.ts` (spellbook reference + planner), `lib/talent-spell-links.ts`, `lib/raid-buffs.ts`, `components/reference/RacialsReference.tsx`, `LegacyPerksReference`. `components/planner/TalentTreeGrid.tsx` imports the raw snapshot directly (`talentsforever-2026-11-11.json`) for Classic comparisons. |

The order of operations is the runbook's §1 (diff → blind spots → apply →
build codes → racials/legacy → regenerate → bump snapshot import → raid comp →
What's New → rendered check).

## 2. The download

- URL: `https://talentsforever.com/data.json`, one request, 2026-12-03 21:05:07 UTC, HTTP 200.
- Saved as `data/sources/talentsforever/talentsforever-2026-12-03.json`, 1,755,499 bytes
  (old file: 1,756,078 bytes, untouched; sha256 `02e1e1…7a60`).
  New sha256: `89b463e7d65af0e7c8b1d3b2d61c86022e574c466f6498d132581919f117e1b4`.
- Headers: `last-modified: Thu, 03 Dec 2026 21:03:44 GMT` (the CDN copy was 82 s
  old, so this is a cache timestamp, not a data date). `Cache-Control: public, max-age=300`.
- Version fields inside the file:
  - `generated: "2026-11-27"` (was `2026-11-10`).
  - Per-class `talents.<Class>.source` still names client build **1.60.1.70755**
    and now lists the newer hotfix days: Paladin and Druid 25 Nov, Priest 17–18 Nov.
    That build label was already stale last time (Runbook §1.2); the real build history
    is `window.UPDATES` on the vendor's calculator page, which I didn't read.
  - `legacy.source` changed from "Forever beta client 1.60.1.70425" to
    "WoW Forever client 1.60.1.**71139**". That's the only sign of a newer client build. The Legacy perk content itself is unchanged.
  - Every `spell_desc[].src` changed from "beta client …" to "game client …".
  - `_readme`: "WoW Forever beta client" → "WoW Forever client"; otherwise the same.
  - `changelog`: 113 entries. The two new ones (2026-11-18) are the Hunter spellbook
    removals of Enchanted Flare and Lacerate. No changelog entry covers the 25 Nov Druid/Paladin
    or 17–18 Nov Priest hotfixes.

## 3. Schema diff

No top-level keys added or removed (same 12: `_readme, license, attribution,
generated, talents, spellbooks, spell_desc, racials, class_racials,
class_abilities, legacy, changelog`). No type changes. Same 9 classes, the same
3 tree names per class, 467 talents both times.

Field-level:
- `talents.Druid…talents[].hotfix` (string date) now appears on Druid talents. The field
  already existed on other classes. Paladin's Oath of Light and Priest's Vampiric
  Embrace gain it too. We don't ingest `hotfix` (runbook §1.2).
- No other field was added, removed or renamed. (`classic.moved` on Priest talents
  was already in 11-11.)

**Will `apply-talent-sync.js` still run?** Yes, judging by its code; I did not
run it, not even as a dry run, per the brief. It reads only `row, col, max, desc,
icon, passive, cost, req, classic{status,tree,row,col,max,text,renamed}`, all
still present with the same names and types. Its two hard failures can't fire:
every vendor tree name exists in ours, and the one changed prereq
(`Vengeance.req = "Moon and Stars"`) resolves to a talent in the same snapshot.
What it will do for Druid:
- `Starlight Wrath` has `classic.renamed: "Improved Wrath"`, which is in our file, so
  `balance_improved_wrath → balance_starlight_wrath (renamed)`.
- `Moon and Stars` has `classic.renamed: "Improved Moonfire"`, so
  `balance_improved_moonfire → balance_moon_and_stars (renamed)`.
- `Dreamstate` is new (`classic.status: "new"`): `(new) → balance_dreamstate`.
- `Moonfury` is gone: `balance_moonfury → null (removed)`.
- Renamed and new talents are appended to the Balance array. Order in the file doesn't matter;
  build codes sort by tier/col.

Caveat: `classic.renamed` is relative to **Classic Era**, not to our previous
Forever data. Here both point the same way (Improved Wrath and Improved Moonfire were
the old Forever names too), so the rename mapping is right.

## 4. Content diff

Tooltip-text counts below ignore the `src` string, which changed on all 1,749 of
the entries both files share (see §2). With `src` ignored, **16** `spell_desc` entries really changed.

### Druid
- **Balance tree reshaped (25 Nov hotfix).** Same 16 cells, 3 different talents:

  | Cell (row/col) | Old (max) | New (max) |
  |---|---|---|
  | 1/2 | Improved Wrath (5) | **Starlight Wrath** (5), Classic rename of Improved Wrath |
  | 2/2 | Improved Moonfire (2) | **Moon and Stars** (2), Classic rename of Improved Moonfire |
  | 6/2 | Moonfury (5) | **Dreamstate** (5), new; Moonfury is now listed as removed since Classic |

- **Improved Starfire** (4/3): max rank **5 → 2**, text rewritten: the cast-time
  reduction is gone, stun chance 8% / 15%.
- **Vengeance** (4/2): prereq Improved Moonfire → Moon and Stars (same cell, both 2 ranks).
- **Eclipse**: adds "+7/13/20% Wrath crit" to each rank. Same 3 ranks.
- **Moonkin Form**: adds "Arcane and Nature damage done +10%" (talent `desc`
  and `spell_desc`).
- **Wild Growth** ranks 1–3 (`spell_desc`, 12 Nov hotfix): coefficient 3.3% → 6.6% of spell power per tick.
- No row/col, icon, passive or cost changes on talents that kept their name.
  New icons: `spell_nature_abolishmagic`, `spell_nature_starfall`,
  `ability_druid_dreamstate`.

### Paladin
- **Oath of Light**: duration 5 min → 1 hour (talent `desc` + `spell_desc`, 25 Nov).

### Priest
- **Vampiric Embrace**: party healing 20% → 10% of Shadow damage, plus "You receive
  100% increased healing on yourself from this effect" (talent + `spell_desc`, 18 Nov).
- `class_racials.Priest.note`: "beta client" → "game client". Race spells unchanged.

### Shaman
- **Windfury Weapon** ranks 1–4 and **Flametongue Weapon** ranks 1–6 (`spell_desc`, 17 Nov):
  the line "When applied to main hand, disables any benefit you personally receive from
  Windfury Totem" is gone. Some ranks' `ck` flag also changed, e.g. Windfury Weapon r1 `r → n`.

### Hunter
- Spellbook: **Enchanted Flare** (Marksmanship) and **Lacerate** (Survival) removed;
  5 `spell_desc` keys go with them (1,815 → 1,810).

### Unchanged
Warrior, Rogue, Mage and Warlock talents and spells; `racials`; `class_abilities`;
Legacy perk content. No new classes, specs or trees.

### Totals
Talents: 3 added, 3 removed, 6 changed (5 text, 1 max rank, 1 prereq; Improved
Starfire counts in both). Spellbook spells: 2 removed. `spell_desc`: 0 added,
5 removed, 16 changed.

## 5. Saved-build risk

**How builds are encoded.** `lib/build-code.ts`: `/planner/<class>/<code>`, code
`<version>-<tree1>-<tree2>-<tree3>`, one base36 rank digit per talent in tier-then-col
order. Decoding is positional: digit *j* of a tree goes to whichever talent is
*j*-th in that order **now**, clamped to its `maxRank`, then `repairPrereqs`
drops points whose prereq isn't met. Older versions decode against frozen
`V*_TREE_ORDER` id lists, then `LEGACY_ID_TRANSLATION`. The same codes are
stored in localStorage (`forevercraft:saved-builds`: `buildCode` + `order`) and
canonicalized into Redis by build tracking. `?order=<version>.<char per point>`
(`lib/talent-order.ts`) indexes the same flat order and is dropped unless the
version is current and replaying it gives exactly the decoded ranks.

Only **Druid** links are affected. Every other class's trees keep the same
membership and order.

What happens to an existing `10-…` Druid link:

| Change | Without a version bump (apply only) | With the runbook's bump to v11 |
|---|---|---|
| Improved Wrath → Starlight Wrath | points move silently to Starlight Wrath (same cell, 5→5) | translated to `balance_starlight_wrath`, points kept: same result, but explicit |
| Improved Moonfire → Moon and Stars | points move silently (2→2) | translated, points kept |
| Moonfury → Dreamstate | **silently become Dreamstate points**, a different talent (5→5) | `null`: points refunded |
| Improved Starfire 5 → 2 | ranks 3–5 clamped away, refunded with no notice | same (clamp) |
| Vengeance prereq | still met if Moon and Stars took Improved Moonfire's 2 points | same |
| `?order=10.…` (Druid) | order panel disappears for any build that had >2 Starfire points or Moonfury points (replay no longer matches); otherwise it would show Dreamstate/Starlight Wrath in the old slots | panel disappears |
| `?order=10.…` (**all other classes**) | unaffected | **panel disappears**: the version is global, so every class's old order links stop showing order data, though their builds decode the same |

Also: links that pass through older versions (v1–v9) decode via frozen orders
and then current data, with the same Druid outcomes. `LEGACY_TREE_ORDER` still freezes the
older Balance shape with `balance_improved_wrath` etc., so the new translation
entries apply to those as well.

Not affected: raid comp share codes (`SPEC_ORDER` is spec-level) and gear codes.

## 6. Manual overrides

Our talent files currently match the 11-11 snapshot exactly on every field the
runbook checks, except the 4 deliberate `renamedFrom` edits. So there was no hand drift since the last sync.

| Override | Where | Status with the new data |
|---|---|---|
| Sniper Shot `renamedFrom: "Aimed Shot"` (vendor: none) | `data/talents/hunter.json` | Still applies, vendor unchanged. The apply script keeps it. |
| Soul Siphon: no `renamedFrom` (vendor: Improved Drain Life) | `warlock.json` | Still applies, vendor unchanged. |
| Fel Vitality `renamedFrom: "Fel Stamina"` (vendor: Fel Intellect) | `warlock.json` | Still applies, vendor unchanged. |
| Bastion: no `renamedFrom` (vendor: One-Handed Weapon Specialization) | `warrior.json` | Still applies, vendor unchanged. |
| `reqText` ×7 (Druid form and Warrior stance/shield requirements) | druid/warrior.json | Still applies (vendor has no such field). None are on changed talents. |
| `classic.replaces` ×2 (Hack and Slash, Weaponmaster) | rogue/warrior.json | Match the vendor. No conflict. |
| `classic.note` Premeditation "no longer requires Stealth (Classic did)" | rogue.json | Vendor's note (already in 11-11) also says "no longer requires Preparation". Ours is a shortened copy. Small, not caused by this pull. |
| `confidenceNote` on **Bloodthirst** and **Last Stand** ("prereq arrow's removal … unconfirmed pending the live game", from 2026-10-02) | warrior.json | **Stale, can be dropped.** Both are `confirmed`. Bloodthirst *has* a prereq (Death Wish) now, so the note contradicts the tree, and the note still renders in the tooltip (`TalentNode.tsx:566`). Older than this pull. |
| `data/raid-buffs.json` Vampiric Embrace summary "Party healed for 20%…" | hand-curated | **Conflicts**: should become 10%. `build` field (`1.60.1.70888 + server hotfixes 2026-11-10`) also needs updating. Moonkin Form "+3% crit" is still right; the new +10% Arcane/Nature damage is personal, not a raid buff. |
| Windfury Weapon vs Windfury Totem | raid-buffs.json has no Windfury Weapon entry | No conflict. The removed tooltip line hints that the weapon imbue no longer cancels the totem's personal benefit. Worth a look for raid comp, not required. |
| `build-spellbooks.js` preserved data (General tab, `demoRace`, `notes`, "Pet" tab label) | script | Still applies. Hunter Enchanted Flare/Lacerate are vendor rows, not ours, so they drop on regenerate. |
| `build-talent-spell-links.js` `EXCLUDE_PAIRS` | script | Empty. Nothing to carry. |
| `data/patch-notes/1.60.1.70753.json` `pendingInData` (4 items: bear threat, Hunter AP coeffs, Rogue poison AP, Maelstrom Weapon) | hand | None landed in this pull. All still pending. |
| `data/legacy-perks.json` `source` says client 69876 | hand-applied | Perk content unchanged. Only the label is stale (vendor now says 71139). |
| `data/racials.json` | hand-applied | Vendor `racials` unchanged. Nothing to do. |

**Corrections inside generated files** (`data/spellbooks.json`,
`data/talent-spell-links.json`): none known. The 11-11 sync rebuilt
`spellbooks.json` from the *old* snapshot and got HEAD back exactly, and no commit
since touched either file (last change `1cc85171`, the sync itself). I didn't
re-run the generators to re-prove it (no-transform rule); that's step one of
applying. `data/talents/*.json` aren't regenerated wholesale: the apply script
keeps `confidence`, `confidenceNote`, `reqText`, `replaces` and `note`.

## 7. Recommendation

The update is small and the existing tooling handles it. Follow Runbook §1 with
these specifics:

1. **No script changes needed first.** Validate as the runbook says: apply
   11-03 → 11-11 to a copy of HEAD, expect no change. Then dry-run
   `apply-talent-sync.js talentsforever-2026-12-03.json --prev talentsforever-2026-11-11.json`
   and expect the 4 Druid id-map lines in §3.
2. **Build codes v10 → v11** (Druid Balance membership changed): add
   `V10_TREE_ORDER = { druid: { Balance: [...] } }` generated from HEAD's
   `druid.json`, wire it into the merge chain, and add translations
   `balance_improved_wrath → balance_starlight_wrath`,
   `balance_improved_moonfire → balance_moon_and_stars`,
   `balance_moonfury → null`. Add a v10 decode test and update the `^10-` assertion.
3. Regenerate spellbooks + talent-spell-links (key spells by name, ignore
   `src`). Expected: Hunter −2 spells, ~16 tooltip changes.
4. Bump `TalentTreeGrid.tsx`'s snapshot import to 12-03.
5. Raid comp: Vampiric Embrace summary 20% → 10%, update `build`.
6. Drop the two stale Warrior `confidenceNote`s (separate small change, your call).
7. Optional: update `legacy-perks.json` `source` to the 71139 label, and add a
   `site-changelog.json` entry ("Balance Druid reworked; old Druid links refund
   Moonfury and Improved Starfire ranks 3–5").
8. Rendered check per Runbook §1.10, at least the Druid page and one old v10
   Druid link.

## Decisions for Sam

1. **Go ahead with the sync?** It's a hotfix-sized diff (one tree, a handful of tooltips).
2. **Old Druid links:** carry Improved Wrath → Starlight Wrath and Improved Moonfire →
   Moon and Stars points over (renames per the vendor), and refund Moonfury
   rather than moving them onto Dreamstate? (My recommendation: yes. That's the runbook default.)
3. **Global version bump side effect:** bumping to v11 hides the talent-order panel on
   every class's old `?order=10.…` links, not just Druid. Accept it (it's how every
   previous bump worked), or have `decodeOrder` accept a version when that class's trees
   are unchanged (a code change, out of scope today)?
4. **Stale Warrior notes:** delete the Bloodthirst and Last Stand `confidenceNote`s?
5. **Raw snapshot:** commit `talentsforever-2026-12-03.json` with the sync, as with
   every earlier snapshot (the folder is tracked, not gitignored)?
6. **Build label:** the vendor still says 70755 for talents but 71139 for Legacy.
   Read `window.UPDATES` on talentsforever.com to label this snapshot properly before
   publishing a What's New entry?
