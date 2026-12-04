import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { encodeBuild, decodeBuild } from "./build-code.ts";
import type { ClassTalentData } from "./wow-data.ts";

// build-code.ts and talent-rules.ts only ever import *types* from
// "@/lib/wow-data" (erased at runtime), so this test imports them by
// relative path and never has to resolve the "@/" tsconfig alias. The real
// warrior talent file is read directly off disk for the same reason --
// using the real, current data (rather than a hand-rolled fixture) is what
// actually exercises the frozen historical orderings in build-code.ts,
// since those are keyed to real warrior talent ids.
const warrior = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", "data", "talents", "warrior.json"), "utf8")
) as ClassTalentData;

test("encodeBuild -> decodeBuild round-trips a current-version build", () => {
  const ranks = {
    arms_improved_heroic_strike: 3,
    arms_improved_rend: 3,
    arms_deep_wounds: 3,
    fury_death_wish: 1,
    fury_bloodthirst: 1,
    protection_shield_specialization: 5,
    protection_concussion_blow: 1,
    protection_shield_slam: 1,
  };
  const code = encodeBuild(warrior, ranks);
  assert.match(code, /^11-/); // CURRENT_VERSION
  assert.deepEqual(decodeBuild(warrior, code), ranks);
});

test("encodeBuild omits zero-rank talents; decode never reports a 0", () => {
  const code = encodeBuild(warrior, { protection_last_stand: 1 });
  const ranks = decodeBuild(warrior, code);
  assert.deepEqual(ranks, { protection_last_stand: 1 });
  assert.equal("arms_improved_heroic_strike" in ranks, false);
});

test("decodeBuild repairs a point left in a talent whose prereq is no longer met", () => {
  // arms_impale requires 3 ranks in arms_deep_wounds. A code with impale
  // spent but deep_wounds at 0 can arrive from a frozen-order migration or
  // a hand-edited link; the decoder should drop it rather than keep an
  // impossible state.
  const code = encodeBuild(warrior, { arms_impale: 2 });
  const ranks = decodeBuild(warrior, code);
  assert.deepEqual(ranks, {});
});

test("decodeBuild clamps a rank above the talent's current maxRank", () => {
  // protection_shield_specialization has maxRank 5; hand-build a current-
  // version code with a "6" digit in its slot.
  const trees = warrior.trees.map((t) => [...t.talents].sort((a, b) => a.tier - b.tier || a.col - b.col));
  const protIndex = warrior.trees.findIndex((t) => t.name === "Protection");
  const body = trees
    .map((talents, i) =>
      talents.map((t) => (i === protIndex && t.id === "protection_shield_specialization" ? "6" : "0")).join("")
    )
    .join("-");
  const ranks = decodeBuild(warrior, `9-${body}`);
  assert.equal(ranks.protection_shield_specialization, 5);
});

test("decodeBuild (unversioned legacy code) drops talents removed from Protection pre-versioning", () => {
  // LEGACY_TREE_ORDER.warrior.Protection is the pre-2026-09-18 shape: 19
  // slots including protection_vitality and protection_toughness, both
  // removed outright since (LEGACY_ID_TRANSLATION maps both to null).
  // protection_shield_slam is the last slot and survives unchanged.
  const legacyOrder = [
    "protection_shield_specialization",
    "protection_anticipation",
    "protection_improved_bloodrage",
    "protection_toughness",
    "protection_improved_thunder_clap",
    "protection_last_stand",
    "protection_master_of_defense",
    "protection_improved_revenge",
    "protection_defiance",
    "protection_improved_sunder_armor",
    "protection_improved_disarm",
    "protection_vanguard",
    "protection_improved_shield_wall",
    "protection_concussion_blow",
    "protection_improved_shield_bash",
    "protection_vitality",
    "protection_focused_rage",
    "protection_bastion",
    "protection_shield_slam",
  ];
  const digits = legacyOrder.map((id) =>
    id === "protection_toughness" || id === "protection_vitality"
      ? "3"
      : id === "protection_shield_slam"
        ? "1"
        : "0"
  );
  // Arms/Fury segments empty (no points), Protection segment is this legacy order.
  const legacyCode = ["", "", digits.join("")].join("-");
  const ranks = decodeBuild(warrior, legacyCode);
  // protection_concussion_blow is a prereq (rank 1) of shield_slam -- the
  // legacy order has it at 0 here, so repairPrereqs should drop shield_slam too.
  assert.deepEqual(ranks, {});
});

test("decodeBuild (unversioned legacy code) keeps unaffected talents and drops only removed ones", () => {
  const legacyOrder = [
    "protection_shield_specialization",
    "protection_anticipation",
    "protection_improved_bloodrage",
    "protection_toughness",
    "protection_improved_thunder_clap",
    "protection_last_stand",
    "protection_master_of_defense",
    "protection_improved_revenge",
    "protection_defiance",
    "protection_improved_sunder_armor",
    "protection_improved_disarm",
    "protection_vanguard",
    "protection_improved_shield_wall",
    "protection_concussion_blow",
    "protection_improved_shield_bash",
    "protection_vitality",
    "protection_focused_rage",
    "protection_bastion",
    "protection_shield_slam",
  ];
  const digits = legacyOrder.map((id) => {
    if (id === "protection_toughness" || id === "protection_vitality") return "2";
    if (id === "protection_concussion_blow") return "1";
    if (id === "protection_shield_slam") return "1";
    return "0";
  });
  const legacyCode = ["", "", digits.join("")].join("-");
  const ranks = decodeBuild(warrior, legacyCode);
  assert.deepEqual(ranks, {
    protection_concussion_blow: 1,
    protection_shield_slam: 1,
  });
});

test("decodeBuild (version 4 code) translates a cross-tree rename and drops outright removals", () => {
  // V4_TREE_ORDER.warrior.Fury is the shape immediately before the
  // 2026-10-03 hotfix: fury_iron_will (index 2) moved to Protection as
  // protection_iron_will; fury_improved_cleave (index 4) was removed
  // outright; fury_bloodthirst (last) is unaffected, but has needed
  // fury_death_wish since 2026-11-03, so the code spends a point there too.
  const v4Fury = [
    "fury_booming_voice",
    "fury_cruelty",
    "fury_iron_will",
    "fury_unbridled_wrath",
    "fury_improved_cleave",
    "fury_piercing_howl",
    "fury_blood_craze",
    "fury_boundless_rage",
    "fury_dual_wield_specialization",
    "fury_raging_blows",
    "fury_enrage",
    "fury_improved_execute",
    "fury_precision",
    "fury_death_wish",
    "fury_improved_intercept",
    "fury_improved_berserker_rage",
    "fury_flurry",
    "fury_bloodthirst",
  ];
  const digits = v4Fury.map((id) => {
    if (id === "fury_iron_will") return "4";
    if (id === "fury_improved_cleave") return "2";
    if (id === "fury_death_wish") return "1";
    if (id === "fury_bloodthirst") return "1";
    return "0";
  });
  const code = ["4", "", digits.join(""), ""].join("-");
  const ranks = decodeBuild(warrior, code);
  assert.deepEqual(ranks, {
    protection_iron_will: 4,
    fury_death_wish: 1,
    fury_bloodthirst: 1,
  });
});

test("decodeBuild does not itself enforce row-gating (that's talent-rules' job)", () => {
  // A row-gate violation (points in a tier the tree total doesn't unlock)
  // decodes as-is -- repairPrereqs only drops unmet *prereqs*. Row-gating
  // is isValidBuildState's responsibility (see talent-rules.test.ts), which
  // is why canonicalBuildCode in build-tracking-server.ts calls both.
  const ranks = decodeBuild(warrior, encodeBuild(warrior, { protection_bastion: 1 }));
  assert.deepEqual(ranks, { protection_bastion: 1 });
});

const shaman = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", "data", "talents", "shaman.json"), "utf8")
) as ClassTalentData;

test("decodeBuild (version 5 and version 2 codes) uses the right frozen Shaman orders per tree", () => {
  // V5_TREE_ORDER.shaman: Elemental index 0 = convection, 10 = call_of_thunder
  // (removed 2026-10-15, back as a 1-rank talent 2026-11-03, so its point
  // returns); Restoration index 1 = tidal_mastery, 9 = totemic_focus.
  const v5Elemental = "5000000000100000";
  const v5Restoration = "0500000003000000";
  assert.deepEqual(decodeBuild(shaman, ["5", v5Elemental, "", v5Restoration].join("-")), {
    elemental_convection: 5,
    elemental_call_of_thunder: 1,
    restoration_tidal_mastery: 5,
    restoration_totemic_focus: 3,
  });
  // A v2 code: Elemental decodes against V2_TREE_ORDER (index 14 =
  // elemental_alacrity there, elemental_fury in V5), while Restoration still
  // needs V5's order -- the per-tree merge must keep both.
  const v2Elemental = "00000000000000300";
  assert.deepEqual(decodeBuild(shaman, ["2", v2Elemental, "", v5Restoration].join("-")), {
    elemental_elemental_alacrity: 3,
    restoration_tidal_mastery: 5,
    restoration_totemic_focus: 3,
  });
});

const mage = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", "data", "talents", "mage.json"), "utf8")
) as ClassTalentData;

test("decodeBuild (version 6 code) uses the frozen Mage Frost order and drops Piercing Ice", () => {
  // V6_TREE_ORDER.mage.Frost: 2 = elemental_precision (5 -> 3 ranks, renamed Precision
  // 2026-10-30), 4 = permafrost,
  // 6 = frostbite, 7 = piercing_ice (removed 2026-10-22), 10 = improved_blizzard.
  const v6Frost = "0050302300100000000";
  assert.deepEqual(decodeBuild(mage, ["6", "", "", v6Frost].join("-")), {
    frost_precision: 3,
    frost_permafrost: 3,
    frost_frostbite: 2,
    frost_improved_blizzard: 1,
  });
});

const paladin = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", "data", "talents", "paladin.json"), "utf8")
) as ClassTalentData;

test("decodeBuild (version 7 code) follows tree moves and renames, drops removals", () => {
  // V7_TREE_ORDER.paladin.Holy: 1 = divine_intellect (moved to Protection
  // 2026-10-30), 6 = voice_of_truth (removed). Protection 0 = toughness, which
  // must survive although Warrior's removed protection_toughness translates to null.
  assert.deepEqual(decodeBuild(paladin, ["7", "0500003", "5", ""].join("-")), {
    protection_divine_intellect: 5,
    protection_toughness: 5,
  });
  // V7 Retribution: Twist of Light (index 16) is now Unsealed Wrath, which
  // needs Repentance (index 13), so the point carries over.
  assert.deepEqual(decodeBuild(paladin, ["7", "", "", "00000000000001001"].join("-")), {
    retribution_repentance: 1,
    retribution_unsealed_wrath: 1,
  });
  // V7_TREE_ORDER.mage.Fire: 2 = improved_fireball, renamed Accelerant.
  assert.deepEqual(decodeBuild(mage, ["7", "", "005", ""].join("-")), { fire_accelerant: 5 });
});

const rogue = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", "data", "talents", "rogue.json"), "utf8")
) as ClassTalentData;

test("decodeBuild (version 8 code) carries renamed talents, drops removals and Lava Burst", () => {
  // V8_TREE_ORDER.rogue.Combat: 0 = improved_eviscerate (renamed Coup de Grace
  // 2026-11-03), 1 = improved_sinister_strike (renamed Efficient Strikes),
  // 5 = precision (unchanged).
  assert.deepEqual(decodeBuild(rogue, ["8", "", "320003", ""].join("-")), {
    combat_coup_de_grace: 3,
    combat_efficient_strikes: 2,
    combat_precision: 3,
  });
  // V8 Subtlety: 9 = improved_distract and 17 = cutthroat, both removed.
  assert.deepEqual(decodeBuild(rogue, ["8", "", "", "300000000200000003"].join("-")), {
    subtlety_camouflage: 3,
  });
  // V8_TREE_ORDER.shaman.Elemental: 12 = lava_burst, 15 = elemental_mastery.
  // Lava Burst's point drops (replaced by a different talent), so the renamed
  // Lightning Mastery loses its point too: it now needs Call of Thunder.
  const v8Elemental = "5" + "0".repeat(11) + "1" + "00" + "1";
  assert.deepEqual(decodeBuild(shaman, ["8", v8Elemental, "", ""].join("-")), {
    elemental_convection: 5,
  });
});

test("decodeBuild (version 9 code) follows the 2026-11-11 column swaps and drops Raging Blows", () => {
  // V9_TREE_ORDER.warrior.Fury: 9 = raging_blows (removed), 10 = reckless_swings,
  // 16 = flurry, 17 = improved_whirlwind (all three changed column).
  assert.deepEqual(decodeBuild(warrior, ["9", "", "0000000002100000320", ""].join("-")), {
    fury_reckless_swings: 1,
    fury_flurry: 3,
    fury_improved_whirlwind: 2,
  });
  // V9 Combat: 5 = precision, 12 = aggression, 13 = weapon_expertise (now needs
  // 3 Precision), 16 = dual_wield_specialization.
  assert.deepEqual(decodeBuild(rogue, ["9", "", "0000030000003200200", ""].join("-")), {
    combat_precision: 3,
    combat_aggression: 3,
    combat_weapon_expertise: 2,
    combat_dual_wield_specialization: 2,
  });
  // V9 Subtlety: 3 = camouflage, 4 = dirty_deeds, 10 = ghostly_strike.
  assert.deepEqual(decodeBuild(rogue, ["9", "", "", "00032000001"].join("-")), {
    subtlety_camouflage: 3,
    subtlety_dirty_deeds: 2,
    subtlety_ghostly_strike: 1,
  });
});

const druid = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "..", "data", "talents", "druid.json"), "utf8")
) as ClassTalentData;

test("decodeBuild (version 10 code) carries the Balance renames, refunds Moonfury, clamps Improved Starfire", () => {
  // V10_TREE_ORDER.druid.Balance: 0 = improved_wrath (-> starlight_wrath),
  // 3 = improved_moonfire (-> moon_and_stars), 9 = vengeance (needs 2 there),
  // 10 = improved_starfire (5 -> 2 ranks), 14 = moonfury (removed), 15 = moonkin_form.
  // Without the frozen order, Moonfury's 5 points would land on Dreamstate (same cell).
  assert.deepEqual(decodeBuild(druid, ["10", "5002000005500051", "", ""].join("-")), {
    balance_starlight_wrath: 5,
    balance_moon_and_stars: 2,
    balance_vengeance: 5,
    balance_improved_starfire: 2,
    balance_moonkin_form: 1,
  });
});

test("decodeBuild (version 10 code) leaves classes untouched by the 12-03 sync as they were", () => {
  const ranks = {
    arms_improved_rend: 3,
    arms_deep_wounds: 3,
    fury_death_wish: 1,
    fury_bloodthirst: 1,
    protection_shield_specialization: 5,
    protection_concussion_blow: 1,
    protection_shield_slam: 1,
  };
  const v10 = encodeBuild(warrior, ranks).replace(/^11-/, "10-");
  assert.deepEqual(decodeBuild(warrior, v10), ranks);
});
