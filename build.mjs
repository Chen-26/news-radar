import { mkdir, readFile, writeFile } from "node:fs/promises";

const worker = await readFile("worker.mjs", "utf8");
const assets = {};
for (const file of ["index.html", "styles.css", "app.js"]) {
  assets[file === "index.html" ? "/" : "/" + file] = await readFile("web/" + file, "utf8");
}
await mkdir("dist/server", { recursive: true });
await writeFile("dist/server/index.js", "const assets = " + JSON.stringify(assets) + ";\n" + worker);
