const fs = require("fs/promises");
const path = require("path");
const http = require("http");
const https = require("https");

const CACHE_DIR = path.join(process.cwd(), ".cache");
const CACHE_FILE = path.join(CACHE_DIR, "responses.json");

async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

async function readCacheFile() {
  try {
    const content = await fs.readFile(CACHE_FILE, "utf8");
    return JSON.parse(content);
  } catch (error) {
    if (error.code === "ENOENT") {
      return {};
    }
    throw error;
  }
}

async function writeCacheFile(cache) {
  await ensureCacheDir();
  await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2), "utf8");
}

async function clearCache() {
  try {
    await fs.unlink(CACHE_FILE);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

function serializeHeaders(headers) {
  const serialized = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "undefined") {
      continue;
    }
    serialized[key] = value;
  }
  return serialized;
}

function makeCacheKey(req, bodyBuffer) {
  const bodyHash = bodyBuffer.length ? bodyBuffer.toString("base64") : "";
  return `${req.method} ${req.url} ${bodyHash}`;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function proxyRequest({ targetUrl, method, headers, bodyBuffer }) {
  return new Promise((resolve, reject) => {
    const target = new URL(targetUrl);
    const client = target.protocol === "https:" ? https : http;

    const requestHeaders = { ...headers };
    requestHeaders.host = target.host;

    const options = {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || undefined,
      path: `${target.pathname}${target.search}`,
      method,
      headers: requestHeaders,
    };

    const outgoingReq = client.request(options, (outgoingRes) => {
      const chunks = [];

      outgoingRes.on("data", (chunk) => chunks.push(chunk));
      outgoingRes.on("end", () => {
        resolve({
          statusCode: outgoingRes.statusCode || 500,
          headers: serializeHeaders(outgoingRes.headers),
          bodyBuffer: Buffer.concat(chunks),
        });
      });
    });

    outgoingReq.on("error", reject);

    if (bodyBuffer.length) {
      outgoingReq.write(bodyBuffer);
    }

    outgoingReq.end();
  });
}

function withCacheHeader(headers, value) {
  const next = { ...headers };
  delete next["x-cache"];
  delete next["X-Cache"];
  next["X-Cache"] = value;
  return next;
}

async function startProxyServer({ port, origin }) {
  const cache = await readCacheFile();

  const server = http.createServer(async (req, res) => {
    try {
      const requestBody = await readRequestBody(req);
      const key = makeCacheKey(req, requestBody);
      const canUseCache = req.method === "GET";

      if (canUseCache && cache[key]) {
        const hit = cache[key];
        const headers = withCacheHeader(hit.headers, "HIT");

        res.writeHead(hit.statusCode, headers);
        res.end(Buffer.from(hit.bodyBase64, "base64"));
        return;
      }

      const targetUrl = new URL(req.url || "/", origin).toString();
      const proxied = await proxyRequest({
        targetUrl,
        method: req.method,
        headers: req.headers,
        bodyBuffer: requestBody,
      });

      const responseHeaders = withCacheHeader(proxied.headers, "MISS");
      res.writeHead(proxied.statusCode, responseHeaders);
      res.end(proxied.bodyBuffer);

      if (canUseCache) {
        cache[key] = {
          statusCode: proxied.statusCode,
          headers: proxied.headers,
          bodyBase64: proxied.bodyBuffer.toString("base64"),
        };
        await writeCacheFile(cache);
      }
    } catch (error) {
      res.writeHead(502, {
        "Content-Type": "application/json",
        "X-Cache": "MISS",
      });
      res.end(JSON.stringify({ error: "Bad Gateway", details: error.message }));
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, () => {
      console.log(`Caching proxy running on http://localhost:${port}`);
      console.log(`Forwarding requests to ${origin}`);
      resolve();
    });
  });
}

module.exports = {
  startProxyServer,
  clearCache,
};
