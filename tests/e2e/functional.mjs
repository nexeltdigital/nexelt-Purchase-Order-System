// Run only against a local, isolated test server started on the same test database.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const mariadb = require("mariadb");
const url = process.env.AUTH_URL;
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.pathname, "/nexelt_audit_test");
assert.equal(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
assert.match(url, /^http:\/\/127\.0\.0\.1:(?:3368|3381)$/);
assert.equal(process.env.INITIAL_ADMIN_EMAIL, "qa@example.test");
assert.ok(process.env.INITIAL_ADMIN_PASSWORD);
async function run() {
  const sql = await mariadb.createConnection({
    host: db.hostname,
    port: Number(db.port),
    user: db.username,
    password: decodeURIComponent(db.password),
    database: db.pathname.slice(1),
    connectTimeout: 20000,
  });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ baseURL: url });
  page.setDefaultTimeout(50000);
  const btn = (name, root = page) => root.getByRole("button", { name, exact: true });
  const go = async (path) => {
    let r = await page.goto(path, { timeout: 150000 });
    assert.equal(r.status(), 200);
    await page.waitForLoadState("networkidle");
  };
  try {
    await go("/login");
    await btn("Sign in").waitFor();
    await page.fill("#email", process.env.INITIAL_ADMIN_EMAIL);
    await page.fill("#password", process.env.INITIAL_ADMIN_PASSWORD);
    await btn("Sign in").click();
    await page.waitForURL(url + "/");
    console.log("logged in");

    const tag = "QA" + Date.now().toString().slice(-6);
    const address = { addressLine1: "Test Lane", city: "Mumbai", state: "Maharashtra", gstin: "27ABCDE1234F1Z5" };
    const records = {
      customers: address,
      vendors: { ...address, gstin: "27abcde1234f1z5" },
      products: { sku: tag, servicePlatform: "Cloud", defaultPurchaseRate: "123.45" },
      users: { email: tag + "@example.test", password: randomUUID() },
    };
    const row = (name) => page.getByRole("row").filter({ hasText: name });
    const click = async (name, root = page) => btn(name, root).click();
    const check = async (name, status) => {
      await row(name).getByText(status, { exact: true }).waitFor();
      const [r] = await sql.query("SELECT isActive,archivedAt FROM `" + table + "` WHERE name=?", [name]);
      assert.ok(r);
      assert.equal(!!r.isActive, status === "Active");
      assert.equal(!!r.archivedAt, status === "Archived");
    };
    let table;
    page.on("dialog", (d) => d.accept());
    for (const [entity, fields] of Object.entries(records)) {
      table = { customers: "Customer", vendors: "Vendor", products: "Product", users: "User" }[entity];
      await go(entity === "users" ? "/admin/users" : "/masters/" + entity);
      let name = tag + entity;
      await click("Add " + table);
      if (entity === "products") {
        await page.locator("#master-sku").waitFor();
        assert.equal(await page.locator("#master-billingFrequency, #master-defaultCommitmentPeriod").count(), 0);
      }
      for (const [key, val] of Object.entries({ name, ...fields }))
        await page.fill((entity === "users" ? "#user-" : "#master-") + key, val);
      await click("Save");
      await check(name, "Active");
      await page.reload();
      await check(name, "Active");
      await click("View", row(name));
      await click("Close");
      await click("Edit", row(name));
      if (entity === "products") {
        await page.locator("#master-sku").waitFor();
        assert.equal(await page.locator("#master-billingFrequency, #master-defaultCommitmentPeriod").count(), 0);
      }
      name += " Edit";
      await page.fill(entity === "users" ? "#user-name" : "#master-name", name);
      await click("Save");
      await check(name, "Active");
      await page.reload();
      await check(name, "Active");
      await click("Deactivate", row(name));
      await check(name, "Inactive");
      await click("Activate", row(name));
      await check(name, "Active");
      await click("Archive", row(name));
      await row(name).waitFor({ state: "hidden" });
      await page.getByLabel("Filter by status").selectOption("archived");
      await check(name, "Archived");
      await click("Restore", row(name));
      await row(name).waitFor({ state: "hidden" });
      await page.getByLabel("Filter by status").selectOption("inactive");
      await check(name, "Inactive");
      await click("Activate", row(name));
      await page.getByLabel("Filter by status").selectOption("active");
      await check(name, "Active");
      console.log("PASS lifecycle", entity);
    }
    await go("/admin/company");
    await click("Edit");
    await page.fill("#company-name", "Audit Company " + tag);
    await click("Save");
    await page.getByText("Company saved.").waitFor();
    await page.reload();
    await page.locator("#company-name").waitFor();
    assert.equal(await page.inputValue("#company-name"), "Audit Company " + tag);
    console.log("PASS company");
    const product = { sku: tag },
      customer = { name: tag + "customers Edit" },
      vendor = { name: tag + "vendors Edit" };
    const checkForm = async () => {
      await page.locator("#po-type:enabled").waitFor();
      assert.equal(await page.locator("#pos-code, #tax-treatment, #availability, #orig-po, #orig-date, #orig-file, #placeholder-source, #source-ref").count(), 0);
      assert.equal(await page.getByText(/^(Auto-renew|Customer PO Reference|Placeholder Source)$/).count(), 0);
    };
    for (const internal of [false, true]) {
      await go("/purchase-orders/new");
      await checkForm();
      if (internal) await page.selectOption("#po-type", "INTERNAL_PLACEHOLDER");
      const selectParty = async (placeholder, name) => {
        await page.getByRole("button", { name: placeholder }).click();
        await page.getByRole("option", { name: new RegExp(name) }).click();
      };
      await selectParty("Search customer...", customer.name);
      if (!internal) {
        await selectParty("Search vendor...", vendor.name);
      }
      await page.selectOption("#sku-0", product.sku);
      await page.fill("#sub-start-0", "2027-01-04");
      assert.equal(await page.inputValue("#sub-end-0"), "2028-01-03");
      await page.fill("#sub-start-0", "2027-03-01");
      assert.equal(await page.inputValue("#sub-end-0"), "2028-02-29");
      await page.fill("#sub-end-0", "2028-03-31");
      await click("Add line");
      await page.fill("#sub-start-1", "2028-02-29");
      assert.equal(await page.inputValue("#sub-end-1"), "2029-02-28");
      assert.equal(await page.inputValue("#sub-end-0"), "2028-03-31");
      if (internal) {
        assert.equal(await page.locator("#discount-type, #discount-value").count(), 0);
      } else {
        assert.equal(await page.inputValue("#discount-type"), "NONE");
        await page.selectOption("#discount-type", "PERCENTAGE");
        await page.fill("#discount-value", "2.5");
      }
      await page.getByRole("button", { name: "Remove" }).last().click();
      await click("Save Draft");
      await page.waitForURL(/saved=draft/);
      let id = new URL(page.url()).pathname.split("/").pop();
      await page.getByRole("link", { name: "Edit Draft" }).click();
      await page.waitForLoadState("networkidle");
      await page.locator("#notes").waitFor();
      await page.locator("#notes:enabled").waitFor();
      await checkForm();
      assert.equal(await page.inputValue("#sub-end-0"), "2028-03-31");
      if (!internal) {
        assert.equal(await page.inputValue("#discount-value"), "2.5");
        await page.selectOption("#discount-type", "FIXED");
        await page.fill("#discount-value", "10.50");
        await page.getByText("112.95", { exact: true }).waitFor();
      }
      await page.fill("#notes", tag + " updated");
      await click("Save Draft");
      await page.waitForURL(/saved=draft/);
      assert.equal((await sql.query("SELECT notes FROM PurchaseOrder WHERE id=?", [id]))[0].notes, tag + " updated");
      await page.getByText(tag + " updated").waitFor({ timeout: 5000 });
      const draft = await page.request.get("/api/po/" + id + "/preview");
      console.log("preview", draft.status(), draft.headers()["content-type"]);
      assert.equal(draft.status(), 200);
      await click("Submit for Approval");
      if (!internal) {
        await page.getByRole("link", { name: "Edit PO" }).click();
        await checkForm();
        assert.equal(await page.inputValue("#discount-type"), "FIXED");
        await page.selectOption("#discount-type", "PERCENTAGE");
        await page.fill("#discount-value", "2.5");
        await page.getByText("120.36", { exact: true }).waitFor();
        await page.fill("#notes", tag + " admin edit");
        await click("Save Changes (Keep Pending Approval)");
        await click("Request Changes");
        await page.fill("#review-reason", "Please correct notes");
        await click("Confirm Request Changes");
        await page.getByRole("link", { name: "Edit & Correct" }).click();
        await checkForm();
        await page.fill("#notes", tag + " corrected");
        await click("Save & Resubmit for Approval");
      }
      await click("Approve & Issue");
      await page.getByRole("link", { name: "Download PDF" }).waitFor();
      const pdf = async () => {
        const link = await page.getByRole("link", { name: "Download PDF" }).getAttribute("href");
        const data = await page.request.get(link);
        assert.equal(data.status(), 200);
        const bytes = await data.body();
        assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
        return { link, hash: createHash("sha256").update(bytes).digest("hex") };
      };
      const first = await pdf();
      const [issued] = await sql.query(
        "SELECT p.basePoNumber, r.placeholderPoNumber FROM PurchaseOrder p JOIN CustomerPOReference r ON r.id=p.customerPoReferenceId WHERE p.id=?",
        [id],
      );
      assert.match(issued.placeholderPoNumber, /^INT-AUTO-\d{2}-\d{5}$/);
      if (internal) assert.equal(issued.basePoNumber, issued.placeholderPoNumber);
      else assert.match(issued.basePoNumber, /^PO-/);
      const [doc] = await sql.query("SELECT sha256 FROM PurchaseOrderDocument WHERE purchaseOrderId=?", [id]);
      assert.equal(first.hash, doc.sha256);
      console.log("PASS issue and checksum", internal);
      if (!internal) {
        await click("Create Revision");
        await page.locator("#rev-terms").waitFor();
        await page.waitForFunction(() => document.querySelector("#rev-terms")?.value);
        assert.equal(await page.inputValue("#discount-type"), "PERCENTAGE");
        await page.selectOption("#discount-type", "FIXED");
        await page.fill("#discount-value", "10.50");
        await page.getByText("112.95", { exact: true }).waitFor();
        await page.fill("#rev-reason", "Audit revision");
        await page.fill("#rev-terms", "Net 45");
        await click("Create Revision", page.getByRole("dialog"));
        await page.getByText("Rev 02", { exact: true }).first().waitFor();
        assert.notEqual((await pdf()).hash, first.hash);
        await click("Cancel PO");
        await page.fill("#review-reason", "Test completed");
        await click("Confirm Cancellation");
        await page.getByText("Test completed", { exact: false }).first().waitFor();
        const bytes = await (await page.request.get(first.link)).body();
        assert.equal(createHash("sha256").update(bytes).digest("hex"), first.hash);
        console.log("PASS revision cancellation retention");
        await click("Duplicate as Draft");
        await page.getByRole("link", { name: "Edit Draft" }).click();
        await checkForm();
        await click("Save Draft");
        await page.waitForURL(/saved=draft/);
        assert.notEqual(new URL(page.url()).pathname.split("/").pop(), id);
      }
    }
    await btn("Sign out").first().click();
    await page.waitForURL(url + "/login");
    assert.equal((await page.request.get("/api/masters/customers")).status(), 401);
  } finally {
    await browser.close();
    await sql.end();
  }
}
await run();
