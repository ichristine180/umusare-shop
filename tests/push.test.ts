import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import fs from "node:fs";
import { createServer } from "node:https";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { db } from "../src/lib/firebase";
import { addPhone, notify, pushKey, removeOtherPhones, removePhone } from "../src/lib/push";

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Run with npm test, which starts the emulator.");
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // only for the push service this test starts itself

const phone = (endpoint: string) => {
  const e = createECDH("prime256v1"); e.generateKeys();
  return { endpoint, keys: { p256dh: e.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } };
};
const message = { title: "New order", body: "Aline", url: "/dashboard", tag: "a" };

test("notifications reach every saved phone, and dead ones are forgotten", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "push-")), [key, cert] = ["key.pem", "cert.pem"].map((f) => path.join(dir, f));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-subj", "/CN=localhost", "-days", "1"], { stdio: "ignore" });
  const got: string[] = [];
  const server = createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (q, s) => {
    let size = 0;
    q.on("data", (c) => (size += c.length)).on("end", () => {
      got.push(q.url!); assert.ok(size > 0); assert.match(q.headers.authorization!, /^vapid t=/);
      s.writeHead(q.url === "/gone" ? 410 : q.url === "/broken" ? 500 : 201).end();
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const at = (p: string) => phone(`https://localhost:${(server.address() as { port: number }).port}/${p}`);
  const target = `shop:t${Date.now()}`, a = at("a"), b = at("b");
  assert.equal(await notify(target, message), 0);
  const keep = await addPhone(target, a);
  await addPhone(target, a); await addPhone(target, b); await addPhone(target, at("gone")); await addPhone(target, at("broken"));
  await addPhone("order:x", a);
  assert.equal(await notify(target, message), 2);
  assert.deepEqual(got.sort(), ["/a", "/b", "/broken", "/gone"]);
  got.length = 0; await notify(target, message);
  assert.deepEqual(got.sort(), ["/a", "/b", "/broken"]);
  await removePhone(target, b.endpoint);
  await removeOtherPhones(target, keep!);
  got.length = 0;
  assert.equal(await notify(target, message), 1);
  assert.equal(await notify("order:x", message), 1, "the same phone can follow an order too");
  server.close();
  await db().recursiveDelete(db().collection("push"));
});

test("only real push services are accepted, and the key never changes", async () => {
  for (const e of ["http://fcm.googleapis.com/x", "https://evil.test/x", "https://fcm.googleapis.com.evil.test/x", "https://169.254.169.254/x", "x"])
    assert.equal(await addPhone("shop:t", phone(e)), null, e);
  for (const e of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"])
    assert.ok(await addPhone("shop:t", phone(e)), e);
  assert.equal(await addPhone("shop:t", null), null);
  assert.equal(await pushKey(), await pushKey());
  await db().recursiveDelete(db().collection("push"));
});
