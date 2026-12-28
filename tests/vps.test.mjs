import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { createCMS } from "../server/index.mjs";

test("Panel za proxy akceptuje tylko swój host, origin HTTPS i token", async (t) => {
  const host = "nexus.adamczyk.top";
  const origin = "https://" + host;
  const server = createCMS("../website/src", ".cms/tests/read-only", null, origin);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  function call(path, headers = {}, method = "GET") {
    return new Promise((resolve, reject) => {
      const req = http.request({
        host: "127.0.0.1", port: server.address().port, path, method,
        headers: { host, ...headers },
      }, (res) => {
        let body = "";
        res.on("data", (part) => { body += part; });
        res.on("end", () => resolve({ status: res.statusCode, ...JSON.parse(body) }));
      });
      req.on("error", reject);
      req.end(method === "POST" ? JSON.stringify({ op: "read" }) : undefined);
    });
  }
  assert.equal((await call("/api/state", { host: "localhost:4310" })).status, 403);
  assert.equal((await call("/api/state", { host: "cms.adamczyk.top" })).status, 403);
  const { token, status } = await call("/api/state");
  assert.equal(status, 200);
  const post = (headers) => call("/api/tasks", headers, "POST");
  assert.equal((await post({ origin })).status, 403);
  for (const other of ["http://" + host, "https://adamczyk.top", "https://cms.adamczyk.top", "null"]) {
    assert.equal((await post({ origin: other, "x-cms-token": token })).status, 403);
  }
  assert.equal((await post({ origin, "x-cms-token": token })).status, 200);
});
