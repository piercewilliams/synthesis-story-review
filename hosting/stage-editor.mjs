// Populate the Docker build stage from the same allowlist that handles HTTP.
// A missing or excluded file must stop the build before an image is published.
import {copyFile, mkdir} from "node:fs/promises";
import {dirname, join} from "node:path";
import {publicEditorAssets} from "./public-editor-assets.mjs";

const output = process.argv[2];
await mkdir(output);
for (const file of publicEditorAssets) {
  const destination = join(output, file);
  await mkdir(dirname(destination), {recursive:true});
  await copyFile(new URL("../" + file, import.meta.url), destination);
}
