import http from "node:http";
import worker from "./dist/server/index.js";

const server = http.createServer(async (incoming, outgoing) => {
  try {
    const request = new Request(new URL(incoming.url, "http://127.0.0.1"));
    const response = await worker.fetch(request, {}, { waitUntil: promise => promise.catch(() => {}) });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end("Server error");
  }
});
const port = Number(process.env.NEWS_PREVIEW_PORT || 4173);
server.listen(port, "127.0.0.1", () => console.log("Local: http://127.0.0.1:" + port));
