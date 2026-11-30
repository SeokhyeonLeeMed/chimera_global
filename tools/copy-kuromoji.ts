/**
 * Copies kuromoji (the Japanese morphological analyser, Apache-2.0, with the IPADIC dictionary)
 * into public/kuromoji/, where the page loads it only when Japanese text needs it (src/ui/japanese.ts).
 * The 17 MB dictionary stays out of git: this runs before `dev` and `build`.
 *
 * The browser loader is patched to read a dictionary file that is already inflated: a server that
 * sends `.gz` with Content-Encoding: gzip hands the page the inflated bytes, which kuromoji would
 * otherwise try to gunzip again.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const from = join(root, "node_modules", "kuromoji");
const to = join(root, "public", "kuromoji");
mkdirSync(join(to, "dict"), { recursive: true });

const GUNZIP = "var gz = new zlib.Zlib.Gunzip(new Uint8Array(arraybuffer));\n        var typed_array = gz.decompress();";
const EITHER =
  "var bytes = new Uint8Array(arraybuffer);\n        var typed_array = bytes[0] === 0x1f && bytes[1] === 0x8b ? new zlib.Zlib.Gunzip(bytes).decompress() : bytes;";
const js = readFileSync(join(from, "build", "kuromoji.js"), "utf8");
if (!js.includes(GUNZIP)) throw new Error("kuromoji.js: the loader to patch was not found (a new kuromoji version?)");
writeFileSync(join(to, "kuromoji.js"), js.replace(GUNZIP, EITHER));

for (const f of readdirSync(join(from, "dict"))) {
  const dst = join(to, "dict", f);
  if (!existsSync(dst)) copyFileSync(join(from, "dict", f), dst);
}
copyFileSync(join(from, "LICENSE-2.0.txt"), join(to, "LICENSE-2.0.txt"));
copyFileSync(join(from, "NOTICE.md"), join(to, "NOTICE.md"));
