import { readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { createHash } from "node:crypto";
import { publicEditorAssets } from "./public-editor-assets.mjs";

// The web editor has a calendar version independent of the CLI, plugins and scoring engine.
export const editorRelease = "2026.12.16";
let build;
async function editorBuild() {
  const hash = createHash("sha256");
  // The same public inputs exist in a source archive, a container and the Pages build.
  // Compute before applying operator branding. Do not hash operator files or secrets.
  for (const path of [...publicEditorAssets].sort()) {
    const bytes = await readFile(new URL("../" + path, import.meta.url));
    hash.update(path).update("\0").update(String(bytes.length)).update("\0").update(bytes);
  }
  return hash.digest("hex").slice(0,10);
}

export async function editorIdentity(edition, plugins = []) {
  build ??= editorBuild();
  const release = "v" + editorRelease + " · build " + await build;
  const names = plugins.map(plugin => plugin.name + " v" + plugin.version);
  const list = names.length ? "Publisher plugin" + (names.length === 1 ? "" : "s") + ": " + names.join(", ") : "No publisher plugins";
  const version = [edition, release, list].join(" · ");
  const help = names.length
    ? "These plugins can request articles from their publishers. Access depends on your account and the rights for each story."
    : "This editor can open public links. For subscriber stories, use your newsroom’s connected editor or paste text you have permission to share.";
  return {version,help};
}

function escapeText(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function label(value, field) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 80 || /[\p{Cc}\p{Cf}]/u.test(value)) {
    throw new Error("Set " + field + " to a name of 1 to 80 printable characters.");
  }
  return escapeText(value.trim());
}

const logoTypes = {
  ".png": {suffix:"png", type:"image/png", matches: data => data.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))},
  ".jpg": {suffix:"jpg", type:"image/jpeg", matches: data => data.subarray(0,3).equals(Buffer.from("ffd8ff","hex"))},
  ".webp": {suffix:"webp", type:"image/webp", matches: data => data.toString("ascii",0,4) === "RIFF" && data.toString("ascii",8,12) === "WEBP"},
};

async function readLogo(dir, name) {
  if (typeof name !== "string" || !name || name !== basename(name) || /[\\/:]/u.test(name)) throw new Error("Use a local logo filename beside the installation settings.");
  const extension = extname(name).toLowerCase();
  const format = logoTypes[extension === ".jpeg" ? ".jpg" : extension];
  if (!format) throw new Error("Use a PNG, JPEG or WebP logo.");
  const path = await realpath(join(dir, name));
  if (dirname(path) !== dir) throw new Error("Keep the logo beside the installation settings.");
  const info = await stat(path);
  if (!info.isFile() || info.size > 256 * 1024) throw new Error("Use a logo file up to 256 KiB.");
  const bytes = await readFile(path);
  if (!format.matches(bytes)) throw new Error("The logo does not match its image format.");
  return {file:"installation-logo." + format.suffix, type:format.type, bytes};
}

export async function readInstallation(filename) {
  if (!filename) return null;
  const path = await realpath(filename);
  const config = JSON.parse(await readFile(path, "utf8"));
  const fields = ["displayName", "organization", "logo"];
  if (!config || typeof config !== "object" || Array.isArray(config) || Object.keys(config).some(key => !fields.includes(key))) {
    throw new Error("Installation settings accept displayName, organization and an optional logo.");
  }
  const name = label(config.displayName, "displayName");
  const operator = label(config.organization, "organization");
  const logo = config.logo === undefined ? null : await readLogo(dirname(path), config.logo);
  return {name, operator, logo};
}

export function renderInstallation(html, installation, identity) {
  if (identity) {
    const marker = "<!-- installation-owner -->";
    if (!html.includes(marker)) throw new Error("Missing editor header.");
    const text = escapeText(identity.version);
    // Let a phone wrap between the edition, build and plugin list. The text
    // copied into a review must still identify the exact same installation.
    const stamp = text.replace(/ · (v[\d.]+ · build [a-f0-9]{10}) · /, " · <span>$1</span> · ");
    html = html.replace(marker, () => '<p class="editor-identity">' + stamp + '</p>' + marker)
      .replace("<!-- editor-details -->", () => '<section class="editor-details" aria-label="About this installation">' +
        '<h3>About this installation</h3><p>Synthesis Story Review · ' + text + '</p><p>' + identity.help + '</p></section>');
  }
  if (!installation) return html;
  const {name, operator, logo} = installation;
  const title = '<span class="installation-brand">' + (logo ? '<img src="' + logo.file + '" alt="">' : "") + name + '</span>';
  const credit = '<p class="installation-credit">Operated by ' + operator + ' · Built with open-source <a href="about.html">Synthesis Story Review</a> (<a href="LICENSE">MIT license</a>).</p>';
  const brandMarker = "<!-- installation-name -->Synthesis Story Review<!-- /installation-name -->";
  const creditMarker = "<!-- installation-owner -->";
  if (!html.includes(brandMarker) || !html.includes(creditMarker)) throw new Error("This page needs an installation name and operator credit.");
  return html.replace(brandMarker, () => title).replace(creditMarker, () => credit);
}

export function operatorFeedbackUrl(value) {
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new TypeError("Set STORY_REVIEW_FEEDBACK_URL to an HTTPS feedback page without credentials.");
  }
  return url.href;
}
