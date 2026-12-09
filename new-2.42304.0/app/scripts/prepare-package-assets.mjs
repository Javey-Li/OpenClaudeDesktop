// Prepare the assets a packaged build needs without running the full UI
// verification suite. The 2.x Claude snapshots live in the local version
// archive; the tracked public files stay untouched.
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const workspace = path.dirname(root);
const reference = path.join(workspace, "reference");
const versions = process.env.CLAUDE_VERSIONS_DIR || path.join(os.homedir(), "Projects/Eunoia/.local/versions");
const exists = (file) => { try { return fs.existsSync(file); } catch { return false; } };
const read = (file) => fs.readFileSync(file, "utf8");
const write = (file, text) => { fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, text); };
const sha = async (file) => (await import("node:crypto")).createHash("sha256").update(await fsp.readFile(file)).digest("hex");

function ensureLink(link, target) {
  if (exists(link)) return;
  if (!exists(target)) throw new Error(`Missing ${target}; set CLAUDE_VERSIONS_DIR to the Claude version archive.`);
  fs.mkdirSync(path.dirname(link), {recursive: true});
  fs.symlinkSync(target, link, "dir");
}

function copyIfMissing(target, source) {
  if (exists(target)) return;
  if (!exists(source)) return false;
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.copyFileSync(source, target);
  return true;
}

fs.mkdirSync(reference, {recursive: true});
ensureLink(path.join(reference, "current-2.2553.1"), path.join(versions, "claude-2.2553.1"));
ensureLink(path.join(reference, "current-2.31226.0"), path.join(versions, "claude-2.31226.0"));
ensureLink(path.join(reference, "installed-2.37337.1-20261015"), path.join(versions, "claude-2.37337.1"));
ensureLink(path.join(reference, "installed-2.42304.0-20261017"), path.join(versions, "claude-2.42304.0"));
ensureLink(path.join(reference, "ion-dist"), path.join(versions, "claude-2.2553.1/ion-dist"));

// The Cowork disk is not in the extracted version archives; keep the one from
// the installed app (or a previous build) under the snapshot name the script expects.
const coworkSnapshot = path.join(reference, "installed-2.31226.0-20261012");
const coworkImage = path.join(coworkSnapshot, "runtime-resources/smol-bin.arm64.img");
if (!exists(path.join(coworkSnapshot, "ion-dist"))) {
  fs.mkdirSync(coworkSnapshot, {recursive: true});
  ensureLink(path.join(coworkSnapshot, "ion-dist"), path.join(versions, "claude-2.31226.0/ion-dist"));
  ensureLink(path.join(coworkSnapshot, "asar"), path.join(versions, "claude-2.31226.0/asar"));
}
copyIfMissing(path.join(root, "build/cowork/smol-bin.arm64.img"), "/Applications/OpenClaude Desktop.app/Contents/Resources/smol-bin.arm64.img");
copyIfMissing(coworkImage, path.join(root, "build/cowork/smol-bin.arm64.img"));
if (!exists(path.join(coworkSnapshot, "manifest.json")) && exists(coworkImage))
  write(path.join(coworkSnapshot, "manifest.json"), `${JSON.stringify({runtimeResources: [{path: "runtime-resources/smol-bin.arm64.img", sha256: await sha(coworkImage)}]})}\n`);

// Fonts, images and styles referenced by index.html/CSS. A symlink is enough:
// Vite copies the public tree into dist.
const v1 = path.join(root, "public/assets/v1");
if (!exists(v1)) ensureLink(v1, path.join(reference, "installed-2.42304.0-20261017/ion-dist/assets/v1"));
// The 2.x archive carries the spark module, not its wrapped SVG. The source
// build extracts the same path into public/assets/v1; do that here so the
// packaged persona icon is not a broken image.
const spark = path.join(v1, "claude-spark.svg");
if (!exists(spark)) {
  if (fs.lstatSync(v1).isSymbolicLink()) {
    const real = fs.realpathSync(v1);
    const temp = `${v1}.package-copy`;
    if (exists(temp)) fs.rmSync(temp, {recursive: true, force: true});
    fs.cpSync(real, temp, {recursive: true, dereference: true});
    fs.unlinkSync(v1);
    fs.renameSync(temp, v1);
  }
  const logo = read(path.join(reference, "current-2.2553.1/ion-dist/assets/v1/shared-7-DsClUbcz.js"));
  const pathMatch = logo.match(/\bmf="([^"]+)"/);
  if (!pathMatch) throw new Error("Could not extract the Claude spark path.");
  write(spark, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#d97757" d="${pathMatch[1]}"/></svg>`);
}

if (!exists(path.join(root, "public/assets/current-chat/layout.css")))
  execFileSync(process.execPath, [path.join(root, "scripts/prepare-current-chat-ui.mjs")], {cwd: root, stdio: "inherit"});
if (!exists(path.join(root, "public/assets/legacy-utilities.css"))) {
  const manifest = path.join(root, "public/style-compatibility.json");
  const before = exists(manifest) ? read(manifest) : null;
  execFileSync(process.execPath, [path.join(root, "scripts/prepare-legacy-utilities.mjs")], {cwd: root, stdio: "inherit"});
  if (before !== null && read(manifest) !== before) write(manifest, before);
}

// source-pet imports these two public files directly; prepare-ui used to copy
// them out of the 2.2553.1 snapshot.
copyIfMissing(path.join(root, "public/reference/lottie-player.js"),
  path.join(reference, "current-2.2553.1/ion-dist/assets/v1/cf27cae7f-IGfSpeOJ.js"));
copyIfMissing(path.join(root, "public/reference/clawd-laptop.json"),
  path.join(reference, "current-2.2553.1/ion-dist/assets/v1/c838f53ee-DqwARLA7.json"));

copyIfMissing(path.join(root, "build/icon.icns"), "/Applications/OpenClaude Desktop.app/Contents/Resources/electron.icns");

// Packager otherwise downloads Electron over the network. A local zip from the
// installed electron package keeps `npm run package` offline and reproducible.
const electronPkg = JSON.parse(read(path.join(root, "node_modules/electron/package.json")));
const zipDir = path.join(root, "build/electron-zip");
const zipFile = path.join(zipDir, `electron-v${electronPkg.version}-darwin-arm64.zip`);
if (!exists(zipFile)) {
  fs.mkdirSync(zipDir, {recursive: true});
  execFileSync("zip", ["-qry", zipFile, "."], {cwd: path.join(root, "node_modules/electron/dist"), stdio: "inherit"});
}
console.log("Prepared package references, board assets and Electron zip.");
