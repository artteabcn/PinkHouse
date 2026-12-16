// Test-only entry. The app verifies Cloudflare Access tokens for real; the only
// stand-in is the public key list it downloads, which is answered here with the
// key generated for this run. Everything else is the production bundle.
import worker from "../.open-next/worker.js";

const CERTS_URL = "https://e2e-team.cloudflareaccess.com/cdn-cgi/access/certs";
let patched = false;

function serveTestKeys(jwks) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === CERTS_URL) {
      return Promise.resolve(
        new Response(jwks, { headers: { "content-type": "application/json" } })
      );
    }
    return realFetch(input, init);
  };
}

const entry = {
  fetch(request, env, ctx) {
    if (!patched) {
      serveTestKeys(env.E2E_JWKS);
      patched = true;
    }
    return worker.fetch(request, env, ctx);
  },
};

export default entry;
