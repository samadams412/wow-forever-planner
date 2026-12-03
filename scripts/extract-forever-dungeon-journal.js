#!/usr/bin/env node
// Snapshots the ForeverDungeonJournal addon (by Exehn) into
// data/sources/forever-dungeon-journal/journal.json and converts its dungeon
// map art to public/images/dungeon-pin-maps/*.webp.
//
//   node scripts/extract-forever-dungeon-journal.js "<path to ...\AddOns\ForeverDungeonJournal>"
//
// The addon is read in place and never written to, and its Lua is parsed as
// data (scripts/lib/lua-static.js), never executed. Its final data is the static
// tables PLUS two load-time patches, both replayed here by hand:
//   - Data/QuestUpdates.lua "drownedloot": The Drowned City's boss drops and its
//     Primeval Elemental row;
//   - Data/SharedLoot.lua: items several bosses share (kept per boss as
//     `sharedLoot`).
// A new addon version can add patches of its own: grep Data/QuestUpdates.lua
// for `.loot` / `bosses` before trusting a re-run.
//
// Map art: classic dungeons use the game's own world-map art (Media/Maps/
// <Name><floor>.blp, 1002x668 visible in a 1024 texture). Zul'Farrak's TGA is the
// game's map art too (the addon's note: "this client has no Zul'Farrak map").
// The new dungeons' TGAs are "Atlas de Azeroth: Forever" maps by Santiago Reyes
// (addon SOURCES.txt); build-dungeons.js credits him wherever they render.
// Boss x/y in the addon are 0-1 over the visible art, so pins need no transform.
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { decodeBlpData, encodeToPNGAuto } = require("@pinta365/blp");
const { collectAssignments } = require("./lib/lua-static");

const ROOT = path.join(__dirname, "..");
const OUT_JSON = path.join(ROOT, "data", "sources", "forever-dungeon-journal", "journal.json");
const OUT_IMG = path.join(ROOT, "public", "images", "dungeon-pin-maps");
const IMG_URL = "/images/dungeon-pin-maps";

const ADDON = process.argv[2];
if (!ADDON || !fs.existsSync(path.join(ADDON, "ForeverDungeonJournal.toc"))) {
  console.error("usage: node scripts/extract-forever-dungeon-journal.js <ForeverDungeonJournal addon folder>");
  process.exit(1);
}
const read = (rel) => fs.readFileSync(path.join(ADDON, rel), "utf8");
const assignments = (rel, consts) => collectAssignments(read(rel), consts);
const one = (list, target) => {
  const hit = list.filter((a) => a.target === target);
  if (hit.length !== 1) throw new Error(`expected one assignment to ${target}, found ${hit.length}`);
  return hit[0].value;
};
const isExpr = (v) => v && typeof v === "object" && "$expr" in v;
const arr = (v) => (Array.isArray(v) ? v : v && typeof v === "object" && !isExpr(v) ? Object.values(v) : []);

const toc = read("ForeverDungeonJournal.toc");
const tocField = (k) => (toc.match(new RegExp(`^## ${k}:\\s*(.+)$`, "m")) || [])[1]?.trim() ?? null;

// ---- dungeons ---------------------------------------------------------------
const dungeonsLua = assignments("Data/Dungeons.lua");
const db = { ...one(dungeonsLua, "FDJ.DB") };
for (const a of dungeonsLua) {
  const m = a.target.match(/^(?:FDJ\.)?DB\[("(?:[^"\\]|\\.)*")\]$/);
  if (m) db[JSON.parse(m[1])] = a.value;
}
const order = one(dungeonsLua, "FDJ.ORDER");

// Loot rows are positional {id, name, slot, quality[, dropsFrom[, "RANDOM_ENCHANT"]]},
// sometimes with a keyed `tip` (tooltip lines), which makes luaparse hand back an
// object keyed "1".."n".
function lootItem(row) {
  const r = Array.isArray(row) ? row : [row["1"], row["2"], row["3"], row["4"], row["5"], row["6"]];
  const [itemId, name, slot, quality, dropsFrom, flag] = r;
  if (typeof itemId !== "number" || typeof name !== "string") throw new Error(`bad loot row ${JSON.stringify(row)}`);
  return {
    itemId: itemId > 0 ? itemId : null, // the addon writes 0 for "ID not known yet"
    name,
    slot: typeof slot === "string" ? slot : null,
    quality: typeof quality === "number" ? quality : null,
    dropsFrom: typeof dropsFrom === "string" && dropsFrom ? dropsFrom : null,
    randomEnchant: flag === "RANDOM_ENCHANT",
  };
}

// Replay "drownedloot" (see header). Its LOOT table is the only local named
// LOOT in QuestUpdates.lua; assert that so a new one can't slip in silently.
const updates = assignments("Data/QuestUpdates.lua");
const drownedLoot = updates.filter((a) => a.target === "LOOT");
if (drownedLoot.length !== 1) throw new Error(`expected 1 LOOT table in QuestUpdates.lua, found ${drownedLoot.length}`);
const drowned = db["The Drowned City"];
if (!arr(drowned.bosses).some((b) => b.name === "Primeval Elemental")) {
  const at = arr(drowned.bosses).findIndex((b) => b.name === "Deathless Marrow");
  drowned.bosses = arr(drowned.bosses);
  drowned.bosses.splice(at + 1, 0, { name: "Primeval Elemental", portraitNpcID: 270887, aliases: ["Primeval Elemental"], loot: [] });
}
for (const b of arr(drowned.bosses)) {
  b.loot = arr(b.loot);
  for (const row of arr(drownedLoot[0].value[b.name])) {
    if (!b.loot.some((l) => lootItem(l).name === lootItem(row).name)) b.loot.push(row);
  }
}

// Shared loot: SHARED = { {id, name, { [dungeon] = {boss, ...} }, slot?}, ... }.
const sharedLua = read("Data/SharedLoot.lua");
const sharedConsts = {};
for (const a of collectAssignments(sharedLua)) if (a.depth === 0 && typeof a.value === "string") sharedConsts[a.target] = a.value;
const shared = one(collectAssignments(sharedLua, sharedConsts), "SHARED");
const sharedByBoss = {}; // dungeon -> boss -> items
for (const entry of arr(shared)) {
  const [itemId, name, where, slot] = arr(entry);
  for (const [dungeon, bosses] of Object.entries(where)) {
    for (const boss of arr(bosses)) {
      ((sharedByBoss[dungeon] ||= {})[boss] ||= []).push({ itemId, name, slot: slot ?? null, quality: 3, dropsFrom: null, randomEnchant: false });
    }
  }
}
// drownedloot also gives Primeval Elemental the shared Linken's Boots.
const pe = ((sharedByBoss["The Drowned City"] ||= {})["Primeval Elemental"] ||= []);
if (!pe.some((i) => i.itemId === 271718)) pe.push({ itemId: 271718, name: "Linken's Boots of Iron", slot: "Feet, Mail", quality: 3, dropsFrom: null, randomEnchant: false });

// Boss levels: Bosses.lua, then drownedloot's overrides.
const bossLevels = one(assignments("Data/Bosses.lua"), "FDJ.BOSS_LEVELS");
const drownedLevels = updates.filter((a) => /^levels\[/.test(a.target));
for (const a of drownedLevels) (bossLevels["The Drowned City"] ||= {})[JSON.parse(a.target.slice(7, -1))] = a.value;

const dungeons = {};
for (const name of arr(order)) {
  const d = db[name];
  if (!d) throw new Error(`ORDER names unknown dungeon ${name}`);
  const levels = bossLevels[name] || {};
  dungeons[name] = {
    level: d.level,
    itemsIncomplete: !!d.fullItemsTBD,
    bosses: arr(d.bosses).map((b) => ({
      name: b.name,
      npcID: b.npcID ?? null,
      aliases: arr(b.aliases),
      kind: b.trash ? "trash" : b.rare ? "rare" : "boss",
      optional: !!b.optional,
      level: levels[b.name] ?? null,
      loot: arr(b.loot).map(lootItem),
      probableLoot: arr(b.probableLoot).map(lootItem),
      sharedLoot: sharedByBoss[name]?.[b.name] ?? [],
    })),
  };
}

// ---- maps ------------------------------------------------------------------
const journalLua = assignments("Core/Journal.lua");
const dungeonMaps = one(journalLua, "FDJ.DUNGEON_MAPS");
const slug = (s) => s.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase();

function decodeTga(buf) {
  const idLen = buf[0], type = buf[2], w = buf.readUInt16LE(12), h = buf.readUInt16LE(14), bpp = buf[16], desc = buf[17];
  if ((type !== 2 && type !== 10) || (bpp !== 24 && bpp !== 32)) throw new Error(`unsupported TGA type ${type}/${bpp}bpp`);
  const px = bpp / 8, out = Buffer.alloc(w * h * 4);
  let src = 18 + idLen, n = 0;
  const put = (o) => { const d = n++ * 4; out[d] = buf[o + 2]; out[d + 1] = buf[o + 1]; out[d + 2] = buf[o]; out[d + 3] = px === 4 ? buf[o + 3] : 255; };
  while (n < w * h) {
    if (type === 2) { put(src); src += px; continue; }
    const head = buf[src++], count = (head & 0x7f) + 1;
    if (head & 0x80) { for (let i = 0; i < count; i++) put(src); src += px; }
    else for (let i = 0; i < count; i++) { put(src); src += px; }
  }
  const img = sharp(out, { raw: { width: w, height: h, channels: 4 } });
  return { img: desc & 0x20 ? img : img.flip(), w, h }; // bit 5 clear = rows stored bottom-up
}

async function convertFloor(floor) {
  let decoded, file;
  if (typeof floor.texture === "string") {
    file = `Media/${floor.texture.split("\\").pop()}`;
    if (!fs.existsSync(path.join(ADDON, `${file}.tga`))) return null;
    decoded = decodeTga(fs.readFileSync(path.join(ADDON, `${file}.tga`)));
  } else if (typeof floor.tiles === "string") {
    file = `Media/Maps/${floor.tiles.split("\\").pop().replace(/_$/, "")}`;
    if (!fs.existsSync(path.join(ADDON, `${file}.blp`))) return null; // e.g. Scholomance: client tiles only
    const raw = fs.readFileSync(path.join(ADDON, `${file}.blp`));
    const png = Buffer.from(await encodeToPNGAuto(decodeBlpData(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength))));
    const meta = await sharp(png).metadata();
    decoded = { img: sharp(png), w: meta.width, h: meta.height, tiles: true };
  } else return null;
  // Visible art: tiles are 1002x668 of a 1024-wide texture; TGAs say texRight/texBottom.
  const width = Math.round(decoded.w * (floor.texRight ?? (decoded.tiles ? 1002 / 1024 : 1)));
  const height = Math.round(decoded.h * (floor.texBottom ?? (decoded.tiles ? 668 / 1024 : 1)));
  const name = slug(path.basename(file));
  // Round-trip through PNG: sharp can't chain flip() and extract() on raw input reliably.
  const flat = await decoded.img.png().toBuffer();
  await sharp(flat).extract({ left: 0, top: 0, width, height }).webp({ quality: 85 }).toFile(path.join(OUT_IMG, `${name}.webp`));
  return { src: `${IMG_URL}/${name}.webp`, width, height, sourceFile: path.basename(file), art: file.startsWith("Media/Maps/") || /ZulFarrak/.test(file) ? "game" : "santiago-reyes" };
}

// Only dungeons foreverchanges has no pin map for use the addon's
// (build-dungeons.js picks one map source per dungeon), so only those are
// converted; the rest would be dead weight in public/.
const SLUG_MAP = require("./dungeon-source-map");
const FC_DIR = path.join(ROOT, "data", "sources", "foreverchanges", "dungeon_data");
const fcHasMap = (fc) => {
  const p = path.join(FC_DIR, `${fc}.mapdata.json`);
  return fs.existsSync(p) && !!JSON.parse(fs.readFileSync(p, "utf8")).map;
};
const NEEDS_MAP = new Set(Object.values(SLUG_MAP).filter((s) => !fcHasMap(s.fc)).map((s) => s.fdj));

async function main() {
  fs.rmSync(OUT_IMG, { recursive: true, force: true });
  fs.mkdirSync(OUT_IMG, { recursive: true });
  const maps = {};
  for (const [name, m] of Object.entries(dungeonMaps)) {
    if (!dungeons[name] || !NEEDS_MAP.has(name)) continue;
    const floors = [];
    for (const f of arr(m.floors)) floors.push(await convertFloor(f));
    if (floors.some((f) => !f)) { console.log(`map skipped (art not in the addon): ${name}`); continue; }
    const pin = (p) => ({ name: p.name ?? null, floor: p.floor ?? 1, x: p.x, y: p.y });
    maps[name] = {
      floors,
      entrance: m.entrance && !isExpr(m.entrance) ? pin(m.entrance) : null,
      bosses: arr(m.bosses).filter((b) => typeof b.x === "number").map(pin),
    };
  }

  const out = {
    _readme: "Generated by scripts/extract-forever-dungeon-journal.js from the ForeverDungeonJournal addon. Do not edit; re-run the script. Dungeons are keyed by the addon's English names.",
    addon: { title: tocField("Title"), author: tocField("Author"), version: tocField("Version"), interface: tocField("Interface") },
    dungeons,
    maps,
  };
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(out, null, 1) + "\n");
  const bosses = Object.values(dungeons).flatMap((d) => d.bosses);
  console.log(`addon ${out.addon.version}: ${Object.keys(dungeons).length} dungeons, ${bosses.length} boss rows, ` +
    `${bosses.reduce((n, b) => n + b.loot.length, 0)} loot rows, ${Object.keys(maps).length} maps -> ${path.relative(ROOT, OUT_JSON)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
