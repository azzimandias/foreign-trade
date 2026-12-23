import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({
    locale: "ru-RU",
    viewport: { width: 1250, height: 940 },
  });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const root = server.resolvedUrls.local[0];
  let edit = true,
    saved;
  const card = {
    id: 19,
    model: "HS-20",
    description: "Громкоговоритель",
    code: "0123456789",
    net: 2.4,
    dimensions: "200×300×200",
    equipment: "Паспорт, крепление",
    individual: {
      width: "265",
      height: "335",
      depth: "265",
      weight: "2.8",
      verified: ["width", "height", "depth", "weight"],
    },
    groupBox: {
      width: "575",
      height: "360",
      depth: "570",
      qty: "4",
      weight: "12.7",
      verified: ["qty"],
    },
    revision: "version",
    checkedAt: "2027-04-22",
    doc: "Действуют",
    regulations: [
      {
        name: "ТР ТС 004",
        required: true,
        documents: [
          {
            id: 2,
            type: 1,
            full_name: "ЕАЭС 004",
            issue_date: "2025-01-01",
            expiration_date: "2029-01-01",
            pdf: true,
          },
        ],
      },
      { name: "ТР ТС 020", required: false, documents: [] },
    ],
  };
  await p.route(/^http:\/\/127\.0\.0\.1\//, (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path === "/api/usda")
      return route.fulfill({
        json: { user: { name: "QA" }, acls: edit ? [98, 105] : [127] },
      });
    if (path.endsWith("/models")) return route.fulfill({ json: [card] });
    if (!path.endsWith("/models/19")) return route.abort();
    if (req.method() === "POST") {
      saved = req.postDataJSON();
      Object.assign(card, saved);
    }
    return route.fulfill({ json: { ...card, editable: edit } });
  });
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.goto(root + "orders/models/19");
  await p.locator(".property h1").waitFor();
  await mkdir("test-results", { recursive: true });
  await p.screenshot({ path: "test-results/model.png", fullPage: true });
  assert.match(
    await p.locator(".permit a").getAttribute("href"),
    /trade\/models\/19\/certificates\/2$/,
  );
  await click("Редактировать");
  await p.locator("#unit-width").fill("300");
  await p.locator("#unit-width").press("Enter");
  assert.ok(
    await p
      .locator("#unit-height")
      .evaluate((el) => document.activeElement === el),
  );
  await p.getByLabel("Код ТН ВЭД", { exact: true }).fill("45");
  await click("Сохранить");
  await p.getByText(/Укажите 10 цифр/).waitFor();
  assert.equal(saved, undefined);
  await p.getByLabel("Код ТН ВЭД", { exact: true }).fill("0012345678");
  await p.locator("#group-qty").fill("2");
  await click("Сохранить");
  await p.getByText("Свойства модели сохранены").waitFor();
  assert.equal(saved.individual.width, "300");
  assert.ok(saved.individual.verified.includes("width"));
  assert.deepEqual(saved.groupBox.verified, []);
  assert.equal(saved.code, "0012345678");
  await click("Редактировать");
  await click("Удалить групповую упаковку");
  await click("Удалить");
  await click("Добавить");
  await click("Отмена");
  await p.getByText("12,7", { exact: true }).waitFor();
  edit = false;
  await p.goto(root + "engineering/models/19");
  await p.locator(".property h1").waitFor();
  assert.equal(await p.getByText("Редактировать").count(), 0);
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log("Model card tests passed");
} finally {
  await browser?.close();
  await server.close();
}
