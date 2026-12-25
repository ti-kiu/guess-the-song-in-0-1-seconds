// One-off: remove the /pricing/ surface from lib/site-config.json (owner: site is
// ad-monetized, no subscription; orq_rwxo2xnvzu). Run: node scripts/remove-pricing.mjs
import { readFileSync, writeFileSync } from "node:fs";

const p = "lib/site-config.json";
const cfg = JSON.parse(readFileSync(p, "utf8"));
let removed = [];

const drop = (list, key, val) => {
  if (!Array.isArray(list)) return list;
  return list.filter((item) => {
    if (item?.[key] === val) {
      removed.push(`${key}=${val}`);
      return false;
    }
    return true;
  });
};

if (Array.isArray(cfg.routes)) cfg.routes = drop(cfg.routes, "path", "/pricing/");
if (Array.isArray(cfg.nav)) cfg.nav = drop(cfg.nav, "href", "/pricing/");
if (Array.isArray(cfg.navMore)) cfg.navMore = drop(cfg.navMore, "href", "/pricing/");
if (Array.isArray(cfg.footerGroups)) {
  for (const g of cfg.footerGroups) if (Array.isArray(g.links)) g.links = drop(g.links, "href", "/pricing/");
}
for (const key of Object.keys(cfg)) {
  if (cfg[key] && typeof cfg[key] === "object" && !Array.isArray(cfg[key]) && cfg[key]["/pricing/"]) {
    delete cfg[key]["/pricing/"];
    removed.push(`key /pricing/ in ${key}`);
  }
}

writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n");
console.log("removed:", JSON.stringify(removed));
const left = [];
for (const [i, line] of JSON.stringify(cfg, null, 2).split("\n").entries()) {
  if (/pricing/i.test(line)) left.push(`${i + 1}: ${line.trim()}`);
}
console.log(left.length ? `remaining "pricing" lines:\n${left.join("\n")}` : 'no "pricing" left in lib/site-config.json');
