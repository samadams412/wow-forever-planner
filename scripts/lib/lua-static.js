// Reads Lua source as data, never executing it: parses with luaparse and turns
// literal table constructors into plain JS values. Anything that isn't a
// literal (a variable, a function call) comes back as { $expr: "<source>" } so
// a caller can resolve it or ignore it. Used for WoW addon data files
// (scripts/extract-forever-dungeon-journal.js).
const luaparse = require("luaparse");

function parseLua(src) {
  // encodingMode "none": string .value stays null and we decode .raw ourselves,
  // which keeps UTF-8 text (bullets, accents) intact.
  return luaparse.parse(src, { ranges: true, luaVersion: "5.1", comments: false, encodingMode: "none" });
}

function unescapeLuaString(raw) {
  if (raw.startsWith("[")) return raw.replace(/^\[=*\[\n?/, "").replace(/\]=*\]$/, "");
  return raw.slice(1, -1).replace(/\\(n|t|\\|"|'|\d{1,3})/g, (_, c) =>
    c === "n" ? "\n" : c === "t" ? "\t" : /\d/.test(c) ? String.fromCharCode(Number(c)) : c,
  );
}

// `consts` resolves bare identifiers (file-level string constants such as
// `local BFD = "Blackfathom Deeps"`).
function toValue(node, src, consts = {}) {
  const expr = () => ({ $expr: src.slice(node.range[0], Math.min(node.range[1], node.range[0] + 160)) });
  switch (node.type) {
    case "StringLiteral":
      return node.value != null ? node.value : unescapeLuaString(node.raw);
    case "NumericLiteral":
    case "BooleanLiteral":
      return node.value;
    case "NilLiteral":
      return null;
    case "Identifier":
      return Object.prototype.hasOwnProperty.call(consts, node.name) ? consts[node.name] : expr();
    case "UnaryExpression": {
      const v = toValue(node.argument, src, consts);
      return node.operator === "-" && typeof v === "number" ? -v : expr();
    }
    case "BinaryExpression": {
      const a = toValue(node.left, src, consts);
      const b = toValue(node.right, src, consts);
      if (typeof a !== "number" || typeof b !== "number") return expr();
      return { "+": a + b, "-": a - b, "*": a * b, "/": a / b }[node.operator] ?? expr();
    }
    case "TableConstructorExpression": {
      if (node.fields.every((f) => f.type === "TableValue")) return node.fields.map((f) => toValue(f.value, src, consts));
      const out = {};
      let i = 1;
      for (const f of node.fields) {
        if (f.type === "TableKeyString") out[f.key.name] = toValue(f.value, src, consts);
        else if (f.type === "TableKey") out[String(toValue(f.key, src, consts))] = toValue(f.value, src, consts);
        else out[String(i++)] = toValue(f.value, src, consts);
      }
      return out;
    }
    default:
      return expr();
  }
}

function targetPath(node, src, consts) {
  if (node.type === "Identifier") return node.name;
  if (node.type === "MemberExpression") return `${targetPath(node.base, src, consts)}.${node.identifier.name}`;
  if (node.type === "IndexExpression") return `${targetPath(node.base, src, consts)}[${JSON.stringify(toValue(node.index, src, consts))}]`;
  return `<${node.type}>`;
}

// Every assignment / local declaration in the file, at any block depth
// (do/if/for bodies included, function bodies excluded), in source order.
function collectAssignments(src, consts = {}) {
  const out = [];
  const walk = (body, depth) => {
    for (const s of body) {
      if (s.type === "AssignmentStatement" || s.type === "LocalStatement") {
        s.variables.forEach((v, i) => {
          const init = s.init[i];
          if (!init || init.type === "FunctionDeclaration" || init.type === "VarargLiteral") return;
          out.push({ target: targetPath(v, src, consts), depth, value: toValue(init, src, consts) });
        });
      }
      if (s.type === "IfStatement") s.clauses.forEach((c) => walk(c.body, depth + 1));
      else if (s.type !== "FunctionDeclaration" && Array.isArray(s.body)) walk(s.body, depth + 1);
    }
  };
  walk(parseLua(src).body, 0);
  return out;
}

module.exports = { parseLua, toValue, collectAssignments };
