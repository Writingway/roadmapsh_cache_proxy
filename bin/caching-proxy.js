#!/usr/bin/env node

const { startProxyServer, clearCache } = require("../src/server");

function printUsage() {
  console.log("Usage:");
  console.log("  caching-proxy --port <number> --origin <url>");
  console.log("  caching-proxy --clear-cache");
}

function parseArgs(argv) {
  const args = {
    port: null,
    origin: null,
    clearCache: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === "--port") {
      const value = argv[i + 1];
      args.port = value ? Number(value) : NaN;
      i += 1;
      continue;
    }

    if (token === "--origin") {
      args.origin = argv[i + 1] || null;
      i += 1;
      continue;
    }

    if (token === "--clear-cache") {
      args.clearCache = true;
      continue;
    }

    if (token === "--help" || token === "-h") {
      args.help = true;
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  return args;
}

function validateOrigin(origin) {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function main() {
  try {
    const parsed = parseArgs(process.argv.slice(2));

    if (parsed.help) {
      printUsage();
      process.exit(0);
    }

    if (parsed.clearCache) {
      const removed = await clearCache();
      if (removed) {
        console.log("Cache cleared.");
      } else {
        console.log("Cache already empty.");
      }
      process.exit(0);
    }

    if (!Number.isInteger(parsed.port) || parsed.port <= 0) {
      throw new Error("--port must be a positive integer.");
    }

    if (!parsed.origin || !validateOrigin(parsed.origin)) {
      throw new Error("--origin must be a valid http/https URL.");
    }

    await startProxyServer({
      port: parsed.port,
      origin: parsed.origin,
    });
  } catch (error) {
    console.error(error.message);
    printUsage();
    process.exit(1);
  }
}

main();
