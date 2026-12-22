#!/usr/bin/env node
// Cut a signed LockIn release and publish it so installed copies auto-update.
// Usage:  node scripts/release.mjs <version> ["release notes"]
//   e.g.  node scripts/release.mjs 0.2.0 "Faster watcher, calmer overlay"
//
// Needs: the signing key at ~/.tauri/lockin.key and `gh` logged in.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "Viivek16/lockin";
const version = process.argv[2];
const notes = process.argv[3] ?? `LockIn v${version}`;
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("Usage: node scripts/release.mjs <x.y.z> [notes]");
  process.exit(1);
}

const root = fileURLToPath(new URL("..", import.meta.url));
const run = (cmd, env) =>
  execSync(cmd, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });
const sub = (file, re, val) => {
  const p = join(root, file);
  writeFileSync(p, readFileSync(p, "utf8").replace(re, val));
};

// 1. bump versions (package.json, tauri.conf.json, Cargo.toml [package])
sub("package.json", /("version":\s*")[^"]*"/, `$1${version}"`);
sub("src-tauri/tauri.conf.json", /("version":\s*")[^"]*"/, `$1${version}"`);
sub("src-tauri/Cargo.toml", /(\[package\][\s\S]*?\nversion = ")[^"]*"/, `$1${version}"`);

// 2. build signed updater artifacts
const key = join(homedir(), ".tauri", "lockin.key");
run("npm run tauri build", {
  TAURI_SIGNING_PRIVATE_KEY: key,
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "",
});

// 3. locate the NSIS installer + its signature
const nsis = join(root, "src-tauri/target/release/bundle/nsis");
// match THIS version — stale bundles from older builds linger in the dir
const setup = readdirSync(nsis).find((f) => f.includes(version) && f.endsWith("-setup.exe"));
if (!setup) throw new Error(`no ${version} -setup.exe found in ${nsis}`);
const signature = readFileSync(join(nsis, setup + ".sig"), "utf8").trim();

// 4. write the manifest the app checks on launch
const latest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    "windows-x86_64": {
      signature,
      url: `https://github.com/${REPO}/releases/download/v${version}/${setup}`,
    },
  },
};
writeFileSync(join(root, "latest.json"), JSON.stringify(latest, null, 2));

// 5. commit the bump, then publish the release (tag + artifacts)
run("git add -A");
run(`git commit -m "chore: release v${version}"`);
run("git push");
run(
  `gh release create v${version} --repo ${REPO} --title "LockIn v${version}" ` +
    `--notes ${JSON.stringify(notes)} ` +
    `"${join(nsis, setup)}" "${join(root, "latest.json")}"`,
);

console.log(`\n✓ Released v${version}. Installed copies will update on next launch.`);
