// This hub's rules: hub.json and the schemas. Every rule has a file that is accepted and one that is refused.
//
// The scripts and the test helpers are the shared ones of SkyrimNet-Plugins. VALIDATOR_DIR names a checkout of that repo
// with the packages of its .github/scripts installed. How to run this is in README.md, "The scripts".
// The files in here were written for the tests.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const HUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
assert.ok(process.env.VALIDATOR_DIR, "set VALIDATOR_DIR to a checkout of SkyrimNet-Plugins (README.md, 'The scripts')");
const VALIDATOR = path.resolve(process.env.VALIDATOR_DIR);

const shared = (...parts) => import(pathToFileURL(path.join(VALIDATOR, ...parts)).href);
const { DASHBOARD_MARKER, errorMessages, goodManifest, GOOD_FILES, makeBaseDir, makeTempDir, rmDir, runValidate, writePlugin } =
  await shared("tests", "helpers", "harness.mjs");
const { CODES, checkContentPath, isReservedAuthorSegment } = await shared(".github", "scripts", "lib", "content-rules.mjs");
const { loadHubRules } = await shared(".github", "scripts", "lib", "hub-settings.mjs");

const packages = createRequire(path.join(VALIDATOR, ".github", "scripts", "package.json"));
const Ajv = packages("ajv/dist/2020.js").default;
const addFormats = packages("ajv-formats").default;

const RULES = loadHubRules(HUB);
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(HUB, ...rel.split("/")), "utf8"));

/** A schema of this hub, compiled with the validator's options: a document in, its error messages out. */
function compile(name) {
  const ajv = new Ajv({ allErrors: true, strict: false, allowUnionTypes: true });
  addFormats(ajv);
  const validate = ajv.compile(readJson(`schemas/${name}.schema.json`));
  return (doc) => (validate(doc) ? [] : validate.errors.map((e) => `${e.instancePath || "/"} ${e.message}`));
}

/** Runs a table of [what, document] through a schema: `good` must pass, `bad` must not. */
async function check(t, schema, { good, bad }) {
  const errors = compile(schema);
  for (const [what, doc] of good) await t.test(`accepts ${what}`, () => assert.deepEqual(errors(doc), []));
  for (const [what, doc] of bad) await t.test(`refuses ${what}`, () => assert.notEqual(errors(doc).length, 0));
}

/** A copy of `doc` after `change` worked on it. */
function changed(doc, change) {
  const copy = structuredClone(doc);
  change(copy);
  return copy;
}

// ----- A good plugin -------------------------------------------------------

const MANIFEST = {
  id: "bob.radio-talk",
  type: "bundle",
  title: "Radio Talk",
  tagline: "People talk about the song on the radio.",
  description: "A plugin for the tests.",
  author: "bob",
  tags: ["radio"],
  nsfw: false,
  icon: "radio",
  mods: [{ name: "Radio Talk", file: "r6/scripts/RadioTalk/RadioTalk.reds", required: true }],
  version: "1.0.0",
  min_host_version: "0.2.0",
};

const TRIGGER = {
  name: "radio_talk_song",
  description: "When a song starts on a radio near them.",
  enabled: true,
  eventCriteria: {
    eventType: "radio_talk.song",
    logicalOperator: "AND",
    schemaConditions: [{ fieldPath: "volume", operator: "greater_than", value: 3 }],
  },
  audience: "nearby_npcs",
  cooldownSeconds: 300,
  priority: 5,
  probability: 0.5,
  interrupt: false,
  response: { type: "direct_narration", content: "(A new song has started: {{ event_json.song }}.)" },
  nightcitynet: { who: ["party"], to: { listener: "player" }, window_s: 0, holdInFight: true, beats: 2, stale_s: 10 },
};

const ENTRY = {
  key: "pirate_station",
  content: "The pirate station plays only at night.",
  display_name: "Pirate station",
  tags: ["radio"],
  importance: 0.6,
  condition_expr: "",
  nightcitynet: {
    who: { npcs: ["mara"], factions: ["dockers"] },
    when: { all: [{ fact: "station_found" }, { any: [{ fact: "quest:q_station", value: 0 }, { fact: "nights", op: "gte", value: 3 }] }] },
  },
};
const pack = (...entries) => ({ skyrimnet_knowledge_pack: { format_version: 3, name: "Radio facts", entries } });

const ACTIVITY = { action: "listen_radio", where: ["home", "out"], weight: 2, min_s: 60, max_s: 180, cooldown_s: 300 };
const idle = (...activities) => ({ activities });

const FILES = {
  "prompts/submodules/situation/0500_radio_talk.prompt": "{% if existsIn(ctx, \"radio\") %}The radio is on.{% endif %}\n",
  // JSON is YAML too.
  "triggers/radio_talk_song.yaml": JSON.stringify(TRIGGER),
  "knowledge/radio_talk.sknpack": JSON.stringify(pack(ENTRY)),
  "idle/activities.json": JSON.stringify(idle(ACTIVITY, { action: "smoke", weight: 0 })),
};

/** Submits one plugin to this hub, the way the review does. */
function submit({ manifest = MANIFEST, files = FILES } = {}) {
  const baseDir = makeBaseDir({ hubDir: HUB });
  const prDir = makeTempDir("ncnhub-pr-");
  try {
    const paths = writePlugin(prDir, `plugins/${manifest.id.replace(".", "/")}`, { manifest, files });
    return runValidate({ baseDir, prDir, changed: paths, prBody: DASHBOARD_MARKER });
  } finally {
    rmDir(baseDir);
    rmDir(prDir);
  }
}

test("a plugin with a file in every folder passes and goes to the review", () => {
  const { status, result, stderr } = submit();
  assert.equal(errorMessages(result), "", stderr);
  assert.equal(status, 0);
  assert.deepEqual(result.labels, ["ready-for-agent-review"]);
});

test("each kind of file is checked with its schema", () => {
  const messages = errorMessages(
    submit({
      files: {
        "triggers/radio_talk_song.yaml": JSON.stringify({ ...TRIGGER, response: { type: "dialogue", content: "x" } }),
        "knowledge/radio_talk.sknpack": JSON.stringify(pack({ key: "a" })),
        "idle/activities.json": JSON.stringify(idle({ action: "listen_radio" })),
      },
    }).result,
  );
  assert.match(messages, /\/response\/type/);
  assert.match(messages, /'content'/);
  assert.match(messages, /'where'/);
});

test("a key used twice in a pack is refused", () => {
  const { status } = submit({ files: { "knowledge/radio_talk.sknpack": JSON.stringify(pack(ENTRY, ENTRY)) } });
  assert.equal(status, 1);
});

test("a plugin made for SkyrimNet is refused", () => {
  const { status, result } = submit({ manifest: goodManifest(), files: GOOD_FILES });
  assert.equal(status, 1);
  assert.match(errorMessages(result), /manifest\.min_host_version is required/);
});

// ----- Settings and paths --------------------------------------------------

test("the hub's settings", () => {
  assert.equal(RULES.id, "nightcitynet");
  assert.equal(RULES.name, "NightCityNet");
  assert.equal(RULES.versionKey, "min_host_version");
  assert.equal(RULES.statsUrl, "https://fateless.ai/v1/hubs/nightcitynet/stats");
  assert.deepEqual(RULES.roots.map((row) => row.segment), ["prompts", "triggers", "knowledge", "idle"]);
  for (const author of ["nightcitynet", "NightCityNet", "nightcitynet-radio"]) {
    assert.equal(isReservedAuthorSegment(author, RULES), true, author);
  }
  assert.equal(isReservedAuthorSegment("skyrimnetfan", RULES), false);
});

test("where a file goes", () => {
  const code = (p) => checkContentPath(p, RULES).code;
  for (const section of ["character_bio", "johnny", "knowledge", "persona", "role", "rules", "situation"]) {
    assert.equal(code(`prompts/submodules/${section}/0500_radio_talk.prompt`), null, section);
  }
  const places = [
    ["prompts/radio_talk/ask.prompt", null],
    ["triggers/radio_talk_song.yaml", null],
    ["knowledge/radio_talk.sknpack", null],
    ["idle/activities.json", null],
    ["prompts/submodules/situation/radio_talk.prompt", CODES.BAD_LOCATION],
    ["prompts/submodules/situation/more/0500_radio_talk.prompt", CODES.BAD_LOCATION],
    ["prompts/submodules/actions/0500_radio_talk.prompt", CODES.BAD_LOCATION],
    // Upper and lower case are the same, for the rule as for the game.
    ["prompts/Submodules/actions/0500_radio_talk.prompt", CODES.BAD_LOCATION],
    ["prompts/SUBMODULES/rules/facts.prompt", CODES.BAD_LOCATION],
    ["prompts/submodules/Rules/0500_radio_talk.prompt", null],
    ["prompts/submodules/0500_radio_talk.prompt", CODES.BAD_LOCATION],
    ["prompts/characters/radio_talk.prompt", CODES.BAD_LOCATION],
    ["prompts/submodules/situation/0500_radio_talk.tpl", CODES.BAD_EXTENSION],
    ["triggers/radio/radio_talk_song.yaml", CODES.UNKNOWN_ROOT],
    ["triggers/radio_talk_song.json", CODES.BAD_EXTENSION],
    ["knowledge/radio/radio_talk.sknpack", CODES.UNKNOWN_ROOT],
    ["idle/other.json", CODES.BAD_LOCATION],
    ["idle/radio/activities.json", CODES.UNKNOWN_ROOT],
    ["actions/radio_talk.yaml", CODES.UNKNOWN_ROOT],
    ["events/types.json", CODES.UNKNOWN_ROOT],
  ];
  for (const [p, expected] of places) assert.equal(code(p), expected, p);
});

// ----- Manifest and index ----------------------------------------------------

const manifestWith = (file) => ({ ...MANIFEST, mods: [{ name: "Some mod", file, required: true }] });

const MOD_FILES = [
  "archive/pc/mod/Some Mod (v2).archive",
  "archive/pc/mod/SomeMod.archive.xl",
  "r6/scripts/SomeMod/SomeMod.reds",
  "r6/scripts/SomeMod.reds",
  "r6/scripts/SomeMod/parts/One.reds",
  "r6/tweaks/SomeMod/SomeMod.yaml",
  "r6/tweaks/SomeMod.yml",
  "r6/tweaks/SomeMod/SomeMod.tweak",
  "red4ext/plugins/SomeMod/SomeMod.dll",
  "bin/x64/plugins/cyber_engine_tweaks/mods/some_mod/init.lua",
  "mods/SomeMod/info.json",
];

const NOT_MOD_FILES = [
  "",
  "init.lua",
  "Lockpick.esp",
  "SomeMod.archive",
  "../archive/pc/mod/SomeMod.archive",
  "r6/scripts/../SomeMod.reds",
  "mods/../info.json",
  "archive/pc/mod/folder/SomeMod.archive",
  "archive\\pc\\mod\\SomeMod.archive",
  "red4ext/plugins/SomeMod.dll",
  "C:/games/archive/pc/mod/SomeMod.archive",
];

test("manifest", (t) =>
  check(t, "manifest", {
    good: [
      ["a bundle", MANIFEST],
      ["a bundle without mods", changed(MANIFEST, (m) => delete m.mods)],
      ["a changelog, languages and an image", { ...MANIFEST, changelog: "First version.", languages: ["en"], image: "cover.png" }],
      ["a listing", {
        ...changed(MANIFEST, (m) => { delete m.version; delete m.min_host_version; }),
        type: "listing",
        external_url: "https://mods.example.invalid/radio-talk",
      }],
      ...MOD_FILES.map((file) => [`the mod file '${file}'`, manifestWith(file)]),
    ],
    bad: [
      ["SkyrimNet's version key", { ...changed(MANIFEST, (m) => delete m.min_host_version), min_skyrimnet_version: "0.25.0" }],
      ["both version keys", { ...MANIFEST, min_skyrimnet_version: "0.25.0" }],
      ["a bundle without a version", changed(MANIFEST, (m) => delete m.version)],
      ["an invocation block", { ...MANIFEST, invocation: {} }],
      ["no nsfw flag", changed(MANIFEST, (m) => delete m.nsfw)],
      ["a listing without a link", { ...MANIFEST, type: "listing" }],
      ["a bundle with a link", { ...MANIFEST, external_url: "https://mods.example.invalid/radio-talk" }],
      ["a mod without a file", { ...MANIFEST, mods: [{ name: "Some mod", required: true }] }],
      ...NOT_MOD_FILES.map((file) => [`the mod file '${file}'`, manifestWith(file)]),
    ],
  }));

test("index", (t) => {
  const row = {
    id: "plugins/bob/radio-talk",
    plugin_id: "bob.radio-talk",
    type: "bundle",
    title: "Radio Talk",
    tagline: "People talk about the song on the radio.",
    author: "bob",
    version: "1.0.0",
    min_host_version: "0.2.0",
    history: [{ version: "1.0.0", commit: "a".repeat(40), date: "2027-01-01T00:00:00Z" }],
    tags: [],
    nsfw: false,
    icon: "radio",
    contents: { triggers: 1, prompts: 1, knowledge: 1, idle: 1 },
    mods: [{ name: "Radio Talk", file: "r6/scripts/radiotalk/radiotalk.reds", required: true }],
    first_published: "2027-01-01T00:00:00Z",
    last_updated: "2027-01-01T00:00:00Z",
  };
  const index = (entry) => ({ schema_version: 2, generated_at: null, stats_as_of: null, plugins: [entry] });
  return check(t, "index", {
    good: [
      ["this repo's index.json", readJson("index.json")],
      ["a row", index(row)],
      ...MOD_FILES.map((file) => [`the mod file '${file.toLowerCase()}'`, index({ ...row, mods: [{ ...row.mods[0], file: file.toLowerCase() }] })]),
    ],
    bad: [
      ["SkyrimNet's version key", index({ ...changed(row, (r) => delete r.min_host_version), min_skyrimnet_version: "0.25.0" })],
      ["a folder this hub does not have", index({ ...row, contents: { ...row.contents, actions: 0 } })],
      ["a row without idle", index({ ...row, contents: { triggers: 1, prompts: 1, knowledge: 1 } })],
    ],
  });
});

test("the index counts exactly the folders of hub.json", () => {
  const { required, properties } = readJson("schemas/index.schema.json").$defs.pluginEntry.properties.contents;
  const categories = RULES.roots.map((row) => row.category).sort();
  assert.deepEqual([...required].sort(), categories);
  assert.deepEqual(Object.keys(properties).sort(), categories);
});

test("the lists have the right shape", () => {
  for (const key of ["bans", "curated", "hidden"]) {
    const list = readJson(`${key}.json`);
    assert.equal(list.schema_version, 1);
    assert.ok(Array.isArray(list[key]), key);
  }
});

// ----- Triggers ----------------------------------------------------------------

test("triggers", (t) => {
  const trigger = (change) => changed(TRIGGER, change);
  const rule = (change) => trigger((x) => change(x.eventCriteria));
  const condition = (value) => rule((r) => { r.schemaConditions = [value]; });
  const ours = (value) => trigger((x) => { x.nightcitynet = value; });
  const withoutWho = (audience) => trigger((x) => {
    delete x.nightcitynet;
    if (audience === undefined) delete x.audience;
    else x.audience = audience;
  });
  const operators = [
    "equals", "not_equals", "contains", "not_contains", "starts_with", "ends_with", "regex", "greater_than", "greater_equal",
    "less_than", "less_equal", "length_equals", "length_greater", "length_less", "has_field", "not_has_field",
  ];
  return check(t, "trigger", {
    good: [
      ["the whole format", TRIGGER],
      ["the smallest trigger", {
        name: "a", eventCriteria: { eventType: "a.b" }, audience: "target", response: { type: "direct_narration", content: "(x)" },
      }],
      ["a list of rules", trigger((x) => { x.eventCriteria = [{ eventType: "a.b" }, { eventType: "a.c" }]; })],
      ["who without an audience", trigger((x) => delete x.audience)],
      ["any of the seven audiences beside who", trigger((x) => { x.audience = "player"; })],
      ...["originator", "target", "originator_or_target", "nearby_npcs", "everyone"].map((a) => [`the audience ${a}`, withoutWho(a)]),
      ...operators.map((operator) => [`the operator ${operator}`, condition({ fieldPath: "volume", operator, value: "1" })]),
      ["a condition without a value", condition({ fieldPath: "song", operator: "has_field" })],
    ],
    bad: [
      ...["name", "eventCriteria", "response"].map((key) => [`a trigger without ${key}`, trigger((x) => delete x[key])]),
      ["an empty list of rules", trigger((x) => { x.eventCriteria = []; })],
      ["65 rules", trigger((x) => { x.eventCriteria = Array.from({ length: 65 }, () => ({ eventType: "a.b" })); })],
      ["a rule without an event", rule((r) => delete r.eventType)],
      ["an unknown logicalOperator", rule((r) => { r.logicalOperator = "XOR"; })],
      ["65 conditions", rule((r) => { r.schemaConditions = Array.from({ length: 65 }, () => ({ fieldPath: "a", operator: "has_field" })); })],
      ["the old key conditions", rule((r) => { r.conditions = []; })],
      ["an unknown operator", condition({ fieldPath: "volume", operator: "is", value: 1 })],
      ["a condition without an operator", condition({ fieldPath: "volume", value: 1 })],
      ["conditions that name no field", condition({ fieldPath: " ", operator: "equals", value: 1 })],
      ["a list as a condition's value", condition({ fieldPath: "volume", operator: "equals", value: [1] })],
      ["caseSensitive as a text", condition({ fieldPath: "song", operator: "equals", value: "a", caseSensitive: "no" })],
      ["another response type", trigger((x) => { x.response.type = "diary_entry"; })],
      ["an empty content", trigger((x) => { x.response.content = "  "; })],
      ["an unknown targetScope", trigger((x) => { x.response.targetScope = "all"; })],
      ["an unknown audience", trigger((x) => { x.audience = "party"; })],
      ["no audience and no who", withoutWho(undefined)],
      ["the audience player without who", withoutWho("player")],
      ["the audience enabled_virtual_npcs without who", withoutWho("enabled_virtual_npcs")],
      ["an unknown key under nightcitynet", ours({ who: ["party"], cooldown: 3 })],
      ["an empty who", ours({ who: [] })],
      ["a who that is a text", ours({ who: "party" })],
      ["a to that is a text", ours({ who: ["party"], to: "player" })],
      ["a negative window_s", ours({ who: ["party"], window_s: -1 })],
      ["holdInFight as a text", ours({ who: ["party"], holdInFight: "yes" })],
      ["beats of 0", ours({ who: ["party"], beats: 0 })],
      ["beats of 101", ours({ who: ["party"], beats: 101 })],
      ["a negative quiet_after_own_action_s", ours({ who: ["party"], quiet_after_own_action_s: -1 })],
      ["newest_only as a number", ours({ who: ["party"], newest_only: 1 })],
      ["a stale_s of 0", ours({ who: ["party"], stale_s: 0 })],
      ["enabled as a text", trigger((x) => { x.enabled = "no"; })],
      ["interrupt as a text", trigger((x) => { x.interrupt = "no"; })],
      ["half a second of cooldown", trigger((x) => { x.cooldownSeconds = 0.5; })],
      ["a priority that is not whole", trigger((x) => { x.priority = 1.5; })],
      ["a probability over 1", trigger((x) => { x.probability = 50; })],
    ],
  });
});

// ----- Knowledge packs -----------------------------------------------------------

test("knowledge packs", (t) => {
  const packed = (change) => changed(pack(ENTRY), (p) => change(p.skyrimnet_knowledge_pack));
  const entry = (change) => pack(changed(ENTRY, change));
  const who = (value) => entry((e) => { e.nightcitynet = { who: value }; });
  const when = (value) => entry((e) => { e.nightcitynet = { when: value }; });
  return check(t, "knowledge-pack", {
    good: [
      ["the whole format", pack(ENTRY)],
      ["the smallest entry", pack({ key: "a", content: "A fact." })],
      ["SkyrimNet's own fields", changed(pack({
        ...ENTRY, type: "KNOWLEDGE", emotion: "", location: "", always_inject: false, knowledge_key: "",
      }), (p) => Object.assign(p.skyrimnet_knowledge_pack, {
        author: "bob", description: "Facts.", version: "1.0.0", exported_at: "2027-01-01T00:00:00Z", entry_count: 1, npc_groups: [],
      }))],
      ["only people", who({ npcs: ["mara"] })],
      ["only groups", who({ npcs: [], factions: ["dockers"] })],
      ["a finished quest", when({ fact: "quest:q_station" })],
      ["a quest that is not finished", when({ fact: "quest:q_station", op: "eq", value: 0 })],
    ],
    bad: [
      ["a pack without its wrapper", pack(ENTRY).skyrimnet_knowledge_pack],
      ...["format_version", "name", "entries"].map((key) => [`a pack without ${key}`, packed((p) => delete p[key])]),
      ["format_version 2", packed((p) => { p.format_version = 2; })],
      ["an unknown key in a pack", packed((p) => { p.title = "x"; })],
      ...["key", "content"].map((key) => [`an entry without ${key}`, entry((e) => delete e[key])]),
      ["a key with capitals", entry((e) => { e.key = "Station"; })],
      ["a key of 65 letters", entry((e) => { e.key = "a".repeat(65); })],
      ["an empty content", entry((e) => { e.content = " "; })],
      ["a content of 4001 letters", entry((e) => { e.content = "a".repeat(4001); })],
      ["an importance over 1", entry((e) => { e.importance = 2; })],
      ["tags that are a text", entry((e) => { e.tags = "radio"; })],
      ["an unknown key in an entry", entry((e) => { e.title = "x"; })],
      ["a condition_expr", entry((e) => { e.condition_expr = "is_in_faction(\"x\")"; })],
      ["an unknown key under nightcitynet", entry((e) => { e.nightcitynet = { where: "home" }; })],
      ["a who without a name", who({ npcs: [], factions: [] })],
      ["an empty who", who({})],
      ["an unknown key in who", who({ npcs: ["mara"], gangs: ["dockers"] })],
      ["an empty when", when({})],
      ["a when with a fact and a list", when({ fact: "a", all: [{ fact: "b" }] })],
      ["an empty list in when", when({ any: [] })],
      ["an unknown op", when({ fact: "a", op: "gt", value: 1 })],
      ["a value that is a text", when({ fact: "a", value: "1" })],
      ["a wrong condition inside a list", when({ all: [{ any: [{ op: "eq" }] }] })],
      ["a quest compared with gte", when({ fact: "quest:q_station", op: "gte", value: 1 })],
      ["a quest with the value 2", when({ fact: "quest:q_station", value: 2 })],
    ],
  });
});

// ----- Idle activities ------------------------------------------------------------

test("idle activities", (t) => {
  const row = (change) => idle(changed(ACTIVITY, change));
  return check(t, "idle-activities", {
    good: [
      ["a row", idle(ACTIVITY)],
      ["every field", idle({ ...ACTIVITY, announce: 0.5, posture: "seat", rigs: ["woman_base"], when: { place: "bar" } })],
      ["a row that takes an activity out", idle({ action: "smoke", weight: 0 })],
      ["a row without a weight", row((a) => delete a.weight)],
    ],
    bad: [
      ["a file without activities", {}],
      ["another key beside activities", { ...idle(ACTIVITY), announce: 0.4 }],
      ["a row without an action", row((a) => delete a.action)],
      ["an unknown key in a row", row((a) => { a.min = 3; })],
      ["sitting in a car", row((a) => { a.action = "sit_in_car"; })],
      ["sitting on a bike", row((a) => { a.action = "sit_bike_big"; })],
      ["a negative weight", row((a) => { a.weight = -1; })],
      ["a row without where", row((a) => delete a.where)],
      ["an empty where", row((a) => { a.where = []; })],
      ["an unknown where", row((a) => { a.where = ["work"]; })],
      ["a min_s of 0", row((a) => { a.min_s = 0; })],
      ["an announce over 1", row((a) => { a.announce = 2; })],
      ["rigs that are a text", row((a) => { a.rigs = "woman_base"; })],
      ["a when that is a text", row((a) => { a.when = "bar"; })],
    ],
  });
});

// ----- Reference files --------------------------------------------------------------

const REFERENCE = path.join(HUB, "reference");

test("the reference files pass as one plugin", { skip: !fs.existsSync(REFERENCE) && "there is no reference/ yet" }, () => {
  const files = {};
  for (const entry of fs.readdirSync(REFERENCE, { recursive: true, withFileTypes: true })) {
    const abs = path.join(entry.parentPath ?? entry.path, entry.name);
    const rel = path.relative(REFERENCE, abs).split(path.sep).join("/");
    if (entry.isFile() && rel !== "README.md") files[rel] = fs.readFileSync(abs, "utf8");
  }
  assert.notEqual(Object.keys(files).length, 0);
  assert.equal(errorMessages(submit({ files }).result), "");
});
