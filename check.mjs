/* ==========================================================================
   gta6-checker : la vérification planifiée de gta6.veax.tr

   GitHub Actions lance ce script toutes les 5 minutes. Il ne vérifie QUE si
   le prochain créneau est atteint : après chaque vérification, il tire au
   hasard le suivant, entre 15 et 30 minutes plus tard. Le rythme réel est
   donc irrégulier, et indépendant des visites du site.

   Ce qu'il fait : pour chaque dépôt listé dans les données publiques du site,
   demander à GitHub s'il existe encore et la date de son dernier push.
   Ce qu'il ne fait jamais : toucher aux données du site, aux stades, aux FPS
   ou aux textes. Il n'écrit qu'un fichier, status.json, sur la branche
   « status » de ce dépôt.
   ========================================================================== */
import fs from "node:fs";

const SITE = "https://gta6.veax.tr/data/gta6-pc.json";
const TRACKERS = [{ name: "GTA VI PC Race", owner: "vuyp", repo: "gta6-pc-race" }];
const MIN = 15, MAX = 30;   // minutes entre deux vérifications

const prev = (() => { try { return JSON.parse(fs.readFileSync("prev.json", "utf8")); } catch { return {}; } })();
const maintenant = Date.now();

if (!process.env.FORCE && prev.nextCheckAt && maintenant < Date.parse(prev.nextCheckAt)) {
  console.log("Pas encore : prochain créneau à", prev.nextCheckAt);
  process.exit(0);
}

const depot = (url) => {
  const m = String(url || "").match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
  return m ? { owner: m[1], name: m[2] } : null;
};

const data = await (await fetch(SITE, { cache: "no-store" })).json();
const cibles = [];
for (const p of data.projects || []) { const d = depot(p.repoUrl); if (d) cibles.push({ id: p.id, ...d }); }

const champs = [
  ...cibles.map((c, i) => `p${i}: repository(owner: ${JSON.stringify(c.owner)}, name: ${JSON.stringify(c.name)}) { pushedAt }`),
  ...TRACKERS.map((t, i) => `t${i}: repository(owner: ${JSON.stringify(t.owner)}, name: ${JSON.stringify(t.repo)}) { pushedAt }`)
];
const r = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json", "User-Agent": "gta6-checker" },
  body: JSON.stringify({ query: `query { ${champs.join("\n")} }` })
});
if (!r.ok) { console.error("GitHub", r.status, await r.text()); process.exit(1); }
const g = (await r.json()).data || {};

const repos = {};
cibles.forEach((c, i) => { const v = g["p" + i]; repos[c.id] = v ? { pushedAt: v.pushedAt } : { missing: true }; });
const trackers = TRACKERS.map((t, i) => ({ name: t.name, url: `https://github.com/${t.owner}/${t.repo}`, pushedAt: (g["t" + i] || {}).pushedAt || null }));

const attente = (MIN + Math.random() * (MAX - MIN)) * 60 * 1000;
const out = {
  checkedAt: new Date(maintenant).toISOString(),
  nextCheckAt: new Date(maintenant + attente).toISOString(),
  repos, trackers
};
fs.mkdirSync("out", { recursive: true });
fs.writeFileSync("out/status.json", JSON.stringify(out, null, 2) + "\n");
fs.appendFileSync(process.env.GITHUB_OUTPUT || "/dev/null", "due=true\n");
console.log(`Vérifié ${cibles.length} dépôts, ${Object.values(repos).filter((x) => x.missing).length} introuvable(s). Prochain : ${out.nextCheckAt}`);
