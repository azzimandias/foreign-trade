import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({ locale: "ru-RU" });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const l = (s) => p.locator(s),
    click = (s) => p.getByText(s, { exact: true }).last().click();
  const close = async () => {
    await l(".ant-modal-close").click();
    await l(".ant-modal").waitFor({ state: "detached" });
  };
  const first = async (s) =>
    l(".orders tbody " + s)
      .first()
      .click();
  await mkdir("test-results", { recursive: true });
  // Isolate all ERP traffic. Tests never submit changes to a live invoice.
  const calls = [];
  let manual =
    '<div align="center"><font size="4" face="Arial" color="#336699">Памятка</font></div><table><tr><td>Груз</td></tr></table><p><a href="/files/import/plan.pdf">План</a></p>';
  let conditions = "Проверить маркировку";
  let acls = [98, 120, 105];
  const printFile = "long-file-name-for-printing.pdf";
  let folders = [
    { name: "Общая", readOnly: true, files: [{ name: "box.pdf" }] },
    { name: "Упаковка", readOnly: false, files: [{ name: "label.pdf" }] },
    {
      name: "Архив",
      readOnly: true,
      files: Array.from({ length: 40 }, (_, i) => ({ name: `file-${i}.pdf` })),
    },
  ];
  let debts = [],
    accepted = false,
    approved = false,
    conflict = false,
    validation = false,
    report = "",
    failRefresh = false;
  const item = {
    id: 42,
    line: 1,
    model: "M42",
    qty: 5,
    places: 1,
    weight: 1,
    group: 1.2,
    volume: 0.2,
    gross: 6,
    cube: 1,
    valid: true,
    doc: "Не требуются",
  };
  const root = server.resolvedUrls.local[0];
  const erp = new URL(root).hostname;
  await p
    .context()
    .route(/^http:\/\/(localhost|127\.0\.0\.1)\//, async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const path = url.pathname;
      const post = req.method() === "POST";
      calls.push({ path, post, body: req.postData(), query: url.search });
      const reply = (json, status = 200) => route.fulfill({ json, status });
      if (path === "/api/usda")
        return reply({
          user: { name: "QA", surname: "Тест" },
          acls,
        });
      if (path.startsWith("/api/import/data/v2/assets/")) {
        if (post) {
          const name = req
            .postDataBuffer()
            .toString()
            .includes('filename="act.pdf"')
            ? "act.pdf"
            : "image.png";
          return reply({ url: path + "/" + name, name });
        }
        return route.fulfill({
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
            "base64",
          ),
        });
      }
      const eng = path.includes("/engineering/");
      const rights = {
        commercial: !eng,
        commercialExport: !eng,
        properties: true,
        readReport: true,
        reports: true,
        approve: true,
        files: true,
        exports: true,
        debts: !eng,
        manuals: { memo: false, memoDI: true, conditions: true },
      };
      const state = {
        status: conflict
          ? "Отгружено"
          : accepted
            ? "Принято в работу"
            : approved
              ? "Ожидает ВЭД"
              : "Ожидает инженеров",
        engineer: approved ? { name: null, time: "2026-03-03" } : null,
        trade: accepted ? { name: "ВЭД", time: "2026-03-04" } : null,
        actions: {
          ...rights,
          editConditions: eng && !conflict,
          approve: !conflict && (eng ? !approved : approved && !accepted),
        },
      };
      if (path.endsWith("/orders")) {
        if (failRefresh) {
          failRefresh = false;
          return reply({}, 500);
        }
        return reply({
          rights,
          groups: null,
          orders: Array.from({ length: 60 }, (_, i) => ({
            ...state,
            id: i + 1,
            invoice: "INV-" + (i + 1),
            placed: "2026-03-01",
            supplier: "Supplier",
            po: "PO-1",
            report: !!report,
            conditions: true,
            containers: [],
            quantities: i % 2 ? {} : { 42: 5 },
            ...(!eng && { amount: 10, payments: [] }),
          })),
        });
      }
      if (path.endsWith("/models")) return reply([item]);
      if (path.endsWith("/models/42")) return reply(item);
      if (path.endsWith("/manuals/memoDI")) {
        return reply({
          text:
            '<table style="width:1090px"><tr><td>Инструкция</td></tr></table>' +
            "<p>Порядок работы с документами</p>".repeat(80),
        });
      }
      if (path.endsWith("/manuals/conditions")) {
        if (post) manual = req.postDataJSON().text;
        return reply({ text: manual });
      }
      if (path.includes("/manuals/")) return reply({ text: "Памятка ERP" });
      if (path.endsWith("/invoice"))
        return reply({
          items: Array.from({ length: 60 }, (_, i) => ({
            ...item,
            line: i + 1,
            id: item.id + i,
            model: "M" + (item.id + i),
            ...(i === 59 && {
              doc: "Декларация о соответствии и сертификат соответствия",
            }),
            ...(!eng && { price: 2, cost: 10 }),
          })),
          totals: {
            models: 60,
            qty: 300,
            places: 60,
            weight: 300,
            gross: 360,
            cube: 60,
            ...(!eng && { cost: 600 }),
          },
        });
      if (path.endsWith("/conditions")) {
        if (path.endsWith("/2/conditions") && !post) {
          return reply({
            ...state,
            conditions:
              '<table style="width:1090px"><tr><td>Маркировка</td></tr></table>' +
              "<p>Условия доставки</p>".repeat(80),
            file: { name: "packing.pdf" },
            author: "Инженер",
            changed: "2026-03-03",
          });
        }
        if (post) {
          conditions = req
            .postDataBuffer()
            .toString()
            .split('name="text"\r\n\r\n')[1]
            .split("\r\n--")[0];
          return reply({ saved: true });
        }
        return reply({
          ...state,
          conditions,
          file: null,
        });
      }
      if (path.endsWith("/approve")) {
        if (eng) approved = true;
        else accepted = true;
        return reply({ saved: true });
      }
      if (path.endsWith("/report")) {
        if (!post) return reply({ report });
        if (validation) {
          validation = false;
          return reply({ errors: { text: ["Проверьте текст"] } }, 422);
        }
        if (conflict) return reply({}, 409);
        report = req.postDataJSON().text;
        return reply({ saved: true });
      }
      if (path.endsWith("/design")) {
        if (!post) return reply({ folders });
        if (req.headers()["content-type"].includes("multipart/form-data")) {
          const body = req.postDataBuffer().toString();
          const target = folders.find((f) =>
            body.includes('name="folder"\r\n\r\n' + f.name + "\r\n"),
          );
          if (
            !target ||
            target.readOnly ||
            !body.includes(`filename="${printFile}"`)
          )
            return reply({}, 422);
          target.files.push({ name: printFile });
        } else {
          const { action, folder, name } = req.postDataJSON();
          if (action === "create")
            folders.push({ name: folder, readOnly: false, files: [] });
          if (action === "removeFolder")
            folders = folders.filter((f) => f.name !== folder);
          if (action === "remove") {
            const target = folders.find((f) => f.name === folder);
            target.files = target.files.filter((file) => file.name !== name);
          }
        }
        return reply({ saved: true });
      }
      if (path.endsWith("/related"))
        return reply({ orders: [{ id: 1, invoice: "INV-1" }] });
      if (path.endsWith("/debts")) {
        if (!post) return reply({ debts, staff: [] });
        const entry = req.postDataJSON();
        debts = entry.remove ? [] : [{ ...entry, key: 51 }];
        return reply({ saved: true, key: 51 });
      }
      return reply({}, 404);
    });
  const localhost = root.replace(erp, "localhost");
  const sessionUrl = "http://localhost/api/usda";
  const count = calls.length;
  await p.route(sessionUrl, (route) => route.abort());
  await p.goto(localhost + "orders/1/invoice");
  const pageStart = Date.now();
  await p.waitForFunction(() => {
    const el = document.querySelector(".workspace-loading tbody .placeholder");
    if (!el) return false;
    const style = getComputedStyle(el);
    return (
      style.animationName === "skeleton-wave" &&
      style.backgroundImage.includes("linear-gradient")
    );
  });
  await p.waitForFunction(() =>
    document.querySelector(".dialog-loading .loading-table"),
  );
  const dialogStart = Date.now();
  assert.ok(Date.now() - pageStart >= 850);
  await p.getByRole("button", { name: /Демо/ }).waitFor();
  await l(".ant-modal").getByText("PA-240").waitFor();
  assert.ok(Date.now() - dialogStart >= 850);
  const amounts = await l(".orders td.sum").allTextContents();
  assert.equal(amounts[0].replace(/\s/g, ""), "179200");
  assert.equal(amounts[1].replace(/\s/g, ""), "1411200");
  assert.ok((await l(".details tfoot").innerText()).includes(amounts[0]));
  await close();
  await l('nav a[href="/engineering"]').click();
  await l(".orders.eng").waitFor();
  for (const section of ["orders", "engineering"]) {
    await p.goto(localhost + section + "?model=1&filters=1");
    await l(".orders").waitFor();
    for (const width of [1160, 1100, 1024, 1008, 980, 768, 718, 700]) {
      await p.setViewportSize({ width, height: 720 });
      if (width <= 1023) {
        const tops = await l(
          ".controls button, .search, .commercial-warning",
        ).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
        assert.equal(new Set(tops).size, 1, section + " на ширине " + width);
      }
      const overflow = await l(".gridview > .scroll").evaluate(
        (el) => el.scrollWidth - el.clientWidth,
      );
      assert.equal(overflow, 0, section + " на ширине " + width);
    }
  }
  await p.setViewportSize({ width: 1280, height: 720 });
  const demoEditor = l(".jodit-wysiwyg[contenteditable=true]");
  await p.goto(localhost + "engineering/1/conditions");
  await click("Создать");
  await demoEditor.fill("Нанести маркировку");
  const demoFile = {
    name: "demo.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("example"),
  };
  await l(".ant-upload input[type=file]").setInputFiles(demoFile);
  await l(".attachment").waitFor();
  await click("Сохранить");
  await demoEditor.waitFor({ state: "detached" });
  await click("Подтвердить для ВЭД");
  await l(".ant-modal .s1").waitFor();
  await p.goto(localhost + "orders/1/conditions");
  await p.getByText("Нанести маркировку").waitFor();
  assert.match(await l(".attachment").getAttribute("href"), /^blob:/);
  await click("Подтверждено. Принято в работу");
  await l(".ant-modal .s2").waitFor();
  await p.reload();
  await l(".ant-modal .s2").waitFor();
  await p.goto(localhost + "orders/1/report");
  await click("Создать");
  await demoEditor.fill("Тестовый отчёт");
  await l(".editor input[type=file]:not([accept])").setInputFiles(demoFile);
  await demoEditor.locator("a").waitFor();
  await click("Сохранить");
  await demoEditor.waitFor({ state: "detached" });
  await p.reload();
  await l(".rich a[download='demo.txt']").waitFor();
  assert.match(await l(".rich a").getAttribute("href"), /base64,ZXhhbXBsZQ==$/);
  await p.goto(localhost + "orders/1/design");
  await p.getByPlaceholder("Название папки").fill("Печать");
  await click("Создать папку");
  await l(".design-folder")
    .filter({ hasText: "Печать" })
    .locator(".folder-heading input[type=file]")
    .setInputFiles(demoFile);
  await l(".folder-upload button.ant-btn-primary").click();
  await click("Печать (1)");
  await p.reload();
  await click("Печать (1)");
  await l(".attachment").waitFor();
  await p.unroute(sessionUrl);
  await p.route(sessionUrl, (route) =>
    route.fulfill({ status: 401, json: {} }),
  );
  await p.goto(localhost + "orders/8/debts");
  await p.getByText("Компенсация за повреждение двух корпусов.").waitFor();
  await l('.ui-card button[title="Редактировать"]').click();
  await click("Погашено");
  await click("Сохранить");
  await l(".debt-list .paid").waitFor();
  await p.reload();
  await l(".debt-list .paid").waitFor();
  await p.goto(localhost + "orders/manuals/memo");
  const editMemo = async () => {
    await click("Редактировать");
    await demoEditor.click();
    await demoEditor.press("Control+a");
    await p.keyboard.insertText("Локальная памятка");
  };
  await editMemo();
  await p.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    };
  });
  await click("Сохранить");
  await p.getByText(/Не удалось сохранить демоданные/).waitFor();
  assert.equal(await demoEditor.innerText(), "Локальная памятка");
  await p.reload();
  await p.getByText(/Сверьте номер инвойса/).waitFor();
  await editMemo();
  await click("Сохранить");
  await demoEditor.waitFor({ state: "detached" });
  await p.reload();
  await p.getByText("Локальная памятка").waitFor();
  assert.equal(calls.length, count);
  await p.unroute(sessionUrl);

  // Hold each startup request so the skeleton can be checked independently.
  const sessionGate = Promise.withResolvers();
  const ordersGate = Promise.withResolvers();
  const ordersUrl = "http://localhost/api/import/data/v2/trade/orders";
  await p.route(sessionUrl, async (route) => {
    await sessionGate.promise;
    await route.fallback();
  });
  await p.route(ordersUrl, async (route) => {
    await ordersGate.promise;
    await route.fallback();
  });
  await p.goto(localhost + "orders");
  await l(".workspace-loading .loading-table tbody").waitFor();
  const layout = () =>
    l("header, .orders-bar, .gridview > .scroll, footer").evaluateAll((els) =>
      els.map((el) => [el.offsetTop, el.offsetHeight]),
    );
  const loadingLayout = await layout();
  assert.equal(loadingLayout.length, 4);
  for (const width of [1280, 718, 320]) {
    await p.setViewportSize({ width, height: 720 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
    );
    await p.screenshot({ path: "test-results/loading-" + width + ".png" });
  }
  await p.setViewportSize({ width: 1280, height: 720 });
  const ordersRequested = p.waitForRequest(ordersUrl);
  sessionGate.resolve();
  await ordersRequested;
  await l(".workspace-loading .ui-pagination").waitFor();
  assert.deepEqual(await layout(), loadingLayout);
  ordersGate.resolve();
  await p.getByText("INV-1", { exact: true }).waitFor();
  await p.unroute(sessionUrl);
  await p.unroute(ordersUrl);
  assert.deepEqual(await layout(), loadingLayout);
  assert.equal(await p.getByRole("button", { name: /Демо/ }).count(), 0);
  for (const [path, selector] of [
    ["1/invoice", ".loading-table"],
    ["1/design", ".loading-folders"],
    ["1/conditions", ".ant-skeleton"],
    ["1/report", ".ant-skeleton"],
    ["1/debts", ".ui-card"],
    ["manuals/memo", ".ant-skeleton"],
  ]) {
    const requestUrl = path.startsWith("manuals/")
      ? new URL(path, ordersUrl).href
      : ordersUrl + "/" + path;
    const gate = Promise.withResolvers();
    await p.route(requestUrl, async (route) => {
      await gate.promise;
      await route.fallback();
    });
    await p.goto(localhost + "orders/" + path);
    await l(".dialog-loading " + selector).waitFor();
    await l(".ant-modal").evaluate(async (modal) => {
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      await Promise.allSettled(
        modal.getAnimations().map((animation) => animation.finished),
      );
    });
    for (const width of [320, 1280]) {
      await p.setViewportSize({ width, height: 720 });
      if (path === "1/invoice" && width === 1280) {
        const loading = await l(".ant-modal-content").boundingBox();
        assert.ok(loading.width <= 840 && loading.height < 450);
      }
      assert.equal(
        await l(".ant-modal .dialog-placeholder").evaluate(
          (el) => el.scrollWidth - el.clientWidth,
        ),
        0,
      );
      if (width === 1280)
        await l(".ant-modal-content").screenshot({
          path: "test-results/loading-" + path.split("/")[1] + ".png",
        });
    }
    gate.resolve();
    await l(".ant-modal .detail-form").waitFor({ state: "attached" });
    if (path === "1/invoice") {
      await p.waitForFunction(() => {
        const el = document.querySelector(".invoice-modal .ant-modal-content");
        return (
          el.offsetWidth > 840 &&
          el.offsetWidth < 1130 &&
          el.offsetHeight > 379 &&
          el.offsetHeight < 688 &&
          el.querySelector(".dialog-loading")?.checkVisibility() &&
          getComputedStyle(el.querySelector(".details")).visibility === "hidden"
        );
      });
    }
    await l(".dialog-loading").waitFor({ state: "detached" });
    await l(".ant-modal .detail-form").waitFor({ state: "visible" });
    await p.unroute(requestUrl);
    await p.setViewportSize({ width: 1280, height: 720 });
  }
  await p.goto(root);
  await l(".orders").waitFor();
  const url = () => new URL(p.url());
  assert.equal(url().pathname, "/orders");
  assert.doesNotMatch(await l("header").innerText(), /Демо/i);
  assert.equal(await l("header").evaluate((el) => el.offsetHeight), 46);
  await l("header").screenshot({ path: "test-results/topmenu.png" });
  await p.getByRole("button", { name: "Меню пользователя" }).hover();
  const logout = p.getByRole("link", { name: "Выйти", exact: true });
  await logout.waitFor();
  assert.equal(await p.getByRole("menuitem").count(), 1);
  assert.equal(await logout.getAttribute("href"), "http://" + erp + "/logout");
  await l(".ui-topmenu-brand").hover();
  await logout.waitFor({ state: "hidden" });
  for (const width of [1920, 1440, 1280, 1024]) {
    await p.setViewportSize({ width, height: 900 });
    assert.equal(await l(".orders-bar h1").isVisible(), width === 1920);
    const tops = await l(
      ".controls button, .search, .commercial-warning",
    ).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
    assert.equal(new Set(tops).size, 1, "Панель заказов на ширине " + width);
  }
  const checks = [];
  for (const width of [1440, 390, 320]) {
    await p.setViewportSize({ width, height: width > 500 ? 900 : 800 });
    for (const eng of [false, true]) {
      await l("nav a").nth(+eng).click();
      await l(eng ? ".orders.eng" : ".orders:not(.eng)").waitFor();
      assert.equal(await l(".commercial-warning").count(), eng ? 0 : 1);
      assert.equal(
        await l("nav [aria-current=page]").getAttribute("href"),
        eng ? "/engineering" : "/orders",
      );
      await p.waitForTimeout(300);
      const name = (eng ? "eng" : "orders") + width;
      await p.screenshot({ path: "test-results/" + name + ".png" });
      const result = await p.evaluate(async () => {
        const $ = (s) => document.querySelector(s),
          box = (el) => el.getBoundingClientRect();
        const scroll = $(".gridview>.scroll");
        const pos = () =>
          ["header", ".ui-pagebar", "thead th"].map((s) => box($(s)).top);
        const before = pos();
        const aligned = () =>
          [...$("thead tr").cells].every(
            (c, i) =>
              Math.abs(box(c).left - box($("tbody tr").cells[i]).left) < 1 &&
              Math.abs(box(c).right - box($("tbody tr").cells[i]).right) < 1,
          );
        const initial = aligned();
        scroll.scrollTo(1200, 450);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const controls = [
          ...document.querySelectorAll(
            "header a,header button,.ui-pagebar button,.search,.commercial-warning,.ant-pagination li",
          ),
        ]
          .map(box)
          .filter((r) => r.width);
        const overlap = controls.some((a, i) =>
          controls
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
            ),
        );
        const ok =
          box(scroll).top === box($(".ui-pagebar")).bottom &&
          initial &&
          aligned() &&
          JSON.stringify(pos()) === JSON.stringify(before);
        const result = [
          box($("thead th")).height,
          box($("tbody tr")).height,
          ok,
          overlap,
          document.documentElement.scrollWidth - innerWidth,
        ];
        scroll.scrollTo(0, 0);
        return result;
      });
      console.log(name, result);
      checks.push(result);
      const filterButton = p.getByRole("button", {
        name: "Фильтры",
        exact: true,
      });
      if (width < 900) {
        for (const button of [
          filterButton,
          p.getByRole("button", { name: "Обозначения", exact: true }),
        ]) {
          await p.mouse.move(0, 0);
          await button.locator("svg").waitFor();
          const label = button.locator(".control-label");
          await label.waitFor({ state: "hidden" });
          await button.hover();
          await label.waitFor();
        }
      }
      await filterButton.click();
      const heading = l(".filter-heading");
      const before = await heading.boundingBox();
      const column = await l(".orders th").first().boundingBox();
      assert.equal(before.y, column.y);
      assert.equal(before.height, column.height);
      if (width > 600) assert.equal(before.x + before.width + 1, column.x);
      await p.screenshot({ path: "test-results/filters-" + name + ".png" });
      await l(".gridview>.scroll").evaluate((el) => el.scrollTo(400, 180));
      assert.deepEqual(await heading.boundingBox(), before);
      await l(".filters .ant-select").first().click();
      await l(".ant-select-item-option").nth(1).click();
      await l(".controls button[aria-expanded=true]").click();
      assert.equal(url().searchParams.get("supplier"), "Supplier");
      await p.getByRole("button", { name: "Фильтры · 1", exact: true }).click();
      await click("Сбросить фильтры");
      await l('button[aria-label="Закрыть фильтры"]').click();
      assert.equal(url().searchParams.has("supplier"), false);
      await l(".gridview>.scroll").evaluate((el) => el.scrollTo(0, 0));
    }
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("ОС по поставщику");
  await l("tr.group").first().waitFor();
  assert.equal(url().searchParams.get("group"), "1");
  await click("ОС по дате");
  assert.doesNotMatch(await l("thead").innerText(), /Сумма|Оплата/);
  assert.equal(await l('button[title*="Задолженности"]').count(), 0);
  await first(".invoice");
  await l(".details").waitFor();
  assert.doesNotMatch(
    await l(".ant-modal").innerText(),
    /Цена|Сумма|USD|EUR|^PL$/m,
  );
  assert.equal(await l(".details .red").count(), 0);
  assert.ok(
    (await l(".details a").first().getAttribute("href")).includes(
      "/engineering/models/42",
    ),
  );
  await close();
  await l(".search input").first().fill("M42");
  await l(".option").first().click();
  await l("footer b").waitFor();
  assert.equal(await l("footer b").innerText(), "M42 · 150 шт.");
  assert.ok(
    calls.some(
      (c) =>
        c.path.endsWith("engineering/models") && c.query.includes("orders=1"),
    ),
  );
  const editor = l(".jodit-wysiwyg[contenteditable=true]");
  const textWidth = (surface) =>
    surface.evaluate((el) => {
      const style = getComputedStyle(el);
      return (
        el.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      );
    });
  async function checkEditorSize(name, previewWidth) {
    const modal = l(".document-modal");
    await editor.first().waitFor();
    await modal.screenshot({
      path: "test-results/edit-" + name + ".png",
      animations: "disabled",
    });
    const area = await textWidth(editor.first());
    const box = await modal.boundingBox();
    const { width, height } = p.viewportSize();
    assert.ok(area >= previewWidth, name + ": " + area + " < " + previewWidth);
    assert.ok(
      box.width <= width && box.height <= height && box.height >= height * 0.9,
    );
    const save = await modal.locator(".end button").last().boundingBox();
    assert.ok(save.y > 0 && save.y + save.height <= height);
    assert.ok(
      await modal
        .locator(".stack")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.scrollHeight <= el.clientHeight,
        ),
    );
  }
  await l(".orders .badge").nth(1).click();
  const conditionsBody = l(".conditions-body");
  await conditionsBody.locator("table").waitFor();
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await conditionsBody.evaluate((el) => el.scrollTo(0, 0));
    await p.screenshot({
      path: "test-results/conditions-" + width + ".png",
      animations: "disabled",
    });
    const popup = await l(".conditions-modal").boundingBox();
    assert.ok(popup.width <= width);
    if (width === 1440) assert.ok(popup.width > 1090);
    const buttons = l(".conditions-modal .end button");
    const positions = () =>
      buttons.evaluateAll((items) =>
        items.map((el) => el.getBoundingClientRect().bottom),
      );
    const before = await positions();
    assert.equal(before.length, 2);
    assert.ok(before.every((y) => y > 0 && y <= height));
    const attachment = l(".conditions-modal .attachment");
    const fileBox = await attachment.boundingBox();
    const moved = await conditionsBody.evaluate((el) => {
      el.scrollTo(el.scrollWidth, el.scrollHeight);
      return { x: el.scrollLeft, y: el.scrollTop };
    });
    assert.ok(moved.y > 0);
    assert.equal(moved.x > 0, width === 1024);
    assert.deepEqual(await positions(), before);
    assert.deepEqual(await attachment.boundingBox(), fileBox);
  }
  await click("Редактировать");
  await editor.waitFor();
  for (const name of ["Заменить файл", "Сохранить", "Отмена"]) {
    const rect = await p
      .getByRole("button", { name, exact: true })
      .boundingBox();
    assert.ok(rect.y > 0 && rect.y + rect.height <= 640);
  }
  await click("Отмена");
  await close();
  await p.setViewportSize({ width: 1440, height: 900 });
  await first(".badge");
  const conditionWidth = await textWidth(l(".conditions-body > .rich"));
  await click("Редактировать");
  await checkEditorSize("conditions", conditionWidth);
  const tool = (name) =>
    l('.jodit-toolbar__box [data-ref="' + name + '"] button').first();
  await editor.press("Control+a");
  await tool("bold").click();
  await editor.locator("strong").waitFor();
  await tool("undo").click();
  await editor.locator("strong").waitFor({ state: "detached" });
  await tool("redo").click();
  await editor.locator("strong").waitFor();
  await editor.press("Control+a");
  await tool("fontsize").click();
  await click("20px");
  await tool("font").click();
  await click("Georgia");
  await tool("left").click();
  await l('.jodit-popup [data-ref="center"] button').click();
  await editor.locator('[style*="20px"]').waitFor();
  await click("Сохранить");
  await editor.waitFor({ state: "detached" });
  assert.match(conditions, /<strong[ >]/);
  assert.match(conditions, /font-size:\s*20px/);
  assert.match(conditions, /font-family:\s*Georgia/);
  assert.match(conditions, /text-align:\s*center/);
  await click("Подтвердить для ВЭД");
  await l(".ant-modal .s1").waitFor();
  await p.getByText(/^Подтверждено инженером · 03\.03\.(?:20)?26/).waitFor();
  await close();
  assert.match(
    await l(".orders .approval").first().getAttribute("title"),
    /^03\.03\.(?:20)?26/,
  );
  await first("button[title^='Дизайн']");
  await click("Общая (1) · Только просмотр");
  await l(".attachment").waitFor();
  assert.equal(
    await l(".design-folder:has(.attachment) .ant-upload").count(),
    0,
  );
  assert.match(
    await l(".file a[title=Скачать]").getAttribute("href"),
    /name=box.pdf&download=1/,
  );
  const folder = (name) => l(".design-folder").filter({ hasText: name });
  const toggle = async (name) => {
    const target = folder(name);
    await target.locator(".folder-toggle").click();
    const closed = await target
      .locator(".folder-panel")
      .evaluate(async (el) => {
        await Promise.all(
          el.getAnimations().map((animation) => animation.finished),
        );
        return el.inert;
      });
    if (closed)
      await target.locator(".folder-contents").waitFor({ state: "detached" });
  };
  await toggle("Упаковка");
  assert.equal(await l(".folder-toggle[aria-expanded=true]").count(), 2);
  assert.equal(await l(".file").count(), 2);
  assert.equal(await folder("Общая").locator("[title=Удалить]").count(), 0);
  await toggle("Общая");
  assert.equal(await l(".file .attachment").innerText(), "label.pdf");
  await p.getByPlaceholder("Название папки").fill("Печать");
  await click("Создать папку");
  const printFolder = folder("Печать");
  await printFolder.getByText("В папке нет файлов").waitFor();
  await toggle("Печать");
  const chooseButton = printFolder.getByRole("button", {
    name: "Выбрать файлы для папки «Печать»",
  });
  const removeButton = printFolder.locator(
    '.folder-heading button[title="Удалить"]',
  );
  const chooseBox = await chooseButton.boundingBox();
  const removeBox = await removeButton.boundingBox();
  assert.equal(chooseBox.y, removeBox.y);
  assert.ok(chooseBox.x < removeBox.x);
  const chooserPromise = p.waitForEvent("filechooser");
  await chooseButton.click();
  const chooser = await chooserPromise;
  await chooser.setFiles(
    [printFile, "new.pdf"].map((name) => ({
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from("test"),
    })),
  );
  const uploadButton = await printFolder
    .getByRole("button", { name: "Загрузить (2)" })
    .boundingBox();
  const pendingFiles = printFolder.locator(".folder-upload .file");
  const lastPending = await pendingFiles.last().boundingBox();
  assert.ok(uploadButton.y >= lastPending.y + lastPending.height);
  await pendingFiles.last().locator("button").click();
  await printFolder.getByText("Загрузить (1)").waitFor();
  await toggle("Печать");
  assert.equal(await printFolder.locator(".folder-upload").count(), 0);
  await toggle("Печать");
  await printFolder.getByText("Загрузить (1)").click();
  await printFolder.locator(".attachment").waitFor();
  await printFolder.locator(".folder-upload").waitFor({ state: "detached" });
  assert.equal(
    await printFolder.getByText(printFile, { exact: true }).count(),
    1,
  );
  assert.equal(
    await folder("Упаковка").locator(".attachment").innerText(),
    "label.pdf",
  );
  await printFolder.locator('input[type="file"]').setInputFiles(demoFile);
  const checkFileLayout = async () => {
    const plus = await chooseButton.locator("svg").boundingBox();
    const download = await printFolder
      .locator("a[title=Скачать] svg")
      .boundingBox();
    assert.equal(plus.x + plus.width / 2, download.x + download.width / 2);
    const saved = await printFolder
      .locator(".folder-contents > .file")
      .boundingBox();
    const pending = await pendingFiles.boundingBox();
    const title = await printFolder
      .locator(".folder-toggle > span")
      .boundingBox();
    const icon = await printFolder
      .locator(".folder-toggle > svg")
      .last()
      .boundingBox();
    const branch = await printFolder
      .locator(".file")
      .first()
      .evaluate((el) => {
        const style = getComputedStyle(el, "::before");
        const rect = el.getBoundingClientRect();
        return {
          x: rect.x + parseFloat(style.left),
          y: rect.y + el.clientTop + parseFloat(style.top),
        };
      });
    assert.equal(saved.x, title.x);
    assert.equal(pending.x, title.x);
    assert.equal(branch.x, icon.x + icon.width / 2);
    assert.equal(branch.y, saved.y);
    const submit = await printFolder.getByText("Загрузить (1)").boundingBox();
    assert.ok(pending.y >= saved.y + saved.height);
    assert.ok(submit.y >= pending.y + pending.height);
  };
  await checkFileLayout();
  await p.screenshot({ path: "test-results/design-expanded.png" });
  await p.setViewportSize({ width: 320, height: 800 });
  await checkFileLayout();
  await p.screenshot({ path: "test-results/design-mobile.png" });
  assert.equal(
    await l(".stack").evaluate((el) => el.scrollWidth - el.clientWidth),
    0,
  );
  await p.setViewportSize({ width: 1440, height: 900 });
  await pendingFiles.locator("button").click();
  await printFolder.locator('.file button[title="Удалить"]').click();
  await l(".ant-popconfirm .ant-btn-primary").click();
  await printFolder.getByText("В папке нет файлов").waitFor();
  await removeButton.click();
  await l(".ant-popconfirm .ant-btn-primary").click();
  await printFolder.waitFor({ state: "detached" });
  assert.equal(await l(".folder-toggle[aria-expanded=true]").count(), 1);
  for (const width of [1440, 320]) {
    await p.setViewportSize({ width, height: width === 320 ? 640 : 900 });
    const layout = () =>
      l(".design-modal").evaluate((modal) =>
        [".ant-modal-content", ".ant-modal-title", ".expand"].map(
          (selector) => {
            const { top, height } = modal
              .querySelector(selector)
              .getBoundingClientRect();
            return [top, height];
          },
        ),
      );
    const before = await layout();
    const foldersPanel = l(".design-folders");
    const panelWidth = await foldersPanel.evaluate((el) => el.clientWidth);
    const scrollFolders = () =>
      foldersPanel.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop;
      });
    assert.equal(
      await foldersPanel.evaluate((el) => getComputedStyle(el).overflowY),
      "scroll",
    );
    assert.equal(await scrollFolders(), 0);
    await toggle("Архив");
    assert.ok((await scrollFolders()) > 0);
    assert.equal(
      await foldersPanel.evaluate((el) => el.clientWidth),
      panelWidth,
    );
    assert.deepEqual(await layout(), before);
    assert.equal(
      await l(".design-modal .stack").evaluate(
        (el) => el.scrollHeight - el.clientHeight,
      ),
      0,
    );
    await toggle("Архив");
    assert.equal(await scrollFolders(), 0);
    assert.deepEqual(await layout(), before);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await close();
  await click("Заказы");
  await l(".orders:not(.eng)").waitFor();
  const modelSearch = p.getByPlaceholder("Модель в заказах");
  const quantityColumn = p.getByRole("columnheader", { name: "Кол-во" });
  assert.equal(await quantityColumn.count(), 0);
  await modelSearch.pressSequentially("M-123-456-TEST");
  assert.equal(await modelSearch.inputValue(), "M-123-456-TEST");
  assert.equal(url().searchParams.get("q"), "M-123-456-TEST");
  await modelSearch.fill("M42");
  await l(".option").first().waitFor();
  assert.equal(await quantityColumn.count(), 0);
  await l(".option").first().click();
  await quantityColumn.waitFor();
  assert.equal(await l(".orders tbody td").first().innerText(), "5");
  assert.equal(url().searchParams.get("model"), "42");
  const modelOnly = l(".search").getByRole("button", {
    name: "Только заказы с этой моделью",
  });
  assert.equal(await modelOnly.getAttribute("aria-pressed"), "false");
  assert.equal(
    await l(".orders tbody tr").nth(1).locator("td").first().innerText(),
    "0",
  );
  await modelOnly.click();
  await p.waitForURL((u) => u.searchParams.get("modelOnly") === "1");
  assert.equal(await l(".orders .invoice").count(), 30);
  assert.equal(await l("footer b").innerText(), "M42 · 150 шт.");
  await p.reload();
  await modelOnly.waitFor();
  assert.equal(await modelOnly.getAttribute("aria-pressed"), "true");
  await click("Фильтры · 1");
  await click("Сбросить фильтры");
  assert.equal(await modelOnly.getAttribute("aria-pressed"), "false");
  assert.equal(await l(".orders .invoice").count(), 50);
  await click("Фильтры");
  await modelOnly.click();
  await modelSearch.fill("");
  assert.equal(url().searchParams.has("modelOnly"), false);
  await quantityColumn.waitFor({ state: "detached" });
  assert.equal(url().searchParams.has("model"), false);
  assert.equal(await l(".orders thead th").first().innerText(), "Дата заказа");
  const amountsSwitch = p.getByRole("switch", {
    name: /Коммерческая информация/,
  });
  assert.ok(await amountsSwitch.isChecked());
  await amountsSwitch.click();
  assert.equal(await l(".orders td.sum").count(), 0);
  assert.ok(await l(".orders td.payments").count());
  await first(".invoice");
  await l(".details").waitFor();
  assert.doesNotMatch(await l(".ant-modal").innerText(), /Цена|Сумма/);
  await close();
  assert.equal(await amountsSwitch.isChecked(), false);
  await amountsSwitch.click();
  await l(".orders td.sum").first().waitFor();
  await first(".invoice");
  await l(".details").waitFor();
  assert.match(await l(".ant-modal").innerText(), /Сумма/);
  await l(".invoice-modal").evaluate(async (modal) => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    await Promise.allSettled(modal.getAnimations().map((a) => a.finished));
  });
  for (const name of ["stock", "pl", "pivot"])
    assert.equal(
      await l('.ant-modal a[href$="/orders/1/' + name + '"]').count(),
      1,
    );
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await l(".invoice-summary tr")
      .nth(width === 320 ? 7 : width === 768 ? 3 : 1)
      .waitFor();
    const modal = l(".invoice-modal");
    const layout = () =>
      modal.evaluate((el) => {
        const box = (selector) =>
          el.querySelector(selector).getBoundingClientRect();
        const heads = [...el.querySelectorAll("thead th")];
        const aligned = heads.every((head, i) =>
          [".details tbody", ".details tfoot"].every((section) => {
            const cell = box(section + " td:nth-child(" + (i + 1) + ")");
            const th = head.getBoundingClientRect();
            return (
              Math.abs(cell.left - th.left) < 1 &&
              Math.abs(cell.right - th.right) < 1
            );
          }),
        );
        return {
          aligned,
          top: [
            ".ant-modal-title",
            ".invoice-summary",
            "thead th",
            "tfoot td",
            ".end",
          ].map((selector) => box(selector).top),
          space: box("tfoot td").top - box("thead th").bottom,
        };
      });
    const scroll = modal.locator(".scroll");
    if (width === 1440) {
      assert.ok(await modal.evaluate((el) => el.offsetWidth > 1130));
      assert.equal(
        await modal
          .locator(".ant-modal-content")
          .evaluate((el) => el.offsetHeight),
        height - 32,
      );
      assert.ok(
        await scroll.evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    }
    await scroll.evaluate((el) => el.scrollTo(0, 0));
    await modal.screenshot({ path: "test-results/invoice-" + width + ".png" });
    const before = await layout();
    assert.ok(before.aligned && before.space >= 31, JSON.stringify(before));
    const moved = await scroll.evaluate((el) => {
      el.scrollTo(el.scrollWidth, el.scrollHeight);
      return el.scrollTop;
    });
    assert.ok(moved > 0);
    const after = await layout();
    assert.ok(after.aligned);
    // At the scroll limit Chrome rounds the sticky offset to a CSS pixel.
    assert.ok(after.top.every((y, i) => Math.abs(y - before.top[i]) < 1));
    assert.equal(
      await modal
        .locator(".stack")
        .evaluate((el) => el.scrollHeight - el.clientHeight),
      0,
    );
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await close();
  await l("nav button").hover();
  await click("Памятка для ВЭД");
  await l(".rich").waitFor();
  assert.equal(await l(".ant-modal .ant-btn").count(), 0);
  await close();
  await first(".badge");
  await click("Подтверждено. Принято в работу");
  await l(".ant-modal .s2").waitFor();
  await close();
  await p.reload();
  await l(".orders .badge.s2").first().waitFor();
  await first('button[title^="Задолженности"]');
  await click("Добавить запись");
  async function checkDebtHeader() {
    const positions = await l(
      ".formgrid :is(.ant-select, .ant-input-number, .ant-checkbox-wrapper)",
    ).evaluateAll((fields) => fields.map((el) => el.offsetTop));
    assert.equal(new Set(positions).size, 1);
  }
  await checkDebtHeader();
  const currency = l(".formgrid .ant-select").nth(1);
  await currency.click();
  await click("EUR");
  await l(".formgrid .ant-input-number").waitFor();
  await checkDebtHeader();
  await currency.click();
  await click("Долг не определён");
  await editor.first().fill("Проверка брака");
  await editor.last().fill("Возврат");
  assert.ok(
    await l('.editor button[aria-label="Изображение"]').first().isDisabled(),
  );
  await click("Сохранить и добавить вложения");
  await p
    .getByText("Сохранить и добавить вложения")
    .waitFor({ state: "detached" });
  assert.equal(debts[0].amount, null);
  assert.equal(debts[0].description, "<p>Проверка брака</p>");
  assert.equal(debts[0].payment, "<p>Возврат</p>");
  await editor.last().press("End");
  await l(".editor input[type=file]:not([accept])")
    .last()
    .setInputFiles({
      name: "act.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("test"),
    });
  await editor.last().locator("a").waitFor();
  await click("Погашено");
  await editor.last().press("Control+End");
  await p.keyboard.type(" XYZ");
  await click("Сохранить");
  await l(".ui-card .paid").waitFor();
  const debtWidth = await textWidth(l(".debt-list .rich").first());
  await l('.ui-card button[title="Редактировать"]').click();
  await checkEditorSize("debt", debtWidth);
  await click("Отмена");
  await l('.ui-card button[title="Удалить"]').click();
  await l(".ant-popconfirm .ant-btn-primary").click();
  await p.getByText(/По этому инвойсу нет/).waitFor();
  const writes = calls
    .filter((c) => c.post && c.path.endsWith("/debts"))
    .map((c) => JSON.parse(c.body));
  assert.equal(writes.length, 3);
  assert.equal(writes[1].key, 51);
  assert.equal(writes[1].paid, true);
  assert.match(writes[1].payment, /XYZ/);
  assert.match(
    writes[1].payment,
    /href="\/api\/import\/data\/v2\/assets\/debts\/51\/act.pdf"/,
  );
  assert.deepEqual(writes[2], { key: 51, remove: true });
  await close();
  debts = [
    {
      id: 1,
      key: 52,
      currency: "EUR",
      amount: 150,
      paid: false,
      description:
        '<table style="width:1090px"><tr><td>Брак</td></tr></table>' +
        "<p>Повреждение корпуса</p>".repeat(80),
      payment: "<p>Возврат</p>",
    },
  ];
  await first('button[title^="Задолженности"]');
  const debtModal = l(".debts-modal");
  await l(".debt-list table").waitFor();
  async function checkDebtActions(selector, buttons, count) {
    const body = l(selector);
    await body.evaluate((el) => (el.scrollTop = 2));
    const positions = () =>
      buttons.evaluateAll((items) =>
        items.map((el) => {
          const { x, y, right, bottom } = el.getBoundingClientRect();
          return { x, y, right, bottom };
        }),
      );
    const before = await positions();
    assert.equal(before.length, count);
    const { width, height } = p.viewportSize();
    assert.ok(
      before.every(
        ({ x, y, right, bottom }) =>
          x >= 0 && y >= 0 && right <= width && bottom <= height,
      ),
    );
    assert.ok(
      await body.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return el.scrollTop > 2;
      }),
    );
    assert.deepEqual(await positions(), before);
  }
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await l(".debt-list").evaluate((el) => (el.scrollTop = 0));
    await debtModal.screenshot({
      path: "test-results/debts-" + width + ".png",
      animations: "disabled",
    });
    const popup = await debtModal.boundingBox();
    assert.ok(popup.width <= width);
    if (width === 1440) assert.ok(popup.width > 1090);
    assert.equal(
      await l(".debt-list .rich")
        .first()
        .evaluate((el) => el.scrollWidth > el.clientWidth),
      width === 1024,
    );
    await checkDebtActions(
      ".debt-list",
      debtModal.locator(".detail-form button"),
      3,
    );
    const wideDebt = await textWidth(l(".debt-list .rich").first());
    await l('.ui-card button[title="Редактировать"]').click();
    await checkEditorSize("debt-" + width, wideDebt);
    await checkDebtActions(".debt-fields", debtModal.locator(".end button"), 2);
    await click("Отмена");
  }
  await click("Добавить запись");
  await editor.first().waitFor();
  await checkDebtActions(".debt-fields", debtModal.locator(".end button"), 3);
  await close();
  debts = [];
  await p.setViewportSize({ width: 1440, height: 900 });
  await first("td:last-child button");
  await click("Создать");
  validation = true;
  await editor.fill("Черновик");
  await click("Сохранить");
  await p.getByText("Проверьте текст").waitFor();
  assert.equal(await editor.innerText(), "Черновик");
  conflict = true;
  await click("Сохранить");
  await click("Создать");
  await editor.fill("Проверка");
  await l('.editor input[accept*="image/png"]').setInputFiles({
    name: "image.png",
    mimeType: "image/png",
    buffer: Buffer.from("img"),
  });
  await editor.locator("img[src]").waitFor();
  conflict = false;
  failRefresh = true;
  await click("Сохранить");
  await click("Обновить без повторной отправки");
  await l(".rich img").waitFor();
  assert.match(
    report,
    /src="\/api\/import\/data\/v2\/assets\/report\/1\/image.png"/,
  );
  assert.equal(
    calls.filter((c) => c.path.endsWith("/report") && c.post).length,
    3,
  );
  await close();

  report = "<p>Проверка длинного отчёта</p>".repeat(100);
  await first("td:last-child button");
  const reportBody = l(".report-modal .detail-form > .rich");
  const editReport = p.getByRole("button", {
    name: "Редактировать",
    exact: true,
  });
  await reportBody.waitFor();
  for (const [width, height] of [
    [1440, 900],
    [320, 640],
  ]) {
    await p.setViewportSize({ width, height });
    await reportBody.evaluate((el) => (el.scrollTop = 0));
    await p.screenshot({
      path: "test-results/report-" + width + ".png",
      animations: "disabled",
    });
    const button = await editReport.boundingBox();
    const body = await reportBody.boundingBox();
    assert.ok(
      button.y >= body.y + body.height && button.y + button.height <= height,
    );
    const moved = await reportBody.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    assert.ok(moved > 0);
    assert.deepEqual(await editReport.boundingBox(), button);
    const reportWidth = await textWidth(reportBody);
    await editReport.click();
    await checkEditorSize("report-" + width, reportWidth);
    if (width === 1440)
      assert.ok((await editor.boundingBox()).height > height * 0.7);
    await click("Отмена");
  }
  await close();
  await p.setViewportSize({ width: 1440, height: 900 });

  report =
    '<table style="width:1090px"><tr><td>Груз</td></tr></table>' + report;
  await first("td:last-child button");
  await reportBody.locator("table").waitFor();
  for (const width of [1440, 1024, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    const layout = await reportBody.evaluate((el) => ({
      modalWidth: el.closest(".report-modal").offsetWidth,
      overflow: el.scrollWidth > el.clientWidth,
      outerOverflow:
        el.closest(".stack").scrollWidth > el.closest(".stack").clientWidth,
    }));
    assert.ok(layout.modalWidth > 840 && layout.modalWidth <= width);
    assert.equal(layout.outerOverflow, false);
    assert.equal(layout.overflow, width === 1024);
    if (layout.overflow) assert.equal(layout.modalWidth, width - 16);
  }
  await close();

  // Пример разметки старого редактора со стилями Word и размерами из HTML.
  const legacyReport = `<style>
  p.MsoNormal { margin: 0; line-height: 18px; font-family: Calibri; letter-spacing: 1.5px; }
  .label { font-size: 10px; font-weight: bold; font-style: italic; }
  .unsafe { position: fixed; background-image: url(invalid); }
</style>
<div align="center" style="width:712px;max-width:100%;padding-top:8px"><p class="MsoNormal unsafe" style="font-size: 14px; mso-style-name: Normal"><b>PROTOCOL / ПРОТОКОЛ №1-2026 от 01.01.2026</b></p>
<p class="MsoNormal"><span style="font-size:13px;letter-spacing:1.75px">incoming control of received consignment (order) /</span></p>
<p class="MsoNormal">входного контроля поступившей партии (заказа) оборудования</p></div>
<p class="MsoNormal" style="margin-top:32px;font-size:12px"><strong><em>Basic information / Общая информация по заказу</em></strong></p>
<table width="712" cellspacing="0" cellpadding="0" border="1" style="table-layout:fixed;border-collapse:collapse;font-family:Calibri;font-size:10px">
<colgroup><col width="51%"><col style="width:49%"></colgroup>
<tr><td valign="top" bgcolor="#f1f1f1" style="border:1px solid black;padding:0 5pt"><p class="MsoNormal label">Order number / Номер заказа</p></td>
<td style="padding-left:6px;vertical-align:middle"><p class="MsoNormal label">RH-A</p></td></tr>
<tr><td style="padding:0 5pt"><p class="MsoNormal label">Invoice number / Номер инвойса</p></td>
<td style="padding-left:6px"><p class="MsoNormal label">INV-001</p></td></tr>
<tr><td colspan="2" align="center" style="height:25px;vertical-align:middle"><span style="font-family:'Times New Roman';font-size:11pt;letter-spacing:1px">Дата получения</span></td></tr>
</table>`;
  report = legacyReport;
  await first("td:last-child button");
  const reportLayout = async (target) => {
    await target.locator("table").waitFor();
    return target.evaluate((root) => {
      const table = root.querySelector("table");
      const cell = table.rows[0].cells[0];
      const label = getComputedStyle(cell.querySelector("p"));
      const style = getComputedStyle(cell);
      const title = getComputedStyle(root.querySelector("p"));
      const wrapper = getComputedStyle(root.querySelector("p").parentElement);
      return {
        wrapper: [wrapper.width, wrapper.paddingTop],
        title: [
          title.textAlign,
          title.letterSpacing,
          title.fontFamily,
          title.position,
        ],
        subtitle: getComputedStyle(root.querySelector("p span")).letterSpacing,
        table: [table.offsetWidth, getComputedStyle(table).tableLayout],
        columns: [...table.querySelectorAll("col")].map(
          (col) => col.style.width,
        ),
        rows: [...table.rows].map((row) => row.offsetHeight),
        cell: [
          style.backgroundColor,
          style.verticalAlign,
          style.paddingLeft,
          style.borderTop,
        ],
        label: [label.fontSize, label.lineHeight, label.letterSpacing],
        merged: table.rows[2].cells[0].colSpan,
      };
    });
  };
  const legacyLayout = await reportLayout(reportBody);
  assert.deepEqual(legacyLayout.wrapper, ["712px", "8px"]);
  assert.deepEqual(legacyLayout.title, [
    "center",
    "1.5px",
    "Calibri",
    "static",
  ]);
  assert.equal(legacyLayout.subtitle, "1.75px");
  assert.deepEqual(legacyLayout.table, [712, "fixed"]);
  assert.deepEqual(legacyLayout.columns, ["51%", "49%"]);
  assert.ok(legacyLayout.rows[0] <= 20);
  assert.deepEqual(legacyLayout.label, ["10px", "18px", "1.5px"]);
  assert.equal(legacyLayout.merged, 2);
  assert.equal(legacyLayout.cell[0], "rgb(241, 241, 241)");
  await editReport.click();
  assert.deepEqual(await reportLayout(editor), legacyLayout);
  await editor.getByText("RH-A").click();
  await p.keyboard.press("End");
  await p.keyboard.type("X");
  await click("Сохранить");
  await reportBody.getByText("RH-AX").waitFor();
  assert.doesNotMatch(report, /<style|position:|url\(|mso-style-name/i);
  assert.deepEqual(await reportLayout(reportBody), legacyLayout);
  await reportBody.screenshot({ path: "test-results/legacy-report.png" });
  await editReport.click();
  assert.deepEqual(await reportLayout(editor), legacyLayout);
  await editor.press("Control+a");
  await editor.evaluate((surface, html) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/html", html);
    surface.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, legacyReport);
  await editor.getByText("RH-A", { exact: true }).waitFor();
  assert.deepEqual(await reportLayout(editor), legacyLayout);
  await click("Отмена");
  await reportBody.getByText("RH-AX").waitFor();
  await editReport.click();
  await editor.press("Control+a");
  await editor.evaluate((el) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData(
      "text/html",
      `<html xmlns:w="urn:schemas-microsoft-com:office:word">
      <head><style>.xl65{background-color:#eeeeee} p.MsoListParagraph{margin:0}</style></head>
      <body><p class="MsoNormal" align="center" onclick="bad()">Протокол<o:p></o:p></p>
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span>Первый</p>
      <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2. </span>Второй</p>
      <p style="mso-list:l1 level1 lfo2">3. Напечатанный номер</p>
      <table><tr><td class="xl65" colspan="2">Груз</td></tr></table></body></html>`,
    );
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  assert.deepEqual(await editor.locator("ol li").allTextContents(), [
    "Первый",
    "Второй",
  ]);
  assert.equal(await editor.locator("[onclick], style").count(), 0);
  assert.equal(await editor.locator("ul").count(), 0);
  await editor.getByText("3. Напечатанный номер").waitFor();
  assert.equal(await editor.locator("td").getAttribute("colspan"), "2");
  assert.equal(
    await editor
      .locator("td")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(238, 238, 238)",
  );
  await click("Сохранить");
  await reportBody.getByText("Груз").waitFor();
  await editReport.click();
  assert.deepEqual(await editor.locator("ol li").allTextContents(), [
    "Первый",
    "Второй",
  ]);
  assert.equal(await editor.locator("td").getAttribute("colspan"), "2");
  await click("Отмена");
  await close();

  await p.goto(root + "orders/manuals/memoDI");
  const manualModal = l(".manual-modal");
  const manualWidths = new Map();
  for (const editing of [false, true]) {
    if (editing) await click("Редактировать");
    const surface = editing
      ? editor
      : manualModal.locator(".detail-form > .rich");
    await surface.locator("table").waitFor();
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [320, 640],
    ]) {
      await p.setViewportSize({ width, height });
      await surface.evaluate((el) => el.scrollTo(0, 0));
      await manualModal.screenshot({
        path:
          "test-results/manual-" + (editing ? "edit-" : "") + width + ".png",
        animations: "disabled",
      });
      const bounds = await manualModal.boundingBox();
      assert.ok(bounds.width <= width);
      if (editing)
        assert.ok((await textWidth(surface)) >= manualWidths.get(width));
      else manualWidths.set(width, await textWidth(surface));
      if (width === 1440) assert.ok(bounds.width > 1090);
      const buttons = manualModal.locator(
        ".end button, .ant-upload button, .jodit-toolbar__box",
      );
      const positions = () =>
        buttons.evaluateAll((els) =>
          els.map((el) => {
            const { top, bottom } = el.getBoundingClientRect();
            return [top, bottom];
          }),
        );
      const before = await positions();
      assert.equal(before.length, editing ? 4 : 1);
      assert.ok(before.every(([top, bottom]) => top >= 0 && bottom <= height));
      const moved = await surface.evaluate((el) => {
        el.scrollTo(el.scrollWidth, el.scrollHeight);
        return { x: el.scrollLeft, y: el.scrollTop };
      });
      assert.ok(moved.y > 0);
      assert.equal(moved.x > 0, width === 1024);
      assert.deepEqual(await positions(), before);
      await p.setViewportSize({ width: 1440, height: 900 });
    }
  }
  await click("Отмена");
  await close();

  await p.route(
    "**/api/import/data/v2/engineering/manuals/conditions",
    (route) => route.fulfill({ status: 404, json: {} }),
    { times: 1 },
  );
  await p.goto(root + "engineering/manuals/conditions");
  await p.getByText("Памятка ещё не добавлена в ERP.").waitFor();
  await click("Повторить");
  const manualWidth = await textWidth(
    manualModal.locator(".detail-form > .rich"),
  );
  await click("Редактировать");
  await checkEditorSize("manual", manualWidth);
  await editor.locator("table td").waitFor();
  await editor.press("Control+End");
  await p.keyboard.type("!");
  await p.screenshot({ path: "test-results/jodit-manual.png" });
  await click("Сохранить");
  await editor.waitFor({ state: "detached" });
  assert.match(manual, /font-size:\s*18px/);
  assert.match(manual, /font-family:\s*Arial/);
  assert.match(manual, /text-align:\s*center/);
  assert.match(manual, /<table/);
  assert.match(manual, /href="\/files\/import\/plan.pdf"/);
  await click("Редактировать");
  await l('.ant-upload input[accept=".html,.htm"]').setInputFiles({
    name: "manual.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      '<h2>Проверка инструкции</h2><p onclick="bad()">Текст</p><script>bad()</script>',
    ),
  });
  await editor.locator("h2").waitFor();
  await editor.getByText("Текст", { exact: true }).click();
  await editor.press("Control+End");
  await editor.evaluate((surface) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/html", '<em onclick="bad()">Вставка</em>');
    surface.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await editor.locator("em").waitFor();
  await editor.evaluate((surface) => {
    const clipboardData = new DataTransfer();
    clipboardData.items.add(
      new File(["test"], "paste.png", { type: "image/png" }),
    );
    surface.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await editor.locator("img[src]").waitFor();
  await p.setViewportSize({ width: 320, height: 700 });
  await p.screenshot({ path: "test-results/jodit-mobile.png" });
  assert.equal(
    await l(".jodit-toolbar__box").evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    ),
    0,
  );
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("Сохранить");
  await editor.waitFor({ state: "detached" });
  assert.match(manual, /<h2>Проверка инструкции<\/h2>/);
  assert.match(manual, /<em>Вставка<\/em>/);
  assert.match(
    manual,
    /src="\/api\/import\/data\/v2\/assets\/manual-conditions\/0\/image.png"/,
  );
  assert.doesNotMatch(manual, /onclick|script|bad\(/);

  // Restore a copied URL, then navigate inside the same filtered list.
  const query = new URLSearchParams({
    filters: "1",
    supplier: "Supplier",
    status: "Принято в работу",
    model: "42",
    q: "M42",
    catalog: "Образец & +",
    sort: "asc",
    page: "2",
    size: "25",
  });
  await p.goto(root + "orders?" + query);
  await l(".orders .invoice").first().waitFor();
  assert.equal(await l(".orders .invoice").first().innerText(), "INV-26");
  assert.equal(await l(".orders .invoice").count(), 25);
  assert.equal(await modelSearch.inputValue(), "M42");
  assert.equal(
    await p.getByPlaceholder("Поиск по каталогу").inputValue(),
    query.get("catalog"),
  );
  assert.match(await l(".filters").innerText(), /Принято в работу/);
  assert.equal(await l(".orders tbody td").first().innerText(), "0");
  await first(".invoice");
  await l(".details").waitFor();
  assert.equal(url().pathname, "/orders/26/invoice");
  assert.equal(url().search, "?" + query);
  await p.reload();
  await l(".details").waitFor();
  await p.goBack();
  await l(".ant-modal").waitFor({ state: "detached" });
  assert.equal(url().pathname, "/orders");
  assert.equal(url().search, "?" + query);
  await p.goForward();
  await l(".details").waitFor();
  await close();
  await l(".orders .sort").click();
  await p.waitForURL((u) => !u.searchParams.has("sort"));
  assert.equal(url().searchParams.has("page"), false);
  await l(".ant-pagination-item-2").click();
  await p.waitForURL((u) => u.searchParams.get("page") === "2");
  await click("Сбросить фильтры");
  await p.waitForURL((u) => !u.searchParams.has("status"));
  assert.equal(url().searchParams.has("supplier"), false);
  await p.goBack();
  await p.getByText("Фильтры · 2").waitFor();
  assert.equal(url().searchParams.get("status"), query.get("status"));
  await p.goto(root + "engineering/1/design?group=1");
  await l(".design-folders").waitFor();
  await close();
  assert.equal(p.url(), root + "engineering?group=1");
  await l("tr.group").first().waitFor();
  await p.goto(root + "#model/42/trade");
  await l(".property h1").waitFor();
  assert.equal(url().pathname, "/orders/models/42");
  acls = [120];
  await p.goto(root + "orders/1/debts");
  await l(".orders.eng").waitFor();
  assert.equal(url().pathname, "/engineering");
  assert.equal(await l(".ant-modal").count(), 0);
  assert.equal(await l("nav a").count(), 1);
  for (const [permissions, home, tabs] of [
    [[98], "/orders", ["Заказы"]],
    [[120], "/engineering", ["Особые условия"]],
    [["127"], "/engineering", ["Особые условия"]],
    [[120, 127], "/engineering", ["Особые условия"]],
    [[120, 98], "/orders", ["Заказы", "Особые условия"]],
    [[127, "98"], "/orders", ["Заказы"]],
  ]) {
    acls = permissions;
    await p.goto(localhost);
    await l(".orders").waitFor();
    assert.equal(url().pathname, home);
    assert.deepEqual(await l("nav a").allInnerTexts(), tabs);
    assert.equal(await p.title(), "ВЭД · " + tabs[0]);
  }
  acls = [98, 127];
  for (const path of ["engineering/1/conditions", "#engineering"]) {
    await p.goto(localhost + path);
    await l(".orders:not(.eng)").waitFor();
    assert.equal(url().pathname, "/orders");
    assert.deepEqual(await l("nav a").allInnerTexts(), ["Заказы"]);
  }
  await p.goto(localhost + "orders/1/conditions");
  await l(".ant-modal").waitFor();
  assert.equal(url().pathname, "/orders/1/conditions");
  acls = [105];
  await p.goto(localhost);
  await p.getByText("Нет доступа к модулю ВЭД").waitFor();
  assert.equal(await l("nav a").count(), 0);
  assert.deepEqual(errors, []);
  for (const check of checks) assert.deepEqual(check, [40, 31, true, false, 0]);
  console.log("OK");
} finally {
  await browser?.close();
  server.httpServer.close();
}
