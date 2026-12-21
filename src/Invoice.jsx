import { Button, Descriptions } from "antd";
import { Download } from "lucide-react";
import { date, number } from "./data";
import { host, base } from "./api";
import { modelUrl } from "./Orders";
export function Model({ m }) {
  const props = {
    "Код ТН ВЭД": m.code || "—",
    "Масса нетто": number(m.net) + " кг",
    "Масса в индивидуальной упаковке": number(m.weight) + " кг",
    "Масса в групповой упаковке на единицу": number(m.group) + " кг",
    "Единиц в коробке": m.pack,
    "Объём единицы": number(m.volume) + " м³",
    "Разрешительные документы": (
      <span className={m.valid ? "" : "red"}>{m.doc}</span>
    ),
    Сертификаты: m.certificates?.join(", ") || "—",
    Комплектация: m.equipment || "—",
    Примечание: m.note || "—",
  };
  return (
    <main className="ui-card property">
      <div className="ui-card-heading">Карточка оборудования</div>
      <div className="ui-card-body">
        <h1>{m.model}</h1>
        <h3>{m.description}</h3>
        <Descriptions
          bordered
          column={1}
          items={Object.entries(props).map(([label, children]) => ({
            key: label,
            label,
            children,
          }))}
        />
      </div>
    </main>
  );
}
export default function Invoice({ order: o, eng, rights }) {
  const t = o.totals;
  const fields = {
    model: "Модель\nоборудования",
    qty: "Кол-во, шт.",
    places: "Мест",
    weight: "Масса в инд.\nупаковке, кг",
    group: "Масса в групп.\nупаковке, кг/шт.",
    volume: "Объём,\nм³/шт.",
    gross: "Брутто, кг",
    cube: "Объём, м³",
    ...(rights.commercial && { price: "Цена", cost: "Сумма" }),
    doc: "Разрешительные\nдокументы",
  };
  const info = {
    Инвойс: o.invoice,
    PO: o.po,
    "Дата заявки": date(o.placed),
    ...(rights.commercial && { Сумма: number(o.amount) }),
    Объём: number(t.cube) + " м³",
    "Масса брутто": number(t.gross) + " кг",
    "Грузовых мест": t.places,
    Оборудование: t.qty + " шт.",
  };
  const url = host + base(eng) + "/orders/" + o.id + "/";
  const exports = [
    ...(rights.commercialExport ? [["pl", "PL"]] : []),
    ...(rights.exports
      ? [
          ["stock", "STOCK"],
          ["pivot", "Сводная таблица"],
        ]
      : []),
  ];
  const keys = Object.keys(fields);
  return (
    <>
      <Descriptions
        className="invoice-summary"
        bordered
        column={{ xs: 1, sm: 2, md: 2, lg: 4, xl: 4, xxl: 4 }}
        items={Object.entries(info).map(([label, v]) => ({
          key: label,
          label,
          children: v ?? "—",
        }))}
      />
      <div className="scroll">
        <table className="ui-table details">
          <thead>
            <tr>
              {keys.map((k) => (
                <th key={k} scope="col">
                  {fields[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.line}>
                {keys.map((k) => (
                  <td
                    key={k}
                    className={
                      !i.valid && ["model", "doc"].includes(k) ? "red" : ""
                    }
                  >
                    {k === "model" && rights.properties && Number(i.id) > 0 ? (
                      <a
                        target="_blank"
                        rel="noopener"
                        href={modelUrl(i.id, eng)}
                      >
                        {i.model}
                      </a>
                    ) : typeof i[k] === "number" ? (
                      number(i[k])
                    ) : (
                      i[k]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              {keys.map((k) => (
                <td key={k}>
                  {k === "model"
                    ? "Итого моделей · " + t.models
                    : [
                          "qty",
                          "places",
                          "weight",
                          "gross",
                          "cube",
                          "cost",
                        ].includes(k)
                      ? number(t[k])
                      : null}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {!!exports.length && (
        <div className="row end">
          {exports.map(([kind, title]) => (
            <Button key={kind} href={url + kind} icon={<Download />}>
              {title}
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
