// Test-only entry. The app verifies Cloudflare Access tokens for real; the only
// stand-in is the public key list it downloads, which is answered here with the
// key generated for this run. Everything else is the production bundle.
import worker from "../.open-next/worker.js";
import { answerSmoobu, smoobuMode } from "./smoobu-list-stub.mjs";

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
    if (url.startsWith("https://login.smoobu.com/")) {
      return Promise.resolve(answerSmoobu(input, init));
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
    const mode = request.headers.get("x-e2e-smoobu") ?? "ok";
    return smoobuMode.run(mode, () => worker.fetch(request, env, ctx));
  },
};

export default entry;
