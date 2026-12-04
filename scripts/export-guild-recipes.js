#!/usr/bin/env node
// Exports every crafting recipe the site shows (data/professions-catalog/,
// the merged output of scripts/build-professions.js, with item names
// hydrated from data/items.json the way lib/profession-utils.ts does) to
// exports/guild-recipes/ for an external spreadsheet. Read-only: it writes
// only under exports/ (gitignored). Run: npm run export:guild-recipes

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { PROFESSIONS } = require("./lib/professions-config");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "exports", "guild-recipes");
const SITE_URL = fs.readFileSync(path.join(ROOT, "lib", "site.ts"), "utf8").match(/SITE_URL = "([^"]+)"/)[1];

// Spreadsheet cell: neutralize formula injection, then RFC 4180 quoting.
function csvCell(value) {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
assert.strictEqual(csvCell('a "b", c'), '"a ""b"", c"');
assert.strictEqual(csvCell("=SUM(A1)"), "'=SUM(A1)");
assert.strictEqual(csvCell("-1"), "'-1");
assert.strictEqual(csvCell(null), "");

function csv(header, rows) {
  // BOM so Excel reads UTF-8; CRLF per RFC 4180.
  return "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// "–" (one Enchanting recipe has no known skill) and blanks become null.
const skill = (v) => (/^\d+$/.test(String(v ?? "")) ? Number(v) : null);

function main() {
  const items = new Map(
    JSON.parse(fs.readFileSync(path.join(ROOT, "data", "items.json"), "utf8")).items.map((i) => [i.itemId, i])
  );
  // Same fallback as resolveProfessionItem: catalog name when the id is unknown.
  const ref = (r) => ({ name: (r.itemId != null && items.get(r.itemId)?.name) || r.name, itemId: r.itemId ?? null });

  const recipes = [];
  for (const prof of PROFESSIONS) {
    const catalog = JSON.parse(
      fs.readFileSync(path.join(ROOT, "data", "professions-catalog", `${prof.id}.json`), "utf8")
    );
    for (const r of catalog.recipes) {
      const item = ref(r.item);
      recipes.push({
        profession: catalog.name,
        recipeName: r.name,
        craftedItem: item,
        // The site treats a missing yield as 1 (CraftingCalculator: makesQty ?? 1).
        quantityProduced: r.makesQty ?? 1,
        quantityStated: r.makesQty != null,
        requiredSkill: skill(r.rank),
        skillColors: {
          orange: skill(r.skills?.orange),
          yellow: skill(r.skills?.yellow),
          green: skill(r.skills?.green),
          gray: skill(r.skills?.grey),
        },
        reagents: r.reagents.map((g) => ({ ...ref(g.item), count: g.qty })),
        tools: null, // not in our data
        specialization: null, // not in our data
        learnedFrom: r.source, // "Trainer" or "Recipe" (a learnable recipe item; vendor/drop/quest not recorded)
        recipeItemId: null, // not in our data
        category: r.category,
        categoryConfident: r.categoryConfident,
        provenance: "foreverchanges.pro",
        url:
          item.itemId != null
            ? `${SITE_URL}/items/${item.itemId}`
            : `${SITE_URL}/reference/professions/${prof.id}?q=${encodeURIComponent(r.name)}`,
      });
    }
  }

  // Mining's smelting table (gathering catalog, different shape). The page
  // shows the item name (raw names carry a "New" badge artifact) and the
  // source gives no reagent counts or recipe rank.
  const mining = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "professions-catalog", "mining.json"), "utf8"));
  for (const s of mining.smelting ?? []) {
    const item = ref({ itemId: s.item?.itemId, name: s.item?.name ?? s.name });
    recipes.push({
      profession: "Mining",
      recipeName: item.name,
      craftedItem: item,
      quantityProduced: s.makesQty ?? 1,
      quantityStated: s.makesQty != null,
      requiredSkill: skill(s.skills?.orange),
      skillColors: {
        orange: skill(s.skills?.orange),
        yellow: skill(s.skills?.yellow),
        green: skill(s.skills?.green),
        gray: skill(s.skills?.grey),
      },
      reagents: s.mats.map((m) => ({ ...ref({ itemId: m.itemId, name: m.name }), count: null })),
      tools: null,
      specialization: null,
      learnedFrom: s.source,
      recipeItemId: null,
      category: "Smelting",
      categoryConfident: true,
      provenance: "foreverchanges.pro",
      url: item.itemId != null ? `${SITE_URL}/items/${item.itemId}` : `${SITE_URL}/reference/professions/mining`,
    });
  }

  const profOrder = new Map([...PROFESSIONS.map((p) => p.name), "Mining"].map((n, i) => [n, i]));
  recipes.sort(
    (a, b) =>
      profOrder.get(a.profession) - profOrder.get(b.profession) ||
      (a.requiredSkill ?? Infinity) - (b.requiredSkill ?? Infinity) ||
      a.recipeName.localeCompare(b.recipeName)
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const generatedAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(OUT_DIR, "recipes.json"),
    JSON.stringify({ generatedAt, source: "data/professions-catalog/*.json + data/items.json", count: recipes.length, recipes }, null, 2) + "\n"
  );

  const header = [
    "profession", "recipe_name", "crafted_item_name", "crafted_item_id", "quantity_produced",
    "required_skill", "skill_orange", "skill_yellow", "skill_green", "skill_gray", "reagents",
    "tools", "specialization", "learned_from", "recipe_item_id", "category", "category_confident",
    "provenance", "forevercraft_url",
  ];
  fs.writeFileSync(
    path.join(OUT_DIR, "recipes.csv"),
    csv(
      header,
      recipes.map((r) => [
        r.profession, r.recipeName, r.craftedItem.name, r.craftedItem.itemId, r.quantityProduced,
        r.requiredSkill, r.skillColors.orange, r.skillColors.yellow, r.skillColors.green, r.skillColors.gray,
        r.reagents.map((g) => (g.count == null ? g.name : `${g.count}x ${g.name}`)).join("; "),
        r.tools, r.specialization, r.learnedFrom, r.recipeItemId, r.category, r.categoryConfident ? "yes" : "no",
        r.provenance, r.url,
      ])
    )
  );
  fs.writeFileSync(
    path.join(OUT_DIR, "recipe-reagents.csv"),
    csv(
      ["profession", "recipe_name", "reagent_name", "reagent_id", "count"],
      recipes.flatMap((r) => r.reagents.map((g) => [r.profession, r.recipeName, g.name, g.itemId, g.count]))
    )
  );

  const counts = {};
  for (const r of recipes) counts[r.profession] = (counts[r.profession] || 0) + 1;
  fs.writeFileSync(path.join(OUT_DIR, "README.md"), readme(generatedAt, counts, recipes.length));
  console.log(`Wrote ${recipes.length} recipes to ${path.relative(ROOT, OUT_DIR)}`);
  for (const [p, n] of Object.entries(counts)) console.log(`  ${p}: ${n}`);
}

function readme(generatedAt, counts, total) {
  return `# Guild recipe export

Generated ${generatedAt} by \`npm run export:guild-recipes\` (scripts/export-guild-recipes.js).

## Source
Forevercraft's profession catalog (\`data/professions-catalog/*.json\`, built by
\`scripts/build-professions.js\` from the foreverchanges.pro recipe scrape in
\`data/professions/\`), with item names and IDs from \`data/items.json\`
(foreverchanges, client build 1.60.1.70888). This is the same data the
Professions pages and the Crafting Calculator show. Nothing was fetched.

## Counts
${Object.entries(counts).map(([p, n]) => `- ${p}: ${n}`).join("\n")}
- Total: ${total}

Secondary professions with recipes: Cooking and First Aid. Mining is its
smelting table (14 bars; the source has no reagent counts, so those cells
show the reagent name only). Herbalism, Skinning and Fishing have no recipes.

## Files
- \`recipes.csv\`: one row per recipe, sorted by profession, then required skill.
- \`recipe-reagents.csv\`: one row per recipe and reagent, for material totals
  (a pivot table on reagent_name summing count).
- \`recipes.json\`: the same data, reagents as arrays.

## Columns (recipes.csv)
| Column | Meaning |
|---|---|
| profession | Profession name |
| recipe_name | Recipe name as the site lists it |
| crafted_item_name, crafted_item_id | The item made. ID blank when the name didn't match an item |
| quantity_produced | Items per craft. 1 unless the source states a yield (the Crafting Calculator assumes the same) |
| required_skill | Skill needed to learn/craft (same as skill_orange) |
| skill_orange/yellow/green/gray | Skill-up color thresholds |
| reagents | "2x Linen Cloth; 1x Coarse Thread" |
| tools | Always blank: our data has no tools or catalysts |
| specialization | Always blank: our data has no specializations |
| learned_from | "Trainer" or "Recipe" (learned from a recipe item; vendor, drop or quest isn't recorded) |
| recipe_item_id | Always blank: our data doesn't link recipe items |
| category, category_confident | The site's category filter, and whether it was assigned from a real signal ("no" = best guess) |
| provenance | Where the recipe data came from |
| forevercraft_url | The item's page on forevercraft.app, or the profession page searched for the recipe when there's no item |

## Import
**Google Sheets:** File > Import > Upload, pick \`recipes.csv\`, Separator
type: Comma. Leave "Convert text to numbers" on.

**Excel:** Data > From Text/CSV, pick \`recipes.csv\`, File Origin: 65001:
Unicode (UTF-8), Delimiter: Comma, then Load.

Cells that would start with =, +, - or @ are prefixed with ' so they import
as text, not formulas.
`;
}

main();
