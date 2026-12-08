import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const profileNames = ["api1", "api2", "api3"];
const main = ".wrangler/kimari-api/worker.js";
const buildCommand = "node scripts/build.mjs --api-worker";
const requiredSecrets = ["MANAGEMENT_KEY", "SUBSCRIPTION_KEY"];

test("each API profile only exposes its own custom domain and uses distinct KV", async () => {
  const namespaceIds = new Set();
  for (const name of profileNames) {
    const config = JSON.parse(await fs.readFile(new URL(`wrangler.${name}.jsonc`, root), "utf8"));
    assert.equal(config.name, `kimari-${name}`);
    assert.equal(config.workers_dev, false);
    assert.equal(config.preview_urls, false);
    assert.deepEqual(config.routes, [{ pattern: `${name}.kimari.top`, custom_domain: true }]);
    assert.equal(config.route, undefined);
    assert.equal(config.main, main);
    assert.equal(config.build.command, buildCommand);
    assert.deepEqual(config.secrets.required, requiredSecrets);
    assert.equal(config.kv_namespaces.length, 1);
    const [{ binding, id }] = config.kv_namespaces;
    assert.equal(binding, "CONFIG");
    assert.match(id, /^[a-f0-9]{32}$/);
    assert.ok(!namespaceIds.has(id), `${name} must have its own KV namespace`);
    namespaceIds.add(id);
  }
});

test("the API build serves /kimari and requires runtime Secret bindings", async () => {
  const publicWorker = new URL("worker.js", root);
  const publicSource = await fs.readFile(publicWorker, "utf8");
  execFileSync(process.execPath, ["scripts/build.mjs", "--api-worker"], {
    cwd: root,
    env: {
      ...process.env,
      KIMARI_PRODUCTION_BUILD: "1",
      KIMARI_ENTRY_PATH: "/legacy-build-path",
      KIMARI_MANAGEMENT_KEY: "legacy-build-password",
      KIMARI_SUBSCRIPTION_KEY: "legacy-build-token",
    },
  });
  assert.equal(await fs.readFile(publicWorker, "utf8"), publicSource);

  const source = await fs.readFile(new URL(main, root), "utf8");
  assert.doesNotMatch(source, /YOUR_ENTRY_PATH|YOUR_MANAGEMENT_KEY|YOUR_SUBSCRIPTION_KEY|legacy-build-/);
  const localSource = source.replace(
    'import { connect } from "cloudflare:sockets";',
    'const connect = () => { throw new Error("Unexpected outbound connection"); };',
  );
  const { default: worker } = await import(
    "data:text/javascript;base64," + Buffer.from(localSource).toString("base64")
  );
  const env = {
    CONFIG: {},
    MANAGEMENT_KEY: "management-fixture",
    SUBSCRIPTION_KEY: "subscription-fixture",
  };
  const request = (pathname, options) => new Request("https://api1.kimari.top" + pathname, options);
  assert.equal((await worker.fetch(request("/kimari"), {})).status, 503);
  assert.equal((await worker.fetch(request("/kimari"), { MANAGEMENT_KEY: "only-one" })).status, 503);
  assert.equal((await worker.fetch(request("/legacy-build-path"), env)).status, 404);

  const login = await worker.fetch(request("/kimari"), env);
  assert.equal(login.status, 200);
  assert.match(await login.text(), /<form method="post" action="\/kimari">/);
  const signedIn = await worker.fetch(request("/kimari", {
    method: "POST",
    headers: { origin: "https://api1.kimari.top" },
    body: new URLSearchParams({ key: env.MANAGEMENT_KEY }),
  }), env);
  assert.equal(signedIn.status, 303);
  assert.equal(signedIn.headers.get("location"), "/kimari");
});
