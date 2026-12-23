import { Fragment, useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AutoComplete,
  Checkbox,
  Tooltip,
  Input,
  Pagination,
  Button,
  Segmented,
  Select,
} from "antd";
import { CaretDownFilled, CaretUpFilled } from "@ant-design/icons";
import {
  Search,
  Eye,
  EyeOff,
  BookOpen,
  ExternalLink,
  Check,
  FileText,
  FileCheck2,
  Folder,
  FolderOpen,
  Plus,
  Clock3,
  Funnel,
  X,
  CircleHelp,
  CheckCheck,
  Truck,
} from "lucide-react";
import { date, timestamp, number, quantity, states, status } from "./data";
import { api, base, errorText } from "./api";
export const sectionPath = (eng) => (eng ? "/engineering" : "/orders");
export const modelPath = (id, eng) => sectionPath(eng) + "/models/" + id;
export const modelUrl = (id, eng) =>
  import.meta.env.BASE_URL + modelPath(id, eng).slice(1);
const icons = [Clock3, FileCheck2, CheckCheck, Truck];
function State({ order }) {
  const n = status(order),
    Icon = icons[n] ?? CircleHelp;
  return (
    <span className={"chip s" + n}>
      <Icon />
      {order.status || "Статус не указан"}
    </span>
  );
}
export { State };
export function SearchModel({
  eng,
  catalog = false,
  query,
  onChange,
  children,
}) {
  const [options, setOptions] = useState([]),
    [hint, setHint] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setOptions([]);
    setHint("Поиск…");
    const timer = setTimeout(async () => {
      try {
        const items = await api.get(base(eng) + "/models", {
          signal: controller.signal,
          params: { q: query.trim(), orders: catalog ? undefined : 1 },
        });
        setOptions(
          items.map((m) => ({
            value: String(m.id),
            item: m,
            label: (
              <span className="option">
                <b>{m.model}</b>{" "}
                {m.description !== m.model ? m.description : ""}
              </span>
            ),
          })),
        );
        setHint("Модель не найдена");
      } catch (e) {
        if (!controller.signal.aborted) setHint(errorText(e));
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, catalog, eng]);
  const placeholder = catalog ? "Поиск по каталогу" : "Модель в заказах";
  return (
    <div className="search">
      <AutoComplete
        value={query}
        options={options}
        allowClear
        notFoundContent={hint}
        defaultActiveFirstOption
        onChange={(value, option) => {
          if (option?.item) return;
          onChange(value || "");
        }}
        onSelect={(_, option) => {
          const m = option.item;
          onChange(m.model || m.description || String(m.id), m.id);
          if (catalog) window.open(modelUrl(m.id, eng), "_blank", "noopener");
        }}
      >
        <Input
          prefix={catalog ? <BookOpen /> : <Search />}
          suffix={catalog ? <ExternalLink /> : null}
          maxLength={150}
          aria-label={placeholder}
          placeholder={placeholder}
        />
      </AutoComplete>
      {children}
    </div>
  );
}
function Approval({ by }) {
  const name = by?.name?.trim();
  return by ? (
    <span
      className="approval"
      title={[name, timestamp(by.time)].filter(Boolean).join(" · ")}
    >
      <Check />
      {name &&
        name
          .split(/\s+/)
          .map((s, i) => (i ? s[0] + "." : s))
          .join(" ")}
      <small>{date(by.time)}</small>
    </span>
  ) : (
    "—"
  );
}
function Payments({ order: o }) {
  if (o.paid)
    return (
      <span className="paid">
        <Check />
        Оплачено
      </span>
    );
  return o.payments.length
    ? o.payments.map((n, i) => <span key={i}>{n}</span>)
    : "—";
}
function OrderTable({
  rows,
  eng,
  grouped,
  model,
  rights,
  open,
  asc,
  reverse,
  showAmounts,
}) {
  const [active, setActive] = useState("");
  function link(o, key, children, title, cls = "link") {
    return (
      <button
        className={cls}
        title={title}
        aria-label={title}
        onClick={() => open(key, o.id)}
      >
        {children}
      </button>
    );
  }
  const invoice = [
    "Инвойс",
    (o) => link(o, "invoice", o.invoice, "Инвойс " + o.invoice, "link invoice"),
  ];
  const po = [
    eng ? "Поставщик" : "PO",
    (o) => {
      const debt = o.debt;
      if (!rights.commercial)
        return (
          <span className={debt ? "red" : ""}>{eng ? o.supplier : o.po}</span>
        );
      return link(
        o,
        "debts",
        eng ? o.supplier : o.po,
        (debt ? "Есть задолженность" : "Задолженности и брак") +
          " · " +
          o.supplier,
        "link " + (debt ? "red" : ""),
      );
    },
  ];
  const columns = [
    ...(model ? [["Кол-во", (o) => quantity(o, model)]] : []),
    [
      <button
        type="button"
        className="sort"
        onClick={reverse}
        title={asc ? "Сначала новые заказы" : "Сначала старые заказы"}
      >
        <span>Дата заказа</span>
        <span className="sort-icons" aria-hidden="true">
          <CaretUpFilled className={asc ? "is-selected" : ""} />
          <CaretDownFilled className={asc ? "" : "is-selected"} />
        </span>
      </button>,
      (o) =>
        eng
          ? date(o.placed)
          : link(
              o,
              "invoice",
              date(o.placed),
              "Состав заказа " + o.invoice,
              "link placed",
            ),
      undefined,
      asc ? "ascending" : "descending",
    ],
    ...(eng ? [po, invoice] : [invoice, po]),
    [
      "ОС",
      (o) =>
        link(
          o,
          "conditions",
          <>
            {o.conditions || o.file ? <FileText /> : <Plus />}
            <span>{o.status}</span>
          </>,
          "Особые условия · " +
            (o.status || "Статус не указан") +
            " · Изменено " +
            timestamp(o.changed),
          "badge s" + status(o),
        ),
    ],
    [
      "ДМ",
      (o) =>
        link(
          o,
          "design",
          o.hasFiles ? <FolderOpen /> : <Folder />,
          "Дизайн-макеты · Изменено " + timestamp(o.designDate),
          "mini " + (o.hasFiles ? "filled" : ""),
        ),
    ],
    ...(eng
      ? [
          ["Дата изменения ОС", (o) => date(o.changed)],
          [
            "Подтверждено инженерным отделом",
            (o) => <Approval by={o.engineer} />,
          ],
          ["Подтверждено отделом ВЭД", (o) => <Approval by={o.trade} />],
        ]
      : [
          ...(showAmounts ? [["Сумма", (o) => number(o.amount), "sum"]] : []),
          ...(rights.commercial
            ? [["Оплата", (o) => <Payments order={o} />, "payments"]]
            : []),
          ["Дата отгрузки", (o) => date(o.shipped)],
          [
            "№ контейнера",
            (o) =>
              o.containers.length
                ? o.containers.map((c, i) => <span key={i}>{c}</span>)
                : "—",
          ],
        ]),
    ["Дата получения", (o) => date(o.received)],
    [
      "Отчёт",
      (o) =>
        (o.actions ?? rights).readReport
          ? link(
              o,
              "report",
              o.report ? <FileCheck2 /> : <FileText />,
              (o.report ? "Открыть отчёт" : "Нет отчёта") + " · " + o.invoice,
              "mini " + (o.report ? "filled" : ""),
            )
          : "—",
    ],
  ];
  return (
    <table className={"ui-table orders " + (eng ? "eng" : "")}>
      <thead>
        <tr>
          {columns.map(([label, , , sortDirection], i) => (
            <th
              key={i}
              title={
                label === "ОС"
                  ? "Особые условия"
                  : label === "ДМ"
                    ? "Дизайн-макеты"
                    : undefined
              }
              scope="col"
              aria-sort={sortDirection}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((o, i) => (
          <Fragment key={o.id}>
            {grouped && o.supplier !== rows[i - 1]?.supplier && (
              <tr className="group">
                <th colSpan={columns.length}>{o.supplier}</th>
              </tr>
            )}
            <tr
              className={active === o.id ? "selected" : ""}
              onClick={() => setActive(o.id)}
            >
              {columns.map(([, render, cls], i) => {
                const v = render(o);
                return (
                  <td key={i} className={v === "—" ? "muted" : cls}>
                    {v}
                  </td>
                );
              })}
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
export default function Orders({
  eng,
  orders,
  rights,
  open,
  showAmounts,
  toggleAmounts,
}) {
  const [params, setParams] = useSearchParams();
  const filters = params.get("filters") === "1";
  const grouped = eng && params.get("group") === "1";
  const asc = params.get("sort") === "asc";
  const supplier = params.get("supplier") || "";
  const phase = states.includes(params.get("status"))
    ? params.get("status")
    : "";
  const size =
    [25, 50, 100].find((s) => String(s) === params.get("size")) ?? 50;
  const page = Number(params.get("page"));
  const modelId = Number(params.get("model"));
  const model =
    Number.isSafeInteger(modelId) && modelId > 0
      ? { id: modelId, model: params.get("q") || "#" + modelId }
      : null;
  const modelOnly = !!model && params.get("modelOnly") === "1";
  const modelFilterLabel = "Только заказы с этой моделью";
  function toggleModelFilter() {
    update({ modelOnly: modelOnly ? null : 1, page: null });
  }
  function update(values, replace = false) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next, { replace });
  }
  const scroller = useRef();
  const filtered = orders.filter(
    (o) =>
      (!supplier || o.supplier === supplier) &&
      (!phase || o.status === phase) &&
      (!modelOnly || Object.hasOwn(o.quantities ?? {}, model.id)),
  );
  filtered.sort(
    (a, b) =>
      (grouped && a.supplier.localeCompare(b.supplier)) ||
      (a.placed || "").localeCompare(b.placed || "") * (asc ? 1 : -1),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    current =
      Number.isSafeInteger(page) && page > 0 ? Math.min(page, pages) : 1,
    start = (current - 1) * size;
  const rows = filtered.slice(start, start + size);
  useEffect(() => {
    scroller.current.scrollTop = 0;
  }, [current, asc, size, grouped, supplier, phase, modelId, modelOnly]);
  const filterCount = Number(!!supplier) + Number(!!phase) + Number(modelOnly);
  const filterLabel = filterCount ? "Фильтры · " + filterCount : "Фильтры";
  const controls = (
    <div className="row controls">
      <Button
        type={filters || filterCount ? "primary" : "default"}
        aria-label={filterLabel}
        aria-expanded={filters}
        aria-controls="order-filters"
        onClick={() => update({ filters: filters ? null : 1 }, true)}
      >
        <Funnel />
        <span className="control-label">{filterLabel}</span>
        {filterCount > 0 && <span className="filter-count">{filterCount}</span>}
      </Button>
      <Button aria-label="Обозначения" onClick={() => open("legend")}>
        <CircleHelp />
        <span className="control-label">Обозначения</span>
      </Button>
    </div>
  );
  return (
    <>
      <div className="ui-pagebar ui-pagebar--centered orders-bar">
        {controls}
        <h1>{eng ? "Особые условия" : "Заказы ВЭД"}</h1>
        <div className={"row searches" + (eng ? " engineer-search" : "")}>
          {eng ? (
            <Segmented
              value={+grouped}
              options={[
                { label: "ОС по дате", value: 0 },
                { label: "ОС по поставщику", value: 1 },
              ]}
              onChange={(group) => update({ group, page: null })}
            />
          ) : null}
          <SearchModel
            eng={eng}
            query={model?.model ?? params.get("q") ?? ""}
            onChange={(q, id) =>
              update({ q, model: id, modelOnly: null, page: null }, !id && !!q)
            }
          >
            {model && (
              <Tooltip
                title={modelOnly ? "Снять фильтр по модели" : modelFilterLabel}
              >
                <Button
                  icon={<Eye />}
                  type={modelOnly ? "primary" : "default"}
                  aria-label={modelFilterLabel}
                  aria-pressed={modelOnly}
                  onClick={toggleModelFilter}
                />
              </Tooltip>
            )}
          </SearchModel>
          <SearchModel
            eng={eng}
            catalog
            query={params.get("catalog") || ""}
            onChange={(catalog) => update({ catalog }, true)}
          />
          {!eng && (rights.commercial || rights.properties) && (
            <button
              type="button"
              className="commercial-warning"
              role="switch"
              aria-checked={!!showAmounts}
              aria-label="Внимание! Коммерческая информация! Показывать суммы заказов"
              disabled={!rights.commercial}
              title={
                !rights.commercial
                  ? "Нет доступа к суммам"
                  : showAmounts
                    ? "Скрыть суммы"
                    : "Показать суммы"
              }
              onClick={toggleAmounts}
            >
              {showAmounts ? <Eye /> : <EyeOff />}
              <span>Внимание! Коммерческая информация!</span>
            </button>
          )}
        </div>
      </div>
      <main className="gridview">
        {filters && (
          <aside
            className="filters"
            id="order-filters"
            aria-labelledby="filter-title"
          >
            <div className="filter-heading">
              <h2 id="filter-title">
                {eng ? "Фильтры особых условий" : "Фильтры заказов"}
              </h2>
              <button
                aria-label="Закрыть фильтры"
                onClick={() => update({ filters: null }, true)}
              >
                <X />
              </button>
            </div>
            <div className="filter-fields">
              <label htmlFor="supplier-filter">Поставщик</label>
              <Select
                id="supplier-filter"
                value={supplier}
                onChange={(value) => update({ supplier: value, page: null })}
                options={[
                  { value: "", label: "Все поставщики" },
                  ...[...new Set(orders.map((o) => o.supplier))]
                    .sort()
                    .map((value) => ({ value, label: value })),
                ]}
              />
              <label htmlFor="phase-filter">Статус ОС</label>
              <Select
                id="phase-filter"
                value={phase}
                onChange={(value) => update({ status: value, page: null })}
                options={[
                  { value: "", label: "Все статусы ОС" },
                  ...states.map((value) => ({ value, label: value })),
                ]}
              />
              {model && (
                <Checkbox checked={modelOnly} onChange={toggleModelFilter}>
                  {modelFilterLabel}
                </Checkbox>
              )}
              <Button
                disabled={!filterCount}
                onClick={() =>
                  update({
                    supplier: null,
                    status: null,
                    modelOnly: null,
                    page: null,
                  })
                }
              >
                Сбросить фильтры
              </Button>
            </div>
          </aside>
        )}
        <div className="scroll" ref={scroller}>
          <OrderTable
            {...{ rows, eng, grouped, model, rights, open, asc, showAmounts }}
            reverse={() => update({ sort: asc ? null : "asc", page: null })}
          />
          {!rows.length && <p>По выбранным фильтрам заказов нет</p>}
        </div>
        <footer className="ui-pagination">
          <span>
            {filtered.length ? start + 1 : 0}–{start + rows.length} из{" "}
            {filtered.length}
          </span>
          {model && (
            <b>
              {model.model} ·{" "}
              {number(filtered.reduce((n, o) => n + quantity(o, model), 0))} шт.
            </b>
          )}
          <Pagination
            size="small"
            current={current}
            pageSize={size}
            total={filtered.length}
            showSizeChanger
            pageSizeOptions={[25, 50, 100]}
            onChange={(p, s) =>
              update({
                size: s === 50 ? null : s,
                page: s === size && p > 1 ? p : null,
              })
            }
          />
        </footer>
      </main>
    </>
  );
}
