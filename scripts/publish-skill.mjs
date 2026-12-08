#!/usr/bin/env node
/**
 * Publish one skill to ClawHub, and treat an already-published version as a skip.
 *
 * Published versions are immutable. Publishing one twice is rejected with
 * "HTTP 400: Version 1.0.0 already exists. Increment the version number and try again."
 * A manual dispatch publishes every skill, and re-running any workflow retries skills that
 * did not change, so this rejection is a normal no-op: the registry already carries that
 * release and nothing is uploaded. Failing the job for it marks a green build red and
 * trains everyone to ignore red.
 *
 * Only that response is skipped. An auth error, a rejected upload or a network error still
 * fails, and a message about a different version is not treated as a duplicate.
 *
 * The version comes from SKILL.md — the file the validator checked — so the workflow never
 * has to pass a flag through `npm run`, which swallows --version as npm's own option.
 *
 * Usage: node scripts/publish-skill.mjs <skill-dir>
 */
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseSkillMetadata, getSkillVersion } from "./skill-metadata.mjs";

// The registry names the version it refused: "HTTP 400: Version 1.0.0 already exists."
// Read it back out, so a refusal about some other version — or a "skill already exists"
// clash over the slug — is not mistaken for this one.
const duplicateVersion = (output) =>
  /(?:^|[^0-9A-Za-z.])v?([0-9][0-9A-Za-z.+-]*)\s+already exists/i
    .exec(output.replace(/\u001b\[[0-9;]*m/g, ""))?.[1] ?? "";

export const classify = (code, output, version) =>
  code === 0 ? "published" : Boolean(version) && duplicateVersion(output) === version ? "skipped" : "failed";

// The version the validator signed off on, read from the same frontmatter.
export function readVersion(directory) {
  const version = getSkillVersion(parseSkillMetadata(readFileSync(path.join(directory, "SKILL.md"), "utf8")));
  if (!version) throw new Error(`${directory}/SKILL.md declares no version`);
  return version;
}

// Run the installed CLI with this Node: no .bin shim, no shell quoting, and the job keeps
// using exactly the publisher the workflow installed.
export const clawhubEntry = () =>
  path.join(path.dirname(createRequire(import.meta.url).resolve("clawhub/package.json")), "bin", "clawdhub.js");

export function runClawhubPublish(directory, version, { cwd = process.cwd() } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [clawhubEntry(), "publish", directory, "--version", version], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    for (const [stream, sink] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      stream.on("data", (chunk) => {
        output += chunk;
        sink.write(chunk);
      });
    }
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

export function parseArgs(argv) {
  const positional = argv.filter((arg) => !arg.startsWith("-"));
  const options = argv.filter((arg) => arg.startsWith("-"));
  if (options.length) throw new Error(`unknown option ${options[0]}; the version comes from SKILL.md`);
  if (positional.length !== 1) throw new Error("usage: publish-skill.mjs <skill-dir>");
  return { directory: positional[0] };
}

export async function publishSkill({ directory, version, run = runClawhubPublish, log = console.log }) {
  const { code, output } = await run(directory, version);
  const outcome = classify(code, output, version);
  if (outcome === "skipped")
    log(`::notice title=Already published::${directory} ${version} is already on ClawHub; skipping the upload.`);
  return { outcome, code };
}

// import.meta.main is authoritative where Node provides it; the path comparison is the
// fallback, and a mismatch would turn a publish into a silent no-op, so never run at import.
const isEntry = () => import.meta.main ?? (Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url));

if (isEntry()) {
  try {
    const { directory } = parseArgs(process.argv.slice(2));
    const version = readVersion(directory);
    console.log(`Publishing ${directory} ${version}`);
    const { outcome, code } = await publishSkill({ directory, version });
    process.exit(outcome === "failed" ? code : 0);
  } catch (error) {
    console.error(`publish-skill: ${error.message}`);
    process.exit(2);
  }
}
