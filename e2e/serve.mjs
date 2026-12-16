// Builds the production Cloudflare bundle, seeds a throwaway local D1 and serves
// it for Playwright. Set E2E_SKIP_BUILD=1 to reuse the last build.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exportJWK, generateKeyPair } from "jose";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const state = path.join(root, "e2e", ".state");
const config = path.join("e2e", "wrangler.jsonc");
const persist = path.join(state, "d1");

const NEXT = "node_modules/next/dist/bin/next";
const OPENNEXT = "node_modules/@opennextjs/cloudflare/dist/cli/index.js";
const WRANGLER = "node_modules/wrangler/bin/wrangler.js";

const env = {
  ...process.env,
  CI: "1", // keeps wrangler from asking questions
  NEXT_TELEMETRY_DISABLED: "1",
  WRANGLER_SEND_METRICS: "false",
};

// The build tools are called directly: going through the package scripts would
// let whichever pnpm is installed re-resolve dependencies and drop the patch.
function run(args, extraEnv = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...env, ...extraEnv },
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!process.env.E2E_SKIP_BUILD) {
  run([NEXT, "build", "--webpack"], {
    NEXT_PRIVATE_STANDALONE: "true",
    NEXT_PRIVATE_OUTPUT_TRACE_ROOT: root,
  });
  run([OPENNEXT, "build", "--skipBuild"]);
}

rmSync(state, { recursive: true, force: true });
mkdirSync(state, { recursive: true });

const local = ["-c", config, "--local", "--persist-to", persist];
run([WRANGLER, "d1", "migrations", "apply", "pinkhouse-e2e", ...local]);
run([WRANGLER, "d1", "execute", "pinkhouse-e2e", ...local, "--file", "e2e/seed.sql"]);

const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
const key = { kid: "e2e", alg: "RS256", use: "sig" };
writeFileSync(
  path.join(state, "auth.json"),
  JSON.stringify({ ...(await exportJWK(privateKey)), ...key })
);
const jwks = JSON.stringify({ keys: [{ ...(await exportJWK(publicKey)), ...key }] });

const server = spawn(
  process.execPath,
  [
    WRANGLER,
    "dev",
    "-c",
    config,
    "--ip",
    "127.0.0.1",
    "--port",
    process.env.E2E_PORT ?? "8799",
    "--persist-to",
    persist,
    "--var",
    `E2E_JWKS:${jwks}`,
    "--log-level",
    "warn",
  ],
  { cwd: root, env, stdio: "inherit" }
);
server.on("exit", (code) => process.exit(code ?? 0));
