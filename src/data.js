export const titles = {
  memo: "Памятка для ВЭД",
  memoDI: "Должностная инструкция ВЭД",
  memoDIVed: "Инструкция по дизайн-макетам",
  packing: "Регламент маркировки, упаковки и комплектации продукции",
  conditions: "Особые условия и требования к грузу",
  memoDesignLayout: "Требования к дизайн-макетам оборудования и упаковки",
  memoReklForm: "Правила оформления рекламаций",
  interaction: "Порядок взаимодействия инженерного отдела и ВЭД",
};
export const states = [
  "Ожидает инженеров",
  "Ожидает ВЭД",
  "Принято в работу",
  "Отгружено",
];
export const status = (order) => states.indexOf(order.status);
export const number = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("ru-RU", {
        useGrouping: true,
        maximumFractionDigits: 3,
      });
export const date = (s) => (s ? new Date(s).toLocaleDateString("ru-RU") : "—");
export const timestamp = (s) =>
  s
    ? new Date(s).toLocaleString("ru-RU", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
export const quantity = (order, model) =>
  Number(order.quantities?.[model.id] ?? 0);
