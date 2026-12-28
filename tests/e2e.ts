/**
 * Plays the whole story on three phones: owner, customer and rider.
 * Needs the emulators, a production build and the app running at E2E_URL with NODE_EXTRA_CA_CERTS set to PUSH_CERT,
 * a self-signed certificate for localhost, with its key in PUSH_KEY. Cloudinary and map tiles are faked.
 */
import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import { chromium, devices, type Page } from "playwright-core";
import { createOwner } from "../scripts/create-owner";
import { saveProduct } from "../src/lib/products";

const URL_ = process.env.E2E_URL || "http://localhost:3100";
const SHOTS = "tests/shots";
const id = `e2e-${Date.now()}`;
const phone = `078${String(Date.now()).slice(-7)}`;
const step = (s: string) => console.log("✓", s);

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  await createOwner({ shop: "Test Boutique", slug: id, phone, password: "first-password" });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const problems: string[] = [];
  async function newPhone(name: string, extra: object = {}) {
    const ctx = await browser.newContext({ ...devices["Pixel 7"], ...extra });
    ctx.setDefaultTimeout(8000);
    await ctx.route("https://api.cloudinary.com/**", async (r) => {
      const body = r.request().postDataBuffer()!.toString("latin1");
      assert.match(body, /name="signature"\r\n\r\n[0-9a-f]{40}/);
      const folder = body.match(/name="folder"\r\n\r\n([^\r]+)/)![1];
      await r.fulfill({ json: { public_id: `${folder}/pic1` } });
    });
    await ctx.route("https://res.cloudinary.com/**", (r) => r.fulfill({ path: "public/demo/wrap.webp", contentType: "image/webp" }));
    await ctx.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#e9edf1" stroke="#fff" stroke-width="6" d="M0 0h256v256H0z"/></svg>' }));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
    return page;
  }
  const shot = async (p: Page, name: string) => {
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) problems.push(`${name}: page is ${wide}px wider than the phone`);
    await p.screenshot({ path: `${SHOTS}/${name}.png` });
  };
  const tap = (p: Page, name: string | RegExp) => p.getByRole("button", { name, exact: typeof name === "string" }).click();

  // Browsers' push services cannot be reached here, so a small local one receives what the server sends.
  const pushed: string[] = [];
  const service = https.createServer({ key: fs.readFileSync(process.env.PUSH_KEY!), cert: fs.readFileSync(process.env.PUSH_CERT!) }, (q, s) => { pushed.push(`${q.url!.slice(1)} ${q.method}`); q.resume(); s.writeHead(201).end(); });
  await new Promise<void>((r) => service.listen(0, r));
  const endpoint = `https://localhost:${(service.address() as { port: number }).port}/`;
  const fakePush = (p: Page, who: string) => {
    const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
    const sub = { endpoint: endpoint + who, keys: { p256dh: ecdh.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } };
    return p.evaluate(`{ const s = { endpoint: ${JSON.stringify(sub.endpoint)}, toJSON: () => (${JSON.stringify(sub)}) }; PushManager.prototype.getSubscription = async () => s; Notification.requestPermission = async () => "granted"; }`);
  };

  // Owner
  const owner = await newPhone("owner", { permissions: ["notifications"] });
  await owner.goto(`${URL_}/dashboard`);
  await owner.waitForURL("**/login");
  await owner.getByLabel("Phone number").fill(phone);
  await owner.getByLabel("Password").fill("wrong");
  await tap(owner, "Log in");
  await owner.getByText("Wrong phone number or password.").waitFor();
  assert.equal(await owner.getByLabel("Phone number").inputValue(), phone, "a mistake must not clear the form");
  await owner.getByLabel("Password").fill("first-password");
  await tap(owner, "Log in");
  await owner.getByText("Start by adding your clothes").waitFor();
  step("owner logs in, wrong password refused");

  await owner.getByRole("link", { name: "Add the first item" }).click();
  await owner.locator('input[type="file"]').setInputFiles("public/icon-512.png");
  await owner.getByAltText("Photo 1").waitFor();
  await owner.getByLabel("Name", { exact: true }).fill("Wrap dress");
  await owner.getByLabel("Price (RWF)").fill("18 000");
  await tap(owner, "S"); await tap(owner, "M");
  await owner.getByLabel("Add a colour").fill("Orange");
  await owner.getByLabel("Add a colour").press("Enter");
  await tap(owner, "One more M, Orange");
  await shot(owner, "add-item");
  // The app is updated while this page is open: the server no longer knows the page's actions.
  await owner.route("**/dashboard/products/new", (r) => r.request().method() === "POST"
    ? r.fulfill({ status: 404, headers: { "x-nextjs-action-not-found": "1" }, contentType: "text/plain", body: "Server action not found." }) : r.fallback());
  await tap(owner, "Add to shop");
  await owner.getByText("The app was just updated").waitFor();
  assert.equal(await owner.getByLabel("Name", { exact: true }).inputValue(), "Wrap dress");
  assert.equal(await owner.getByLabel("Price (RWF)").inputValue(), "18 000");
  assert.equal(await owner.getByLabel("How many: M, Orange").inputValue(), "2");
  await owner.getByAltText("Photo 1").waitFor();
  await owner.locator('input[type="file"]').setInputFiles("public/icon-512.png");
  await owner.getByText("The app was updated. Open this page again.").waitFor();
  assert.equal(await owner.getByText("Server Action").count(), 0, "no raw error text");
  await owner.unroute("**/dashboard/products/new");
  await owner.getByRole("button", { name: "Remove file 2" }).click();
  step("an app update in the middle keeps what was typed");
  await tap(owner, "Add to shop");
  await owner.getByText("Wrap dress is in your shop").waitFor();
  await owner.getByText("3 in stock").waitFor();
  assert.equal(await owner.getByRole("button", { name: /share/i }).count(), 1);
  await owner.getByRole("button", { name: "Share on WhatsApp", exact: true }).waitFor();
  step("owner adds an item with a photo, sizes and a colour");

  const more = (name: string, price: number, qty: number) => saveProduct(id, null, { name, description: "", price,
    media: [{ kind: "image", id: `shops/${id}/${name.replace(" ", "")}` }], variants: [{ size: "M", colour: "", qty, was: 0 }] });
  await more("Linen shirt", 12000, 2); await more("Long skirt", 15000, 4); await more("Old coat", 30000, 0);
  await owner.goto(`${URL_}/dashboard/products`);
  assert.equal(await owner.getByRole("checkbox").count(), 3, "sold out clothes cannot be ticked");
  await owner.getByRole("checkbox", { name: "Share Wrap dress" }).check();
  await owner.getByRole("checkbox", { name: "Share Linen shirt" }).check();
  await owner.getByText("2 ticked").waitFor();
  await shot(owner, "tick-clothes");
  await owner.evaluate(`window.shared = []; Object.defineProperty(navigator, "share", { configurable: true, value: async (d) => {
    if (window.closed_) throw new DOMException("closed", "AbortError"); window.shared.push(d); } })`);
  await owner.evaluate("window.closed_ = true");
  await tap(owner, "Share on WhatsApp (1 of 2)");
  await owner.evaluate("window.closed_ = false");
  await tap(owner, "Share on WhatsApp (1 of 2)"); // closing the share sheet does not skip an item
  await owner.getByText("1 of 2 shared.").waitFor();
  await shot(owner, "share-next");
  const shared = await owner.evaluate("window.shared") as { text: string; url: string }[];
  await owner.reload(); // the phone closed the page while WhatsApp was open
  await owner.getByText("1 of 2 shared.").waitFor();
  await owner.evaluate(`window.shared = []; Object.defineProperty(navigator, "share", { configurable: true, value: async (d) => { window.shared.push(d); } })`);
  await tap(owner, "Share next (2 of 2)");
  await owner.getByText("2 of 2 shared.").waitFor();
  shared.push(...await owner.evaluate("window.shared") as typeof shared);
  assert.deepEqual(shared.map((s) => s.text), ["Linen shirt, 12,000 RWF. Order here:", "Wrap dress, 18,000 RWF. Order here:"]);
  assert.ok(shared.every((s) => /\/p\/\w{20}$/.test(s.url)) && shared[0].url !== shared[1].url);
  await tap(owner, "Finish");
  assert.equal(await owner.getByRole("checkbox", { checked: true }).count(), 0);
  step("owner ticks two clothes and shares them one after another, each with its own link");
  const codes = shared.map((s) => s.url.split("/p/")[1].slice(0, 6)).join("-");
  const guest = await newPhone("guest");
  await guest.goto(`${URL_}/s/${id}/items/${codes}`);
  await guest.getByRole("heading", { name: "Chosen for you" }).waitFor();
  assert.equal(await guest.locator("main li").count(), 2);
  assert.equal(await guest.getByText("Long skirt").count(), 0);
  assert.match((await guest.locator('meta[property="og:image"]').getAttribute("content"))!, /\/l_umusare-shop:.*fl_layer_apply/);
  assert.equal(await guest.locator('meta[property="og:title"]').getAttribute("content"), "2 items from Test Boutique");
  await shot(guest, "chosen");
  await guest.getByRole("link", { name: /Linen shirt/ }).click();
  await guest.getByRole("link", { name: "Chosen clothes" }).click();
  await guest.getByRole("heading", { name: "Chosen for you" }).waitFor();
  await guest.goto(`${URL_}/s/${id}/items/zzzzzz`);
  await guest.getByText("These clothes are no longer in the shop").waitFor();
  await guest.context().close();
  step("a link to several clothes, shared earlier, still opens just those");

  await owner.goto(`${URL_}/dashboard/riders`);
  await owner.getByLabel("Name", { exact: true }).fill("Eric");
  await owner.getByLabel("Mobile number (WhatsApp)").fill("078 000 0011");
  await tap(owner, "Add rider");
  await owner.getByText("Eric was added.").waitFor();
  await owner.goto(`${URL_}/dashboard`);

  await owner.getByText("Customers can't see how to pay you yet.").waitFor();
  await owner.getByRole("link", { name: "Add your MoMo number and name" }).click();
  await owner.getByLabel("MoMo number customers pay to").fill("0788 000 111");
  await tap(owner, "Save");
  await owner.getByText("Enter the name customers see").waitFor();
  await owner.getByLabel("Name on that MoMo number").fill("Test Owner");
  await tap(owner, "Save");
  await owner.getByText("Saved.").waitFor();
  await shot(owner, "settings");
  await owner.goto(`${URL_}/dashboard`);
  await fakePush(owner, "owner");
  await tap(owner, "Turn on notifications");
  await owner.getByRole("button", { name: "Turn on notifications" }).waitFor({ state: "detached" });
  step("owner sets the MoMo number and turns on notifications");

  // Customer
  const customer = await newPhone("customer", { geolocation: { latitude: -1.9355, longitude: 30.1121 }, permissions: ["geolocation", "notifications"] });
  await customer.goto(`${URL_}/s/${id}`);
  await customer.getByRole("link", { name: /Wrap dress/ }).click();
  await tap(customer, "Order now");
  await customer.getByText("Choose a size first.").waitFor();
  await customer.locator("label", { hasText: /^M$/ }).click();
  await shot(customer, "product");
  await tap(customer, "Order now");
  await customer.getByLabel("Your name").fill("Aline Mukamana");
  await customer.getByLabel("Phone number").fill("12345");
  await customer.getByLabel("Place").fill("Kimironko, near the market");
  await tap(customer, "Add my exact location");
  await customer.getByText("Exact location added").waitFor();
  await tap(customer, "Continue to payment");
  await customer.getByText("Enter a phone number like").waitFor();
  await customer.getByLabel("Phone number").fill("0788 123 456");
  await tap(customer, "Continue to payment");
  await customer.waitForURL("**/o/**");
  await shot(customer, "pay");
  await customer.getByText("0788 000 111", { exact: true }).waitFor();
  await customer.getByText("Test Owner").waitFor();
  assert.equal(await customer.getByRole("link", { name: "Pay with MTN MoMo" }).getAttribute("href"), "tel:*182*1*1*0788000111*19500%23");
  await fakePush(customer, "customer");
  await tap(customer, "Turn on notifications");
  await customer.getByText("We will tell you when it is confirmed.").waitFor();
  await tap(customer, "I have paid");
  await tap(customer, "Yes, continue");
  await customer.getByRole("heading", { name: "Checking your payment" }).waitFor();
  await shot(customer, "checking");
  assert.deepEqual(pushed.map((p) => p.split(" ")[0]), ["owner", "owner"], "a new order, then the customer says they paid");
  step("customer orders, sees how to pay, and says they paid; the owner's phone is told");

  // The owner's screen updates by itself.
  await owner.getByText("Aline Mukamana").waitFor({ timeout: 25_000 });
  await owner.getByRole("heading", { name: /Check the payment/ }).waitFor();
  await owner.getByText(/Says they paid/).waitFor();
  await shot(owner, "check-payment");
  step("order appears on the owner's open screen by itself");
  const card = owner.getByRole("link", { name: /Aline Mukamana/ });
  const search = async (q: string, found: string) => {
    await owner.getByLabel("Search orders to deliver").fill(q);
    await tap(owner, "Search");
    await owner.getByText(found).waitFor();
  };
  await search("9999", "No order to deliver matches that");
  assert.equal(await card.count(), 0);
  await search("0788 123 456", "1 order found.");
  await card.waitFor();
  await shot(owner, "search");
  await search("0788 999 999", "No order to deliver matches that");
  await search("#1", "1 order found.");
  await card.waitFor();
  await owner.getByRole("link", { name: "Show all" }).click();
  await owner.getByText("1 order found.").waitFor({ state: "detached" });
  step("owner finds the order by customer mobile and by number");
  await owner.getByRole("link", { name: /Aline Mukamana/ }).click();
  await shot(owner, "mark-paid");
  await tap(owner, "Mark as paid");
  await tap(owner, "Yes, continue");
  await customer.getByRole("heading", { name: /preparing your order/ }).waitFor({ timeout: 25_000 });
  assert.equal(pushed.at(-1)!.split(" ")[0], "customer"); assert.equal(pushed.length, 3);
  step("owner marks it as paid, the customer's phone is told and the page changes by itself");
  await owner.getByLabel("Rider").selectOption({ label: "Eric" });
  await tap(owner, "Give to rider");
  const send = owner.getByRole("link", { name: "Send link" });
  await send.waitFor();
  await shot(owner, "owner-order");
  const message = new URL((await send.getAttribute("href"))!).searchParams.get("text")!;
  const link = new URL(message.match(/https?:\S+\/r\/\S+/)![0]).pathname;

  // Rider
  const rider = await newPhone("rider", { geolocation: { latitude: -1.9501, longitude: 30.0905, accuracy: 12 }, permissions: ["geolocation"] });
  await rider.goto(URL_ + link);
  await rider.getByText("Already paid. Do not collect money.").waitFor();
  await tap(rider, "Start trip");
  await rider.getByText("Sharing your location").waitFor();
  await shot(rider, "rider");
  await customer.getByRole("heading", { name: "Your order is on the way" }).waitFor({ timeout: 25_000 });
  await customer.getByText(/Rider is about 2\.\d km away/).waitFor({ timeout: 15_000 });
  await customer.getByText("0780 000 011").waitFor();
  await customer.waitForTimeout(600);
  await shot(customer, "track");
  step("rider starts, customer sees the rider's number and position");
  await rider.context().setGeolocation({ latitude: -1.938, longitude: 30.11, accuracy: 8 });
  await rider.waitForTimeout(8500);
  await rider.context().setGeolocation({ latitude: -1.9381, longitude: 30.1101, accuracy: 8 });
  await customer.getByText(/Rider is about \d+ m away/).waitFor({ timeout: 20_000 });
  step("the position moves with the rider");

  await tap(rider, "I delivered it");
  await tap(rider, "Yes, continue");
  await rider.getByRole("heading", { name: "Delivered. Thank you!" }).waitFor();
  await customer.getByRole("heading", { name: "Did you receive your order?" }).waitFor({ timeout: 25_000 });
  await tap(customer, "I received it");
  await tap(customer, "Yes, continue");
  await customer.getByRole("heading", { name: "How was it?" }).waitFor();
  await tap(customer, "Send review");
  await customer.getByText("Tap a star first.").waitFor();
  await customer.getByLabel("5 stars").check({ force: true });
  await customer.getByLabel("Tell us more").fill("Fits well, thank you");
  await tap(customer, "Send review");
  await customer.getByText("Thank you for your review").waitFor();
  await shot(customer, "received");
  await customer.goto(`${URL_}/s/${id}`);
  await customer.getByText("Fits well, thank you").waitFor();
  await customer.getByRole("link", { name: "Basket 0" }).waitFor();
  step("customer confirms and reviews, basket is empty, review is in the shop");

  // Chat order, and access checks
  await owner.goto(`${URL_}/dashboard/orders/new`);
  await owner.getByLabel("Item").selectOption({ index: 1 });
  await owner.getByLabel("Customer name").fill("Grace");
  await owner.getByLabel("Customer phone").fill("0722000000");
  await owner.getByLabel("Deliver to").fill("Remera");
  await tap(owner, "Add paid order");
  await owner.getByRole("heading", { name: "Order #002" }).waitFor();
  await tap(owner, "Cancel order"); await tap(owner, "Yes, continue");
  await owner.getByText("Cancelled").first().waitFor();
  step("owner adds a chat order and cancels it");

  await owner.goto(`${URL_}/dashboard/settings`);
  await owner.getByLabel("Current password").fill("first-password");
  await owner.getByLabel("New password").fill("second-password");
  await tap(owner, "Change password");
  await owner.getByText("Password changed.").waitFor();
  await owner.goto(`${URL_}/dashboard/orders`);
  await owner.getByRole("heading", { name: "Orders" }).waitFor();
  assert.equal((await customer.request.get(`${URL_}/api/pulse`)).status(), 401);
  assert.equal((await customer.request.get(`${URL_}/api/track/abcdefghijklmnopqrstuvwx`)).status(), 404);
  assert.equal((await customer.request.post(`${URL_}/api/ride/${link.split("/").pop()}`, { data: { lat: 1, lng: 1, accuracy: 1 } })).status(), 410);
  step("password change keeps this phone logged in, strangers are refused");

  // The phone shows what the server sends, and opens the right page.
  const worker = customer.context().serviceWorkers()[0];
  assert.ok(worker, "the service worker runs");
  await worker.evaluate(`self.dispatchEvent(new PushEvent("push", { data: JSON.stringify({ title: "Hello", body: "Test", url: "/x", tag: "t" }) }))`);
  await customer.waitForTimeout(500);
  assert.deepEqual(await worker.evaluate(`self.registration.getNotifications().then((n) => n.map((x) => [x.title, x.body, x.data.url]))`), [["Hello", "Test", "/x"]]);
  step("a notification shows on the phone");

  // The demo shop, for pictures
  const demo = await customer.goto(`${URL_}/s/demo`);
  if (demo!.status() === 200) {
    await customer.waitForLoadState("networkidle"); await shot(customer, "demo-shop");
    const d = await newPhone("demo owner");
    await d.goto(`${URL_}/login`); await d.getByLabel("Phone number").fill("0780000001"); await d.getByLabel("Password").fill("demo-shop-1");
    await tap(d, "Log in"); await d.getByRole("heading", { name: /to deliver/ }).waitFor(); await d.waitForLoadState("networkidle"); await shot(d, "demo-to-deliver");
    const wide = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await wide.goto(`${URL_}/s/demo`); await wide.waitForLoadState("networkidle"); await shot(wide, "demo-shop-desktop");
  }
  await browser.close();
  assert.deepEqual(problems, []);
  console.log("All steps passed.");
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
