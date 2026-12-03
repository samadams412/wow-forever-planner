// Maps our own dungeon ids (data/dungeons.json) to the id schemes used by
// the two outside sources this feature pulls from:
//   - fc:  foreverchanges.pro's own dungeon slug (used for both
//          data/sources/foreverchanges/dungeon_data/<fc>.json loot pulls
//          and <fc>.quests.json quest pulls)
//   - art: the art slug in foreverchanges' own CDN path
//          (https://foreverchanges.pro/wow-ui/dungeons/art-<art>.webp) --
//          several dungeons that split into wings on our site/wowtbc.gg
//          share ONE art file on foreverchanges (all three Dire Maul wings
//          use "diremaul", both Blackrock Spire wings use "blackrockspire",
//          both Stratholme sides use "stratholme", and the four Scarlet
//          Monastery wings split 2-and-2 across "scarletmonastery" (SM
//          Graveyard + SM Cathedral) and "scarlethalls" (SM Library + SM
//          Armory) -- confirmed by reading the --art:url(...) CSS variable
//          foreverchanges renders directly on each dungeon's own timeline
//          bar, not guessed from name similarity.
// wowtbc-derived loot (data/dungeon-loot.json) already uses our own
// dungeon.json ids directly (see lib/dungeon-loot.ts's lootKeyFor, which
// only overrides the two Stratholme sides down to one combined "stratholme"
// key) so no separate wowtbc column is needed here.
//   - fdj: the dungeon's name in the ForeverDungeonJournal addon snapshot
//          (data/sources/forever-dungeon-journal/journal.json), which keys by name.
module.exports = {
  "hall-of-thanes": { fc: "hall-of-thanes", art: "hall-of-thanes", fdj: "Hall of Thanes" },
  "ruins-of-lordaeron": { fc: "ruins-of-lordaeron", art: "ruins-of-lordaeron", fdj: "Ruins of Lordaeron" },
  "excavation-site": { fc: "excavation-site", art: "excavation-site", fdj: "Excavation Site: Wetlands" },
  "city-of-dalaran": { fc: "city-of-dalaran", art: "city-of-dalaran", fdj: "City of Dalaran" },
  "drowned-city": { fc: "the-drowned-city", art: "the-drowned-city", fdj: "The Drowned City" },
  "kroldok-stronghold": { fc: "kroldok-stronghold", art: "kroldok-stronghold", fdj: "Krol'dok Stronghold" },
  "alcaz-prison": { fc: "alcaz-prison", art: "alcaz-prison", fdj: "Alcaz Prison" },
  "blackmaw-hold": { fc: "blackmaw-hold", art: "blackmaw-hold", fdj: "Blackmaw Hold" },
  "shapers-terrace": { fc: "shapers-terrace", art: "shapers-terrace", fdj: "Shaper's Terrace" },
  "ragefire-chasm": { fc: "ragefire-chasm", art: "ragefirechasm", fdj: "Ragefire Chasm" },
  "wailing-caverns": { fc: "wailing-caverns", art: "wailingcaverns", fdj: "Wailing Caverns" },
  "deadmines": { fc: "the-deadmines", art: "deadmines", fdj: "The Deadmines" },
  "shadowfang-keep": { fc: "shadowfang-keep", art: "shadowfangkeep", fdj: "Shadowfang Keep" },
  "blackfathom-deeps": { fc: "blackfathom-deeps", art: "blackfathomdeeps", fdj: "Blackfathom Deeps" },
  "the-stockade": { fc: "the-stockade", art: "stockade", fdj: "The Stockade" },
  "razorfen-kraul": { fc: "razorfen-kraul", art: "razorfenkraul", fdj: "Razorfen Kraul" },
  "gnomeregan": { fc: "gnomeregan", art: "gnomeregan", fdj: "Gnomeregan" },
  "sm-graveyard": { fc: "scarlet-monastery-graveyard", art: "scarletmonastery", fdj: "Scarlet Monastery: Graveyard" },
  "sm-library": { fc: "scarlet-monastery-library", art: "scarlethalls", fdj: "Scarlet Monastery: Library" },
  "sm-armory": { fc: "scarlet-monastery-armory", art: "scarlethalls", fdj: "Scarlet Monastery: Armory" },
  "sm-cathedral": { fc: "scarlet-monastery-cathedral", art: "scarletmonastery", fdj: "Scarlet Monastery: Cathedral" },
  "razorfen-downs": { fc: "razorfen-downs", art: "razorfendowns", fdj: "Razorfen Downs" },
  "uldaman": { fc: "uldaman", art: "uldaman", fdj: "Uldaman" },
  "zulfarrak": { fc: "zulfarrak", art: "zulfarrak", fdj: "Zul'Farrak" },
  "maraudon": { fc: "maraudon", art: "maraudon", fdj: "Maraudon" },
  "sunken-temple": { fc: "sunken-temple", art: "sunkentemple", fdj: "Sunken Temple" },
  "blackrock-depths": { fc: "blackrock-depths", art: "blackrockdepths", fdj: "Blackrock Depths" },
  "dire-maul-east": { fc: "dire-maul-east", art: "diremaul", fdj: "Dire Maul: East" },
  "dire-maul-west": { fc: "dire-maul-west", art: "diremaul", fdj: "Dire Maul: West" },
  "dire-maul-north": { fc: "dire-maul-north", art: "diremaul", fdj: "Dire Maul: North" },
  "lbrs": { fc: "lower-blackrock-spire", art: "blackrockspire", fdj: "Lower Blackrock Spire" },
  "ubrs": { fc: "upper-blackrock-spire", art: "blackrockspire", fdj: "Upper Blackrock Spire" },
  "scholomance": { fc: "scholomance", art: "scholomance", fdj: "Scholomance" },
  // Confirmed by boss roster, not name similarity: stratholme-main-gate's
  // bosses (Hearthsinger Forresten, Timmy the Cruel, Cannon Master Willey,
  // Archivist Galford, Balnazzar) are the Live/Crusade side; stratholme-
  // service-gate's (Baroness Anastari, Nerub'enkan, Maleki the Pallid,
  // Ramstein the Gorger, Baron Rivendare) are the Undead side.
  "stratholme-live": { fc: "stratholme-main-gate", art: "stratholme", fdj: "Stratholme: Living" },
  "stratholme-undead": { fc: "stratholme-service-gate", art: "stratholme", fdj: "Stratholme: Undead" },
};
