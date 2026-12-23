import { lazy, Suspense, useState } from "react";
import { App, Button, Checkbox, Select, InputNumber, Upload } from "antd";
import { Pencil, Plus, FileUp } from "lucide-react";
import { Attachment, FilePicker, Remove } from "./Files";
import { clean, Html } from "./Html";
import { asForm } from "./api";
import { timestamp, number } from "./data";
import { State } from "./Orders";
import { EditorSkeleton } from "./Loading";
const LazyEditor = lazy(() => import("./Editor"));
function Editor(props) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <LazyEditor {...props} />
    </Suspense>
  );
}
function Actions({ cancel, save, disabled, children }) {
  return (
    <div className="row end">
      {children}
      <Button onClick={cancel}>Отмена</Button>
      <Button disabled={disabled} type="primary" onClick={save}>
        Сохранить
      </Button>
    </div>
  );
}
export function Document({
  order,
  kind,
  rights,
  actions,
  eng,
  change,
  manuals,
  saveManual,
}) {
  const { message } = App.useApp();
  const os = kind === "conditions" && order,
    report = kind === "report";
  const value = order ? order[kind] : manuals[kind];
  const attachment = os ? order.file : undefined;
  const [editing, setEditing] = useState(false),
    [text, setText] = useState(value || ""),
    [file, setFile] = useState(attachment),
    [revision, setRevision] = useState(0);
  const editable = os
    ? actions.editConditions
    : report
      ? rights.reports
      : rights.manuals[kind] === true;
  const approve = os && actions.approve;
  const scope = order ? kind : "manual-" + kind;
  const [uploading, setUploading] = useState(false);
  function toggleEditor(visible) {
    setEditing(visible);
    setText(value || "");
    setFile(attachment);
  }
  async function save() {
    const selected =
      file instanceof File && file !== attachment ? file : undefined;
    const saved = os
      ? selected && text === (value || "")
        ? await change(asForm({ file: selected }), "attachment")
        : await change(asForm({ text, file: selected }), "conditions")
      : report
        ? await change({ text }, "report")
        : await saveManual(text);
    if (saved) setEditing(false);
  }
  const content = (
    <>
      {os && (
        <>
          <div className="row">
            <State order={order} />
            <span>
              Изменено · {timestamp(order.changed)} {order.author}
            </span>
          </div>
          {editable && (order.engineer || order.trade) && (
            <small>
              Сохранение условий или замена вложения сбросит согласования
              инженерного отдела и ВЭД.
            </small>
          )}
          {["engineer", "trade"].map(
            (key, i) =>
              order[key] && (
                <span key={key}>
                  {i ? "Принято ВЭД" : "Подтверждено инженером"} ·{" "}
                  {[order[key].name?.trim(), timestamp(order[key].time)]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              ),
          )}
        </>
      )}
      {editing ? (
        <>
          {!order && (
            <Upload
              accept=".html,.htm"
              disabled={uploading}
              showUploadList={false}
              beforeUpload={async (f) => {
                const html = clean(await f.text());
                if (/<img[^>]+src="\s*data:/i.test(html)) {
                  message.warning("Добавьте изображения отдельными файлами");
                  return false;
                }
                setText(html);
                setRevision((r) => r + 1);
                return false;
              }}
            >
              <Button icon={<FileUp />}>Импорт HTML из ERP</Button>
            </Upload>
          )}
          <Editor
            key={revision}
            scope={scope}
            id={order?.id ?? 0}
            onUploading={setUploading}
            label="Текст"
            value={text}
            onChange={setText}
          />
        </>
      ) : value ? (
        <Html value={value} />
      ) : (
        <p>
          {os
            ? "Особые условия не заполнены"
            : report
              ? "Отчёт ещё не составлен"
              : "Текст памятки не загружен из ERP."}
        </p>
      )}
    </>
  );
  return (
    <>
      {os ? <div className="conditions-body">{content}</div> : content}
      {editing ? (
        <>
          {os && <FilePicker {...{ order, eng, file, setFile }} />}
          <Actions
            save={save}
            cancel={() => toggleEditor(false)}
            disabled={
              uploading || (text === (value || "") && file === attachment)
            }
          />
        </>
      ) : (
        <>
          {os && order.file && (
            <div className="row">
              <Attachment file={order.file} order={order} eng={eng} />
            </div>
          )}
          <div className="row end">
            {editable && (
              <Button icon={<Pencil />} onClick={() => toggleEditor(true)}>
                {value || file ? "Редактировать" : "Создать"}
              </Button>
            )}
            {approve && (
              <Button type="primary" onClick={() => change({}, "approve")}>
                {eng ? "Подтвердить для ВЭД" : "Подтверждено. Принято в работу"}
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}
const unknown = "Долг не определён";
const options = (values) => values.map((value) => ({ value, label: value }));
export function Debts({ order, orders, debts, save, rights, staff }) {
  const [draft, setDraft] = useState(null);
  const invoices = orders.map((o) => ({ value: o.id, label: o.invoice }));
  const [busy, setBusy] = useState({});
  const list = debts;
  const field = (key) => ({
    value: draft[key],
    onChange: (v) => setDraft((prev) => prev && { ...prev, [key]: v }),
  });
  async function submit(attach = false) {
    const { id, key, person, paid, currency, amount, description, payment } =
      draft;
    const result = await save({
      id,
      key,
      person: person ?? null,
      paid,
      currency,
      amount: currency === unknown ? null : amount,
      description,
      payment,
    });
    if (result) setDraft(attach ? { ...draft, key: result.key } : null);
  }
  const blocked =
    Object.values(busy).some(Boolean) ||
    (draft &&
      draft.currency !== unknown &&
      !(Number.isInteger(draft.amount) && draft.amount > 0));
  if (draft)
    return (
      <>
        <div className="debt-fields">
          <div className="formgrid">
            <label>
              Инвойс
              <Select {...field("id")} options={invoices} />
            </label>
            <label>
              Валюта
              <Select
                {...field("currency")}
                popupMatchSelectWidth={200}
                options={options(["USD", "EUR", unknown])}
              />
            </label>
            {draft.currency !== unknown && (
              <label>
                Сумма задолженности
                <InputNumber min={1} precision={0} {...field("amount")} />
              </label>
            )}
            <label>
              Ответственный сотрудник ОЛ
              <Select {...field("person")} allowClear options={staff} />
            </label>
            <Checkbox
              checked={draft.paid}
              onChange={(e) => setDraft({ ...draft, paid: e.target.checked })}
            >
              Погашено
            </Checkbox>
          </div>
          {["description", "payment"].map((k, i) => {
            const label = i
              ? "Погашение задолженности"
              : "Описание задолженности";
            return (
              <div key={k} className="debt-text">
                <b>{label}</b>
                <Editor
                  label={label}
                  {...field(k)}
                  scope="debts"
                  id={draft.key}
                  onUploading={(v) => setBusy((prev) => ({ ...prev, [k]: v }))}
                />
              </div>
            );
          })}
        </div>
        <Actions
          save={() => submit()}
          cancel={() => setDraft(null)}
          disabled={blocked}
        >
          {!draft.key && (
            <Button disabled={blocked} onClick={() => submit(true)}>
              Сохранить и добавить вложения
            </Button>
          )}
        </Actions>
      </>
    );
  return (
    <>
      <div className="row">
        <b>{order.supplier}</b>
        {rights.debts && (
          <Button
            type="primary"
            icon={<Plus />}
            onClick={() =>
              setDraft({
                id: order.id,
                person: null,
                currency: unknown,
                paid: false,
                description: "",
                payment: "",
              })
            }
          >
            Добавить запись
          </Button>
        )}
      </div>
      <div className="debt-list">
        {!list.length && (
          <p>По этому инвойсу нет записей о задолженностях и браке.</p>
        )}
        {list.map((d) => (
          <section className="ui-card" key={d.key}>
            <div className="ui-card-heading row">
              <span>
                {order.invoice} ·{" "}
                {d.currency === unknown
                  ? unknown
                  : number(d.amount) + " " + d.currency}{" "}
              </span>
              <span className={d.paid ? "paid" : "red"}>
                {d.paid ? "Погашено" : "Не погашено"}
              </span>
              {rights.debts && (
                <div className="row">
                  <Button
                    title="Редактировать"
                    icon={<Pencil />}
                    onClick={() => setDraft(d)}
                  />
                  <Remove
                    title="Удалить запись?"
                    action={() => save({ key: d.key, remove: true })}
                  />
                </div>
              )}
            </div>
            <div className="ui-card-body">
              Ответственный · {d.managerName || "—"}
              <Html value={d.description} />
              {d.payment && (
                <>
                  <b>Погашение</b>
                  <Html value={d.payment} />
                </>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
