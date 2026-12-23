import { states, titles } from "./data";

export const session = {
  user: { name: "Демо" },
  acls: [98, 120, 105],
};

const models = [
  ["PA-240", "Микшер-усилитель, 240 Вт", 320, 12, 1],
  ["CS-06", "Потолочный громкоговоритель, 6 Вт", 18, 1, 8],
  ["WS-30", "Настенный громкоговоритель, 30 Вт", 45, 3, 4],
  ["MIC-01", "Настольный микрофон", 72, 0.8, 8],
  ["AMP-480", "Усилитель мощности, 480 Вт", 540, 16, 1],
].map(([model, description, price, net, pack], i) => ({
  id: i + 1,
  model,
  description,
  price,
  net,
  pack,
  weight: net + 0.2,
  group: net + 0.4,
  volume: net * 0.005,
  valid: true,
  doc: "Документы в комплекте",
  equipment: "Оборудование, паспорт, инструкция",
}));

function invoice(index) {
  const batches = [100, 350, 1, 1][index % 4];
  const items = [0, 1, 2].map((line) => {
    const m = models[(index + line) % models.length];
    const places = batches * (2 + ((index + line) % 9));
    const qty = places * m.pack;
    return {
      ...m,
      line: line + 1,
      places,
      qty,
      gross: m.group * qty,
      cube: m.volume * qty,
      cost: m.price * qty,
    };
  });
  const totals = { models: items.length };
  for (const key of ["qty", "places", "gross", "cube", "cost"])
    totals[key] = items.reduce((sum, item) => sum + item[key], 0);
  totals.weight = items.reduce((sum, item) => sum + item.weight * item.qty, 0);
  return { items, totals };
}

const suppliers = [
  "Delta Audio",
  "Meridian Sound",
  "Orion Electronics",
  "Nova Acoustics",
];
const orders = Array.from({ length: 36 }, (_, i) => {
  const day = (offset) =>
    new Date(Date.UTC(2026, 11, 18 - i * 4 + offset))
      .toISOString()
      .slice(0, 10);
  const phase = i < 9 ? i % 4 : 3;
  const { items, totals } = invoice(i);
  const received = phase === 3 && i > 6;
  return {
    id: i + 1,
    invoice: "DEMO-" + (1036 - i),
    po: "PO-" + (5036 - i),
    supplier: suppliers[(i + Math.floor(i / 4)) % suppliers.length],
    placed: day(0),
    status: states[phase],
    conditions: phase > 0,
    changed: phase ? day(1) : null,
    engineer: phase >= 1 && { name: "Смирнов Павел", time: day(2) },
    trade: phase >= 2 && { name: "Орлова Анна", time: day(3) },
    amount: totals.cost,
    paid: phase === 3,
    payments: phase >= 2 ? ["Аванс 30%"] : [],
    shipped: phase === 3 ? day(10) : null,
    containers: phase === 3 ? ["DEMU" + (2001000 + i)] : [],
    received: received ? day(26) : null,
    report: received,
    debt: received && i % 5 === 2,
    hasFiles: phase >= 2,
    designDate: phase >= 2 ? day(2) : null,
    quantities: Object.fromEntries(items.map((m) => [m.id, m.qty])),
  };
});

const manuals = {
  memo: "Сверьте номер инвойса, сумму и график платежей с заказом.",
  memoDI:
    "После согласования условий подтвердите заказ и уточните дату отгрузки.",
  memoDIVed: "Перед печатью проверьте модель и расположение логотипа.",
  conditions:
    "<p>Укажите требования к маркировке и комплектации каждой позиции.</p><h2>Порядок взаимодействия инженерного отдела и ВЭД</h2><p>Инженеры согласуют условия, затем отдел ВЭД передаёт их поставщику.</p>",
  memoDesignLayout: "Приложите исходный макет и образец этикетки с размерами.",
  memoReklForm: "Укажите номер инвойса и приложите фотографии повреждений.",
};

const storageKey = "foreign-trade.demo.v1";
const staff = [
  { value: 1, label: "Орлова Анна" },
  { value: 2, label: "Смирнов Павел" },
];

function initialOrder(o) {
  return {
    conditions: o.conditions
      ? "Вложить инструкцию на русском языке. Указать " +
        o.po +
        " на каждой коробке."
      : "",
    author: o.engineer?.name,
    changed: o.changed,
    engineer: o.engineer,
    trade: o.trade,
    report: !o.received
      ? ""
      : o.debt
        ? "Повреждены два корпуса. Поставщику направлена рекламация."
        : "Груз принят полностью. Повреждений нет.",
    designDate: o.designDate,
    folders: o.hasFiles
      ? [
          {
            name: "Маркировка",
            files: [
              {
                name: "Этикетка.txt",
                type: "text/plain",
                bytes: btoa([o.invoice, o.po, o.supplier].join("\n")),
              },
            ],
          },
        ]
      : [],
    debts: o.debt
      ? [
          {
            id: o.id,
            key: o.id,
            currency: "USD",
            amount: 120,
            paid: false,
            person: 1,
            description: "Компенсация за повреждение двух корпусов.",
            payment: "",
          },
        ]
      : [],
  };
}

function load() {
  let raw;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    // При отключённом хранилище просмотр примеров остаётся доступен.
  }
  if (!raw)
    return {
      manuals: { ...manuals },
      orders: Object.fromEntries(orders.map((o) => [o.id, initialOrder(o)])),
    };
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(
      "Повреждены демоданные в localStorage. Удалите ключ " +
        storageKey +
        " и обновите страницу.",
    );
  }
}

function persist(state) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    throw new Error(
      "Не удалось сохранить демоданные. Проверьте доступ к localStorage и свободное место в браузере.",
    );
  }
}

function encode(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
    reader.onload = () =>
      resolve({
        name: file.name,
        type: file.type,
        bytes: reader.result.split(",")[1],
      });
    reader.readAsDataURL(file);
  });
}

function decode({ bytes, name, type }) {
  return new File(
    [Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))],
    name,
    { type },
  );
}

function actions(o, d, eng) {
  return {
    readReport: true,
    files: true,
    editConditions: eng && !o.shipped,
    approve:
      !o.shipped &&
      (eng
        ? !d.engineer && !!(d.conditions || d.file)
        : !!d.engineer && !d.trade),
  };
}

function summary(o, d, eng) {
  return {
    ...o,
    actions: actions(o, d, eng),
    status: states[o.shipped ? 3 : d.trade ? 2 : d.engineer ? 1 : 0],
    engineer: d.engineer,
    trade: d.trade,
    changed: d.changed,
    conditions: !!(d.conditions || d.file),
    report: !!d.report,
    designDate: d.designDate,
    hasFiles: d.folders.some((folder) => folder.files.length),
    debt: d.debts.length > 0,
  };
}

function read(state, path, query, eng) {
  if (path === "orders")
    return {
      orders: orders.map((o) => summary(o, state.orders[o.id], eng)),
      rights: {
        commercial: !eng,
        properties: true,
        readReport: true,
        reports: true,
        debts: !eng,
        files: true,
        manuals: Object.fromEntries(
          Object.keys(titles).map((key) => [key, true]),
        ),
      },
    };
  if (path === "models")
    return models.filter((m) =>
      (m.model + " " + m.description)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  const [resource, id, kind] = path.split("/");
  if (resource === "models") {
    const m = models.find((item) => item.id === Number(id));
    if (!m) return;
    return {
      ...m,
      editable: true,
      code: "",
      revision: "demo",
      individual: {
        width: "300",
        height: "200",
        depth: "150",
        weight: String(m.weight),
        verified: [],
      },
      groupBox:
        m.pack > 1
          ? {
              width: "600",
              height: "400",
              depth: "450",
              qty: String(m.pack),
              weight: String(m.group * m.pack),
              verified: [],
            }
          : null,
      ...state.cards?.[id],
    };
  }
  if (resource === "manuals") return { text: state.manuals[id] };
  const o = orders.find((item) => item.id === Number(id));
  if (resource !== "orders" || !o) return;
  const d = state.orders[id];
  switch (kind) {
    case "invoice":
      return invoice(o.id - 1);
    case "conditions":
      return {
        conditions: d.conditions,
        author: d.author,
        file: d.file && decode(d.file),
        actions: actions(o, d, eng),
      };
    case "report":
      return { report: d.report };
    case "design":
      return {
        folders: d.folders.map((f) => ({ ...f, files: f.files.map(decode) })),
      };
    case "related":
      return { orders: orders.filter((item) => item.supplier === o.supplier) };
    case "debts":
      return {
        staff,
        debts: d.debts.map((entry) => ({
          ...entry,
          managerName: staff.find((s) => s.value === entry.person)?.label,
        })),
      };
  }
}

function updateFolders(d, body) {
  const { action, folder, name, files } = body;
  const target = d.folders.find((f) => f.name === folder);
  if (action === "create" && !target)
    d.folders.push({ name: folder, files: [] });
  else if (!target) throw new Error("Папка не найдена.");
  else if (action === "removeFolder")
    d.folders = d.folders.filter((f) => f !== target);
  else if (action === "remove")
    target.files = target.files.filter((f) => f.name !== name);
  else if (action === "upload") target.files.push(...files);
  else throw new Error("Не удалось изменить папку.");
}

function updateDebt(state, o, body) {
  const key = body.key ?? crypto.randomUUID();
  const related = orders.filter((item) => item.supplier === o.supplier);
  for (const item of related) {
    const d = state.orders[item.id];
    d.debts = d.debts.filter((entry) => entry.key !== key);
  }
  if (!body.remove) {
    if (!related.some((item) => item.id === body.id))
      throw new Error("Инвойс не найден.");
    state.orders[body.id].debts.push({ ...body, key });
  }
  return { key };
}

function write(state, path, body, eng) {
  const [resource, id, kind] = path.split("/");
  if (resource === "models") {
    state.cards ??= {};
    state.cards[id] = { ...state.cards[id], ...body };
    return read(state, path, "", eng);
  }
  if (resource === "manuals" && Object.hasOwn(titles, id)) {
    state.manuals[id] = body.text;
    return { text: body.text };
  }
  const o = orders.find((item) => item.id === Number(id));
  if (resource !== "orders" || !o) return;
  const d = state.orders[id];
  const can = actions(o, d, eng);
  const time = new Date().toISOString();
  if ((kind === "conditions" || kind === "attachment") && can.editConditions) {
    if (kind === "conditions") d.conditions = body.text;
    if (body.file) d.file = body.file;
    Object.assign(d, {
      changed: time,
      author: "Демо",
      engineer: null,
      trade: null,
    });
  } else if (kind === "approve" && can.approve) {
    d[eng ? "engineer" : "trade"] = { name: "Демо", time };
  } else if (kind === "report") d.report = body.text;
  else if (kind === "design") {
    updateFolders(d, body);
    d.designDate = time;
  } else if (kind === "debts" && !eng) return updateDebt(state, o, body);
  else return;
  return { saved: true };
}

async function parseBody(data) {
  if (!(data instanceof FormData)) return JSON.parse(data);
  const body = Object.fromEntries(data);
  if (body.file) body.file = await encode(body.file);
  if (body.action === "upload")
    body.files = await Promise.all(data.getAll("files[]").map(encode));
  return body;
}

// После выбора демо ни один запрос клиента не должен попасть в ERP.
export async function adapter(config) {
  const match = config.url.match(
    /^\/api\/import\/data\/v2\/(engineering|trade)\/(.+)$/,
  );
  let data;
  if (
    config.method === "post" &&
    config.url.startsWith("/api/import/data/v2/assets/")
  ) {
    data = await encode(config.data.get("file"));
  } else if (match) {
    const [, section, path] = match;
    const eng = section === "engineering";
    if (config.method === "get") {
      // Задерживаем открытие страницы или окна, но не поиск и обновление после записи.
      if (config.showSkeleton) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        config.signal?.throwIfAborted();
      }
      data = read(load(), path, config.params?.q ?? "", eng);
    }
    if (config.method === "post") {
      const body = await parseBody(config.data);
      const state = load();
      data = write(state, path, body, eng);
      if (data) persist(state);
    }
  }
  if (!data) throw new Error("Действие недоступно в деморежиме.");
  return {
    data,
    config,
    status: 200,
    headers: { "content-type": "application/json" },
  };
}
