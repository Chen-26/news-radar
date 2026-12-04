import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import worker from "./worker.mjs";

const output = "dist/pages";
await mkdir(output + "/news", { recursive: true });

const html = await readFile("web/index.html", "utf8");
const pagesHtml = html
  .replace("<head>", '<head>\n<meta name="news-snapshot-base" content="./news/">')
  .replaceAll('href="/', 'href="./')
  .replaceAll('src="/', 'src="./');
await Promise.all([
  writeFile(output + "/index.html", pagesHtml),
  copyFile("web/styles.css", output + "/styles.css"),
  copyFile("web/app.js", output + "/app.js"),
]);

async function previousSnapshot(region) {
  const base = process.env.PAGES_BASE_URL;
  if (!base) return null;
  try {
    const url = new URL("news/" + region + ".json", base.replace(/\/?$/, "/"));
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const data = await response.json();
    return Array.isArray(data.items) && data.items.length ? data : null;
  } catch {
    return null;
  }
}

await Promise.all(["domestic", "global"].map(async region => {
  const request = new Request("https://news-radar.invalid/api/news?region=" + region);
  const response = await worker.fetch(request, {}, {});
  const fresh = await response.json();
  let snapshot = fresh;
  if (!response.ok) {
    const previous = await previousSnapshot(region);
    if (previous) snapshot = { ...fresh, items: previous.items, checkedAt: previous.checkedAt, stale: true };
  }
  console.log(region + ": " + snapshot.items.length + " headlines" + (snapshot.stale ? " (last available snapshot)" : ""));
  await writeFile(output + "/news/" + region + ".json", JSON.stringify(snapshot));
}));
