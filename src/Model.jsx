import { useState, useEffect } from "react";
import { App, Button, Checkbox, Input, Popconfirm, Tag, Alert } from "antd";
import {
  Box,
  Package,
  Pencil,
  Plus,
  Trash2,
  ExternalLink,
  RotateCw,
  Save,
} from "lucide-react";
import { api, errorText, host } from "./api";
import { SearchModel, sectionPath } from "./Orders";
import { date } from "./data";
import "./Model.css";

const labels = {
  width: "Ширина, мм",
  height: "Высота, мм",
  depth: "Глубина, мм",
  qty: "Единиц в коробке",
  weight: "Масса брутто, кг",
};
const fields = (group) =>
  Object.keys(labels).filter((k) => group || k !== "qty");
const format = (n) =>
  n > 0 ? n.toLocaleString("ru-RU", { maximumFractionDigits: 9 }) : "—";
const volume = (box) => box && (box.width * box.height * box.depth) / 1e9;
const valid = (field, value) =>
  (field === "qty" ? /^\d+$/ : /^\d+(\.\d{1,6})?$/).test(value) &&
  +value > 0 &&
  +value <= 1000000;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function Packaging({ group = false, box, edit, setBox }) {
  const title = group ? "Групповая упаковка" : "Индивидуальная упаковка";
  const Icon = group ? Package : Box;
  const keys = fields(group);
  function verify(key, on) {
    setBox({
      ...box,
      verified: keys.filter((k) => (k === key ? on : box.verified.includes(k))),
    });
  }
  return (
    <section aria-label={title} className="pack-panel">
      <div className="card-line">
        <h2>
          <Icon />
          {title}
        </h2>
        {edit &&
          (box ? (
            <Popconfirm
              title="Удалить упаковку?"
              description="Данные будут удалены после сохранения карточки."
              okText="Удалить"
              cancelText="Отмена"
              onConfirm={() => setBox(null)}
            >
              <Button
                danger
                type="text"
                icon={<Trash2 />}
                aria-label={
                  group
                    ? "Удалить групповую упаковку"
                    : "Удалить индивидуальную упаковку"
                }
              />
            </Popconfirm>
          ) : (
            <Button
              icon={<Plus />}
              onClick={() =>
                setBox({
                  ...Object.fromEntries(
                    keys.map((k) => [k, k === "qty" ? "1" : ""]),
                  ),
                  verified: [],
                })
              }
            >
              Добавить
            </Button>
          ))}
      </div>
      {!box ? (
        <p className="card-muted">Нет данных об упаковке</p>
      ) : (
        <>
          <div className="pack-row pack-caption">
            <span>Параметр</span>
            <span>Значение</span>
            <span>Проверено</span>
          </div>
          {keys.map((k, i) => {
            const ok = valid(k, box[k]);
            return (
              <div key={k} className="pack-row">
                <label htmlFor={(group ? "group-" : "unit-") + k}>
                  {labels[k]}
                </label>
                {edit ? (
                  <Input
                    id={(group ? "group-" : "unit-") + k}
                    inputMode={k === "qty" ? "numeric" : "decimal"}
                    value={box[k]}
                    maxLength={16}
                    status={!ok && box[k] ? "error" : undefined}
                    onChange={(e) =>
                      setBox({
                        ...box,
                        [k]: e.target.value.replace(",", "."),
                        verified: box.verified.filter((v) => v !== k),
                      })
                    }
                    onPressEnter={(e) => {
                      e.preventDefault();
                      if (!ok) return;
                      verify(k, true);
                      document
                        .getElementById(
                          (group ? "group-" : "unit-") + keys[i + 1],
                        )
                        ?.focus();
                    }}
                  />
                ) : (
                  <b>{format(+box[k])}</b>
                )}
                <Checkbox
                  aria-label={"Проверено — " + labels[k]}
                  disabled={!edit || !ok}
                  checked={box.verified.includes(k)}
                  onChange={(e) => verify(k, e.target.checked)}
                />
              </div>
            );
          })}
          <div className="pack-total">
            <span>Объём упаковки</span>
            <b>{format(volume(box))} м³</b>
          </div>
          {group && +box.qty > 0 && (
            <div className="pack-total">
              <span>На единицу</span>
              <b>
                {format(box.weight / box.qty)} кг ·{" "}
                {format(volume(box) / box.qty)} м³
              </b>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Permit({ doc, path }) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const end = new Date(doc.expiration_date + "T00:00:00");
  const start = new Date(doc.issue_date + "T00:00:00");
  const days = Math.round((end - now) / 86400000);
  const caption = !Number.isFinite(days)
    ? "Срок не указан"
    : days < 0
      ? "Срок истёк"
      : start > now
        ? "Ещё не действует"
        : days === 0
          ? "Истекает сегодня"
          : "Осталось дней: " + days;
  const color =
    days < 0 ? "red" : days <= 120 ? "orange" : start > now ? "blue" : "green";
  const name = doc.full_name || "№ " + doc.number;
  return (
    <div className="permit">
      <span>
        {["", "Сертификат", "Декларация", "Отказное письмо"][doc.type] ||
          "Документ"}
      </span>
      {doc.pdf ? (
        <a
          href={host + path + "/certificates/" + doc.id}
          target="_blank"
          rel="noopener noreferrer"
        >
          {name} <ExternalLink />
        </a>
      ) : (
        <span>{name} · PDF недоступен</span>
      )}
      <span>{doc.expiration_date ? date(doc.expiration_date) : "—"}</span>
      <span>
        <Tag color={color}>{caption}</Tag>
        {end > start && (
          <progress
            aria-label="Оставшийся срок"
            value={Math.max(0, Math.min(1, (end - now) / (end - start)))}
            max="1"
          />
        )}
      </span>
    </div>
  );
}

function Regulations({ m, path }) {
  return (
    <section>
      <div className="card-line">
        <h2>Разрешительные документы</h2>
        <span className="card-muted">
          На {date(m.checkedAt)} · {m.doc}
        </span>
      </div>
      {!m.regulations?.length ? (
        <p>{m.certificates?.join(", ") || "Нет данных о регламентах"}</p>
      ) : (
        <div className="permit-scroll">
          <div className="permit-grid">
            <div className="permit-row pack-caption">
              <span>Регламент</span>
              <span>Требуется</span>
              <div className="permit">
                <span>Тип</span>
                <span>Документ</span>
                <span>Действует до</span>
                <span>Срок действия</span>
              </div>
            </div>
            {m.regulations.map((r, i) => (
              <div className="permit-row" key={i}>
                <strong>{r.name}</strong>
                <span>{r.required ? "Да" : "Нет"}</span>
                <div>
                  {r.documents.length ? (
                    r.documents.map((doc) => (
                      <Permit key={doc.id} doc={doc} path={path} />
                    ))
                  ) : (
                    <span className={r.required ? "red" : "card-muted"}>
                      {r.required ? "Нет документа" : "—"}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Model({ m, eng, path, onSaved }) {
  const { message } = App.useApp();
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const values = draft || m;
  const patch = Object.fromEntries(
    ["code", "individual", "groupBox"]
      .filter((k) => !same(m[k], values[k]))
      .map((k) => [k, values[k]]),
  );
  const dirty = Object.keys(patch).length > 0;
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function change(key, value) {
    setDraft({ ...values, [key]: value });
    setError("");
  }
  function cancel() {
    setDraft(null);
    setError("");
  }
  async function save() {
    if (patch.code && !/^\d{10}$/.test(patch.code))
      return setError("Укажите 10 цифр кода ТН ВЭД или очистите поле.");
    for (const key of ["individual", "groupBox"]) {
      if (
        patch[key] &&
        fields(key === "groupBox").some((k) => !valid(k, patch[key][k]))
      )
        return setError(
          "Заполните все поля изменённой упаковки. Укажите положительные размеры и массу, количество — целым числом.",
        );
    }
    setBusy(true);
    try {
      const updated = await api.post(path, { revision: m.revision, ...patch });
      onSaved(updated);
      cancel();
      message.success("Свойства модели сохранены");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="property model-card">
      <header className="card-line">
        <a href={import.meta.env.BASE_URL + sectionPath(eng).slice(1)}>
          ← {eng ? "Особые условия" : "Заказы"}
        </a>
        <SearchModel catalog eng={eng} query={query} onChange={setQuery} />
      </header>
      <div className="model-actions">
        <div className="card-line">
          <div>
            <small>Карточка оборудования · № {m.id}</small>
            <h1>{m.model}</h1>
          </div>
          <div className="row">
            <Button
              icon={<RotateCw />}
              disabled={busy}
              onClick={() => location.reload()}
            >
              Загрузить заново
            </Button>
            {draft ? (
              <>
                <Button disabled={busy} onClick={cancel}>
                  Отмена
                </Button>
                <Button
                  type="primary"
                  icon={<Save />}
                  disabled={!dirty}
                  loading={busy}
                  onClick={save}
                >
                  Сохранить
                </Button>
              </>
            ) : (
              m.editable && (
                <Button
                  type="primary"
                  icon={<Pencil />}
                  onClick={() => setDraft(m)}
                >
                  Редактировать
                </Button>
              )
            )}
          </div>
        </div>
        {error && <Alert type="error" showIcon message={error} />}
      </div>
      <fieldset disabled={busy}>
        <section>
          {m.description && m.description !== m.model && (
            <h2>{m.description}</h2>
          )}
          <div className="model-facts">
            <div>
              <small>Код ТН ВЭД</small>
              {draft ? (
                <Input
                  aria-label="Код ТН ВЭД"
                  inputMode="numeric"
                  maxLength={10}
                  value={values.code || ""}
                  onChange={(e) => change("code", e.target.value)}
                />
              ) : (
                <b>{m.code || "—"}</b>
              )}
            </div>
            <div>
              <small>Размеры модели, Ш × В × Г</small>
              <b>
                {m.dimensions
                  ? m.dimensions.replace(/[?хx*]/gi, " × ") + " мм"
                  : "—"}
              </b>
              {m.withFeet && <small>Со съёмными ножками</small>}
            </div>
            <div>
              <small>Масса нетто</small>
              <b>{format(m.net)} кг</b>
            </div>
          </div>
          <p>
            <span className="card-muted">Комплектация · </span>
            {m.equipment || "—"}
          </p>
          {m.note && (
            <p>
              <span className="card-muted">Примечание · </span>
              {m.note}
            </p>
          )}
        </section>
        {draft && (
          <Alert
            type="info"
            showIcon
            message="Изменения применятся ко всем инвойсам с этой моделью. Enter отмечает параметр как проверенный и переводит к следующему полю."
          />
        )}
        <div className="pack-grid">
          {["individual", "groupBox"].map((k) => (
            <Packaging
              key={k}
              group={k === "groupBox"}
              box={values[k]}
              edit={!!draft}
              setBox={(value) => change(k, value)}
            />
          ))}
        </div>
        <Regulations m={m} path={path} />
      </fieldset>
    </main>
  );
}
