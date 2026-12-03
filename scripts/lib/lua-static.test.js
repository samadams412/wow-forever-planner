const test = require("node:test");
const assert = require("node:assert/strict");
const { collectAssignments } = require("./lua-static");

test("literal tables become JS values, non-literals stay as $expr", () => {
  const src = `
local BFD = "Blackfathom Deeps"
FDJ.DB = {
  ["Hall of Thanes"] = { level = "13-20", bosses = { { name = "Plunder", npcID = 261311, loot = { {270228, "Golemheart Stave", "Two-Hand, Staff", 3} } } } },
}
FDJ.MAP = { texBottom = 683 / 1024, where = BFD, f = foo(), neg = -2, row = {1, "a", tip = {"x"}} }
do
  local LOOT = { ["Zul'Alai"] = { {274599, "Oathbound Bracers", "Wrist, Leather", 3} } }
end
local s = "it\\'s \\"quoted\\" \\226\\128\\162"`;
  const all = collectAssignments(src, { BFD: "Blackfathom Deeps" });
  const get = (t) => all.find((a) => a.target === t).value;

  assert.deepEqual(get("FDJ.DB")["Hall of Thanes"].bosses[0].loot[0], [270228, "Golemheart Stave", "Two-Hand, Staff", 3]);
  const map = get("FDJ.MAP");
  assert.equal(map.texBottom, 683 / 1024);
  assert.equal(map.where, "Blackfathom Deeps");
  assert.equal(map.f.$expr, "foo()");
  assert.equal(map.neg, -2);
  assert.deepEqual(map.row, { 1: 1, 2: "a", tip: ["x"] }); // mixed table: positional keys "1".."n"
  const loot = all.find((a) => a.target === "LOOT");
  assert.equal(loot.depth, 1); // found inside the do-block
  assert.equal(loot.value["Zul'Alai"][0][1], "Oathbound Bracers");
  assert.equal(get("s").slice(0, 13), `it's "quoted"`);
});
