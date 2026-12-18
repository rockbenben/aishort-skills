#!/usr/bin/env node
/**
 * Validate every skill under skills/ against what ClawHub and OpenClaw actually enforce,
 * before the publish workflow uploads anything.
 *
 * Rules come from the ClawHub skill-format docs and from the clawhub CLI's own source
 * ("SKILL.md required", semver on --version), plus the server-side publish caps
 * (MAX_PUBLISH_FILE_BYTES, MAX_PUBLISH_TOTAL_BYTES) and OpenClaw's runtime gating, which
 * compares metadata.openclaw.os against process.platform. The CLI's marker check accepts
 * skill.md and skills.md as well as SKILL.md; this repo ships SKILL.md, and the validator is
 * the stricter of the two on purpose.
 *
 * Uses the installed ClawHub CLI's listSkillFiles() so ignore files, supported files,
 * and installed resources match the publisher. Root tooling is installed with npm ci.
 * metadata.openclaw.files is checked as a resource declaration, not an upload filter.
 *
 * Usage:
 *   node scripts/validate-skills.mjs
 *   node scripts/validate-skills.mjs --changed-since <git-ref>   # also require a version bump
 *
 * Needs the root development dependencies (npm ci). Parsing with a real YAML parser is the
 * point of the strictest check here: OpenClaw parses frontmatter as YAML and silently falls
 * back to a single-line parser when that fails, which drops the whole nested
 * metadata.openclaw block. A plain scalar holding ": " is enough to trigger it.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { join, matchesGlob, relative } from "node:path";
import { checkRepository, checkLinks } from "./check-docs.mjs";
import { checkDeliverables } from "./check-deliverables.mjs";
import semver from "semver";
import { listSkillFiles } from "clawhub/dist/skills.js";

const { parseSkillMetadata, getSkillVersion } = await import("./skill-metadata.mjs").catch((error) => {
  if (error.code !== "ERR_MODULE_NOT_FOUND" || !error.message.includes("'js-yaml'")) throw error;
  console.error("validate-skills: js-yaml is not installed.\n  npm ci");
  process.exit(2);
});

const ROOT = process.cwd();
const SKILLS = join(ROOT, "skills");
const usage = "node scripts/validate-skills.mjs [--changed-since ref] [--require cards,contrast,controls,release-notes,ship-check,md-web]";
let options;
try {
  options = parseArgs({options: {
    "changed-since": {type: "string"},
    require: {type: "string", multiple: true, default: []},
    help: {type: "boolean", short: "h"},
  }}).values;
} catch (error) {
  console.error(error.message, usage);
  process.exit(2);
}
if (options.help) {
  console.log(usage);
  process.exit(0);
}
const since = options["changed-since"];
const required = new Set(options.require.flatMap(value => value.split(",").map(key => key.trim())));

// From the clawhub CLI: per-file and per-bundle publish caps, and the file-count ceiling.
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
const MAX_FILE_COUNT = 10_000;
// The description is the skill's trigger contract, so it is allowed to be wordy: it
// carries the trigger phrases the agent matches on. OpenClaw's authoring guide aims for
// "one line, under 160 characters", but the workshop linter treats over-160 as advisory,
// not blocking. The two numbers that actually bite:
//   - the field accepts 1-1024 bytes;
//   - list and search results cap it at 512 UTF-16 code units, past which it is truncated.
// So the warning starts where the text really starts losing something.
const DESC_LIMIT = 512;
const DESC_BYTES_LIMIT = 1024;
const DESC_SOFT_LIMIT = 160;
// evaluateRuntimeEligibility() compares this list against resolveRuntimePlatform(), which
// returns process.platform. "macos" (the value the format reference's example uses) never matches.
const OS_VALUES = ["darwin", "linux", "win32"];
const INSTALL_KINDS = ["brew", "node", "go", "uv"];
const validVersion = value => typeof value === "string" && /^\d/.test(value) && value.trim() === value && semver.valid(value);
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

let failures = 0;
let warnings = 0;
const fail = (skill, msg) => { console.error(`  FAIL  ${skill}: ${msg}`); failures++; };
const warn = (skill, msg) => { console.error(`  warn  ${skill}: ${msg}`); warnings++; };

// A files: entry may be a literal path or a "dir/**" prefix, which is how md-web ships its server.
const declaredFileExists = (dir, pattern) =>
  pattern.endsWith("/**")
    ? existsSync(join(dir, pattern.slice(0, -3)))
    : existsSync(join(dir, pattern));

const versionAt = (ref, relPath) => {
  try {
    const src = execFileSync("git", ["show", `${ref}:${relPath}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return getSkillVersion(parseSkillMetadata(src)) ?? null;
  } catch { return null; } // absent at that ref = a new skill, nothing to compare
};

for (const issue of checkRepository(ROOT)) fail("docs", issue);
const inputBase = since || process.env.DELIVERABLE_BASE;
let changedInputs;
if (inputBase) {
  const names = args => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024}).split('\0');
  changedInputs = new Set([
    ...names(['diff', '--name-only', '-z', '--end-of-options', inputBase, '--']),
    ...names(['ls-files', '-z', '--others', '--exclude-standard']),
  ]);
}
const deliveries = await checkDeliverables(ROOT, changedInputs);
for (const issue of deliveries.issues) fail("deliverables", issue);
console.log("  deliverables", deliveries.counts);
if (inputBase) console.log("  changed inputs", deliveries.current);
for (const kind of required)
  if (!Object.hasOwn(deliveries.current, kind)) fail("deliverables", "unknown required input " + JSON.stringify(kind));
for (const [kind, count] of Object.entries(deliveries.current)) {
  if (count) continue;
  const scope = inputBase ? ' in this change' : '';
  if (required.has(kind)) fail(kind, 'required input missing' + scope);
  else deliveries.notices.push('NO INPUT' + scope + ' for ' + kind + ' (file checks only)');
}
for (const message of deliveries.notices) {
  const safe = message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  console.log(process.env.GITHUB_ACTIONS ? '::notice::' + safe : '  notice  ' + message);
}

for (const dirent of readdirSync(SKILLS, { withFileTypes: true })) {
  if (!dirent.isDirectory()) continue;
  const skill = dirent.name;
  const dir = join(SKILLS, skill);
  const mdPath = join(dir, "SKILL.md");
  const failedBefore = failures;

  if (!existsSync(mdPath)) { fail(skill, "SKILL.md is required"); continue; }

  const raw = readFileSync(mdPath, "utf8").replace(/\r\n/g, "\n");
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) { fail(skill, "SKILL.md has no YAML frontmatter"); continue; }

  let meta;
  try {
    meta = parseSkillMetadata(raw);
  } catch (e) {
    // The failure this validator exists for.
    fail(skill, `frontmatter is not valid YAML (OpenClaw would drop metadata.openclaw): ${e.message.split("\n")[0]}`);
    continue;
  }
  if (!meta || typeof meta !== "object") { fail(skill, "frontmatter did not parse to a mapping"); continue; }

  if (typeof meta.name !== "string" || !meta.name) fail(skill, "name is required");
  else {
    if (!NAME.test(meta.name) || meta.name.length > 64)
      fail(skill, `name "${meta.name}" must be 1-64 lowercase letters, digits and single hyphens`);
    if (meta.name !== skill) fail(skill, `name "${meta.name}" must match the directory name`);
  }

  if (typeof meta.description !== "string" || !meta.description.trim()) fail(skill, "description is required");
  else if (Buffer.byteLength(meta.description, "utf8") > DESC_BYTES_LIMIT)
    fail(skill, `description is ${Buffer.byteLength(meta.description, "utf8")} bytes; the field accepts at most ${DESC_BYTES_LIMIT}`);
  else if (meta.description.length >= DESC_LIMIT)
    warn(skill, `description is ${meta.description.length} chars; list and search results truncate it at ${DESC_LIMIT} (the authoring guide aims for one line under ${DESC_SOFT_LIMIT}, but that is advisory)`);

  // Use the same version resolution as the publish workflow and historical comparison.
  const version = getSkillVersion(meta);
  if (!validVersion(version))
    fail(skill, `version must be valid semver, got ${JSON.stringify(version)}`);

  const bundled = (await listSkillFiles(dir)).map(file => file.relPath);
  const ships = new Set(bundled);

  const oc = meta.metadata?.openclaw;
  if (meta.metadata?.clawdbot && !oc)
    warn(skill, "metadata.clawdbot is the legacy key; OpenClaw prefers metadata.openclaw");
  if (oc != null && (typeof oc !== "object" || Array.isArray(oc))) {
    fail(skill, "metadata.openclaw must be a mapping");
    continue;
  }
  if (oc) {
    if (oc.files !== undefined && (!Array.isArray(oc.files) ||
        oc.files.some(f => typeof f !== "string" || !f.trim() || f.split("/").includes("..")))) {
      fail(skill, "metadata.openclaw.files must be an array of bundle paths");
      continue;
    }
    for (const f of oc.files ?? []) {
      if (!declaredFileExists(dir, f)) { fail(skill, `metadata.openclaw.files lists "${f}", which is not on disk`); continue; }
      // On disk is not enough: a declared file the bundler drops never reaches anyone.
      if (f.endsWith("/**") && !bundled.some(file => file.startsWith(f.slice(0, -2))))
        fail(skill, `metadata.openclaw.files lists "${f}", which has no files in the publish bundle`);
      if (!f.endsWith("/**") && !ships.has(f))
        fail(skill, `metadata.openclaw.files lists "${f}", which clawhub never uploads (dot-named or off the text allowlist)`);
    }

    for (const value of oc.os ?? [])
      if (!OS_VALUES.includes(value))
        fail(skill, `metadata.openclaw.os "${value}" never matches; use one of ${OS_VALUES.join(", ")}`);

    const requiredEnv = oc.requires?.env ?? [];
    for (const entry of oc.envVars ?? []) {
      if (!entry?.name) { fail(skill, "each metadata.openclaw.envVars entry needs a name"); continue; }
      // The format reference is explicit: optional variables must stay out of requires.env,
      // or the skill is gated off for everyone who has not set an optional value.
      if (entry.required === false && requiredEnv.includes(entry.name))
        fail(skill, `${entry.name} is declared optional but also listed in requires.env`);
    }

    for (const spec of oc.install ?? [])
      if (spec?.kind && !INSTALL_KINDS.includes(spec.kind))
        fail(skill, `install kind "${spec.kind}" is not one of ${INSTALL_KINDS.join(", ")}`);
  }

  const documents = bundled.filter(f => f.endsWith(".md"));
  for (const file of documents) {
    const source = readFileSync(join(dir, file), "utf8");
    for (const [, path] of source.matchAll(/(?:\{SKILL_DIR\}|\$SKILL_DIR)\/([\w.\-/*]+)/g)) {
      const target = path.replace(/\.+$/, "");
      if (target.includes("*") && bundled.some(file => matchesGlob(file, target))) continue;
      if (!target.startsWith("node_modules/") && !ships.has(target))
        fail(skill, file + " points at " + target + " which clawhub never uploads; fix the path or include the file");
    }
  }
  for (const issue of checkLinks(dir, documents, ships)) fail(skill, issue);

  // A bump that misses package.json leaves a private package versioned differently from the
  // skill that ships it, and the lockfile has to agree with package.json or npm ci refuses.
  if (existsSync(join(dir, "package.json"))) {
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    } catch (e) {
      fail(skill, `package.json is not valid JSON: ${e.message.split("\n")[0]}`);
    }
    if (pkg) {
      if (pkg.version !== version)
        fail(skill, `package.json is ${pkg.version} while SKILL.md is ${version}; one bump has to move both`);
      const lockPath = join(dir, "package-lock.json");
      if (existsSync(lockPath)) {
        const lock = JSON.parse(readFileSync(lockPath, "utf8"));
        if (lock.version !== pkg.version || lock.packages?.[""]?.version !== pkg.version)
          fail(skill, `package-lock.json says ${lock.version}/${lock.packages?.[""]?.version} against package.json ${pkg.version}`);
      }
    }
  }

  // Same for a file named without a path. Matched against what is actually in the directory, so a
  // mention of some file in the user's own project is not a finding.
  const body = raw.slice(fm[0].length);
  if (!body.trim()) fail(skill, "SKILL.md has empty instructions");
  for (const local of readdirSync(dir)) {
    if (local === "SKILL.md" || !statSync(join(dir, local)).isFile()) continue;
    // Every regex metacharacter has to be escaped: a file named "a(b.md" used to
    // make new RegExp() throw, and a throwing validator takes the CI publish
    // gate down with it.
    const pattern = local.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!new RegExp(`(?<![-\\w.])${pattern}(?![-\\w])`).test(body)) continue;
    if (!ships.has(local)) fail(skill, `SKILL.md names ${local}, which clawhub never uploads`);
  }

  // Publish caps, measured over what actually ships.
  const files = bundled.map((rel) => join(dir, rel));
  let total = 0;
  for (const f of files) {
    const size = statSync(f).size;
    total += size;
    if (size > MAX_FILE_BYTES)
      fail(skill, `${relative(dir, f)} is ${(size / 1048576).toFixed(1)} MB; ClawHub rejects files over 10 MB`);
  }
  if (total > MAX_TOTAL_BYTES) fail(skill, `bundle is ${(total / 1048576).toFixed(1)} MB; the cap is 50 MB`);
  if (files.length > MAX_FILE_COUNT) fail(skill, `${files.length} files exceeds the ${MAX_FILE_COUNT} cap`);

  // Changed content on an unchanged version is a guaranteed rejection at publish time.
  if (since) {
    const rel = `skills/${skill}`;
    let changed = false;
    try {
      changed = execFileSync("git", ["diff", "--name-only", since, "--", rel], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().length > 0;
    } catch (e) {
      // A ref that does not exist used to disable this gate silently — and the
      // gate is the thing that stops a rejected release.
      fail(skill, `could not compare against "${since}": ${String(e.stderr || e.message || "").split("\n")[0]}`);
    }
    if (changed) {
      const before = versionAt(since, `${rel}/SKILL.md`);
      if (before && validVersion(version)) {
        if (!validVersion(before)) fail(skill, `historical version "${before}" is invalid; choose a valid comparison baseline`);
        else if (before === version)
          fail(skill, `content changed since ${since} but version is still ${version}; bump it or ClawHub refuses the release`);
        else if (!semver.gt(version, before))
          fail(skill, `version ${version} must increase from ${before}; use the maintenance branch baseline for an older release line`);
      }
    }
  }

  if (failures === failedBefore) console.log(`  ok    ${skill}  v${version}  desc ${meta.description.length}`);
}

console.error(`\n${failures} failure(s), ${warnings} warning(s)`);
process.exit(failures ? 1 : 0);
