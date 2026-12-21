import axios from "axios";

export const host = location.protocol + "//" + location.hostname;
export const base = (eng) =>
  "/import/data/v2/" + (eng ? "engineering" : "trade");
export const api = axios.create({
  baseURL: host,
  timeout: 300000,
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
});

const sessionPath = "/api/usda";
const local = location.hostname === "localhost";
export let demoMode = false;

export async function loadSession(signal) {
  if (!local) return api.get(sessionPath, { signal });
  try {
    const session = await api.get(sessionPath, { signal, timeout: 5000 });
    if (
      session?.user &&
      Array.isArray(session.acls) &&
      session.acls.some((id) => [98, 120, 127].includes(Number(id)))
    )
      return session;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
  }
  const demo = await import("./demo");
  signal.throwIfAborted();
  api.defaults.adapter = demo.adapter;
  demoMode = true;
  return demo.session;
}

api.interceptors.response.use(
  ({ data, headers }) => {
    if (!headers["content-type"]?.includes("application/json"))
      throw new Error("ERP вернула неожиданный ответ.");
    return data;
  },
  (error) => {
    if (local && error.config?.url === sessionPath)
      return Promise.reject(error);
    const { status, data } = error.response || {};
    if (
      status === 401 ||
      status === 419 ||
      (status === 403 && data?.message === "Неверный токен")
    ) {
      location.replace(host + "/login");
    }
    return Promise.reject(error);
  },
);

export function errorText(error) {
  if (!error.response)
    return axios.isAxiosError(error)
      ? "Сервер ERP недоступен. Проверьте подключение."
      : error.message;
  const { status, data } = error.response;
  if (status === 403) return "Недостаточно прав для этого действия.";
  if (status === 401 || status === 419) return "Требуется вход в ERP.";
  if (status === 404) return "Запись или файл не найдены в ERP.";
  if (status === 413) return "Файл слишком большой.";
  if (status === 409 || status === 422)
    return (
      Object.values(data.errors || {}).flat()[0] ||
      data.message ||
      "Проверьте введённые данные."
    );
  return "Ошибка ERP (" + status + "). Попробуйте ещё раз.";
}

export function asForm(values) {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value))
      value.forEach((item) => form.append(key + "[]", item));
    else if (value != null) form.append(key, value);
  }
  return form;
}
