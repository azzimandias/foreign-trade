import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";
import { api, base, host, errorText, loadSession, demoMode } from "./api";

import {
  Button,
  Result,
  ConfigProvider,
  Modal,
  Dropdown,
  App as AntApp,
} from "antd";
import ru from "antd/locale/ru_RU";
import {
  HomeOutlined,
  ShoppingOutlined,
  ToolOutlined,
  ReadOutlined,
} from "@ant-design/icons";
import { FileText, FolderOpen } from "lucide-react";
import Orders, { modelPath, sectionPath } from "./Orders";
import { PageSkeleton, ModelSkeleton, DialogSkeleton } from "./Loading";
import Invoice from "./Invoice";
import Model from "./Model";
import { titles, states } from "./data";
import "./app.css";
import "./assets/common-theme.css";
const Files = lazy(() => import("./Files"));
const Debts = lazy(() =>
  import("./Documents").then((m) => ({ default: m.Debts })),
);
const Document = lazy(() =>
  import("./Documents").then((m) => ({ default: m.Document })),
);
const dialogs = {
  invoice: "Состав заказа",
  conditions: "Особые условия",
  design: "Дизайн-макеты",
  debts: "Финансовые задолженности. Брак продукции",
  report: "Отчёт по поступившему грузу",
  legend: "Обозначения",
};
function Legend() {
  return (
    <>
      <b>ОС · Особые условия</b>
      {states.map((s, i) => (
        <div className="row" key={s}>
          <span className={"badge s" + i}>
            <FileText />
          </span>
          {s}
        </div>
      ))}
      <div>Плюс означает, что особые условия ещё не заполнены.</div>
      <div className="row">
        <FolderOpen className="filled" />
        ДМ · Загружены файлы дизайн-макетов
      </div>
      <div className="row">
        <FileText className="filled" />
        Синий значок отчёта означает, что отчёт заполнен.
      </div>
      <div>
        <b className="red">Красный PO или поставщик</b> · По инвойсу есть запись
        о долге или браке
      </div>
    </>
  );
}
function useData(path) {
  const [state, setState] = useState({});
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const request =
      path === loadSession
        ? loadSession(controller.signal)
        : api.get(path, { signal: controller.signal, showSkeleton: true });
    request
      .then((data) => setState({ path, data }))
      .catch((error) => {
        if (!controller.signal.aborted) setState({ path, error });
      });
    return () => controller.abort();
  }, [path]);
  return [state.path === path ? state : {}, (data) => setState({ path, data })];
}

function Failure({ error }) {
  return (
    <Result
      status="warning"
      title={errorText(error)}
      extra={<Button onClick={() => location.reload()}>Повторить</Button>}
    />
  );
}
function App() {
  const [{ data: session, error }] = useData(loadSession);
  const { hash, search } = useLocation();
  if (error) return <Failure error={error} />;
  if (!session) return <PageSkeleton />;
  const acl = Array.isArray(session.acls) ? session.acls.map(Number) : [];
  const trade = acl.includes(98),
    engineering = acl.includes(120) || (!trade && acl.includes(127));
  if (!trade && !engineering)
    return (
      <Result
        status="403"
        title="Нет доступа к модулю ВЭД"
        extra={<Button href={host}>На главную ERP</Button>}
      />
    );
  const home = sectionPath(!trade);
  const legacyModel = hash.match(/^#model\/(\d+)\/(engineering|trade)$/);
  if (legacyModel || hash === "#orders" || hash === "#engineering") {
    const eng = !trade || (engineering && hash.endsWith("engineering"));
    const pathname = legacyModel
      ? modelPath(legacyModel[1], eng)
      : sectionPath(eng);
    return <Navigate replace to={{ pathname, search }} />;
  }
  return (
    <Routes>
      {[false, true].map(
        (eng) =>
          (eng ? engineering : trade) && (
            <Route key={sectionPath(eng)} path={sectionPath(eng)}>
              <Route path="models/:modelId" element={<Equipment eng={eng} />} />
              <Route
                element={
                  <Workspace
                    key={sectionPath(eng)}
                    {...{ trade, engineering, eng }}
                    user={session.user}
                  />
                }
              >
                <Route index element={null} />
                <Route path="legend" element={<Dialog legend />} />
                <Route path="manuals/:manualKey" element={<Dialog />} />
                <Route path=":id/:kind" element={<Dialog />} />
              </Route>
            </Route>
          ),
      )}
      <Route
        path="*"
        element={<Navigate replace to={{ pathname: home, search }} />}
      />
    </Routes>
  );
}
function Equipment({ eng }) {
  const { modelId } = useParams();
  const path = /^[1-9]\d*$/.test(modelId)
    ? base(eng) + "/models/" + modelId
    : null;
  const [{ data, error }, setData] = useData(path);
  if (!path) return <Navigate replace to={sectionPath(eng)} />;
  return error ? (
    <Failure error={error} />
  ) : data ? (
    <Model key={path} m={data} eng={eng} path={path} onSaved={setData} />
  ) : (
    <ModelSkeleton />
  );
}
function Workspace({ trade, engineering, eng, user }) {
  const [hideAmounts, setHideAmounts] = useState(false);
  const navigate = useNavigate();
  const { search } = useLocation();
  const path = base(eng) + "/orders";
  const [{ data, error }, setData] = useData(path);
  useEffect(() => {
    document.title = eng ? "ВЭД · Особые условия" : "ВЭД · Заказы";
  }, [eng]);
  if (error) return <Failure error={error} />;
  if (!data) return <PageSkeleton eng={eng} />;
  const { orders, rights } = data;
  const showAmounts = rights.commercial && !hideAmounts;
  const name = [user.surname, user.name].filter(Boolean).join(" ") || "Профиль";
  function open(kind, id, manual = false) {
    const target = manual ? "manuals/" + kind : id ? id + "/" + kind : kind;
    navigate(
      { pathname: sectionPath(eng) + "/" + target, search },
      { state: { fromList: true } },
    );
  }
  const refresh = async () => {
    const fresh = await api.get(path);
    setData(fresh);
  };
  const menu = Object.keys(titles)
    .filter((key) => Object.hasOwn(rights.manuals, key))
    .map((key) => ({ key, label: titles[key] }));
  return (
    <>
      <header className="ui-topmenu">
        <div className="ui-topmenu-brand">
          <a
            href={`${location.protocol}//${location.hostname}/`}
            aria-label="Домой"
            title="Домой"
          >
            <HomeOutlined />
          </a>
          <strong>ВЭД</strong>
        </div>
        <nav aria-label="Разделы ВЭД">
          {trade && (
            <Link
              to={"/orders" + (!eng ? search : "")}
              aria-current={!eng ? "page" : undefined}
            >
              <ShoppingOutlined />
              Заказы
            </Link>
          )}
          {engineering && (
            <Link
              to={"/engineering" + (eng ? search : "")}
              aria-current={eng ? "page" : undefined}
            >
              <ToolOutlined />
              Особые условия
            </Link>
          )}
          {!!menu.length && (
            <Dropdown
              trigger={["hover", "click"]}
              menu={{
                items: menu,
                onClick: ({ key }) => open(key, undefined, true),
              }}
            >
              <button
                className="manuals-trigger"
                aria-label="Памятки и инструкции"
              >
                <ReadOutlined />
                <span className="long">Памятки и инструкции</span>
                <span className="manuals-alert" aria-hidden="true">
                  !
                </span>
              </button>
            </Dropdown>
          )}
        </nav>
        <div className="ui-topmenu-actions">
          {demoMode ? (
            <button
              onClick={() => location.reload()}
              title="Повторить подключение к ERP"
            >
              <span>
                Демо<span className="demo-detail"> · Локально</span>
              </span>
            </button>
          ) : (
            <Dropdown
              trigger={["hover", "click"]}
              menu={{
                items: [
                  {
                    key: "logout",
                    label: <a href={host + "/logout"}>Выйти</a>,
                  },
                ],
              }}
            >
              <button
                className="ui-topmenu-user"
                aria-label="Меню пользователя"
              >
                <span className="ui-topmenu-initial">{name[0]}</span>
                <span className="long">{name}</span>
              </button>
            </Dropdown>
          )}
        </div>
      </header>
      <Orders
        {...{ eng, orders, open, rights, showAmounts }}
        toggleAmounts={() => setHideAmounts((hidden) => !hidden)}
      />
      <Outlet context={{ eng, orders, rights, refresh, showAmounts }} />
    </>
  );
}
function DialogBody(props) {
  const [loading, setLoading] = useState(!props.legend);
  const reveal = useCallback((stack) => {
    if (!stack) return;
    const placeholder = stack.previousElementSibling;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLoading(false);
      return;
    }
    const fade = () => {
      setLoading(false);
      stack.animate([{ opacity: 0 }, { opacity: 1 }], 180);
    };
    if (!placeholder) {
      fade();
      return;
    }

    const content = stack.closest(".ant-modal-content");
    const modal = content.closest(".ant-modal");
    const width = modal.offsetWidth;
    const height = content.offsetHeight;
    // Keep the skeleton visible but let the loaded content determine the size.
    placeholder.classList.add("dialog-overlay");
    const targetWidth = modal.offsetWidth;
    const targetHeight = content.offsetHeight;
    if (width === targetWidth && height === targetHeight) {
      fade();
      return;
    }

    stack.inert = true;
    const timing = { duration: 260, easing: "cubic-bezier(.2, 0, .2, 1)" };
    const resize = modal.animate(
      [
        { width: width + "px", minWidth: 0 },
        { width: targetWidth + "px", minWidth: 0 },
      ],
      timing,
    );
    const grow = content.animate(
      [{ height: height + "px" }, { height: targetHeight + "px" }],
      timing,
    );
    grow.onfinish = () => {
      stack.inert = false;
      fade();
    };
    return () => {
      grow.onfinish = null;
      grow.cancel();
      resize.cancel();
    };
  }, []);

  return (
    <>
      {loading && (
        <div className="stack dialog-placeholder">
          <DialogSkeleton {...props} />
        </div>
      )}
      <Suspense fallback={null}>
        {props.legend ? (
          <div className="stack" ref={reveal}>
            <Legend />
          </div>
        ) : (
          <Details {...props} reveal={reveal} />
        )}
      </Suspense>
    </>
  );
}

function Dialog({ legend = false }) {
  const { eng, orders, rights, refresh, showAmounts } = useOutletContext();
  const params = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const manual = !!params.manualKey;
  const kind = legend ? "legend" : (params.manualKey ?? params.kind);
  const order = orders.find((o) => String(o.id) === params.id);
  const list = { pathname: sectionPath(eng), search };
  const allowed = manual
    ? Object.hasOwn(titles, kind) && Object.hasOwn(rights.manuals, kind)
    : legend ||
      (order &&
        Object.hasOwn(dialogs, kind) &&
        kind !== "legend" &&
        (kind !== "debts" || rights.commercial) &&
        (kind !== "report" || (order.actions ?? rights).readReport));
  if (!allowed) return <Navigate replace to={list} />;
  const documentModal =
    manual || ["report", "conditions", "debts"].includes(kind);
  return (
    <Modal
      key={params.id + "/" + kind}
      open
      centered
      className={
        documentModal
          ? `document-modal ${manual ? "manual" : kind}-modal`
          : ["design", "invoice"].includes(kind)
            ? `${kind}-modal`
            : undefined
      }
      width={
        documentModal
          ? "min-content"
          : ({ invoice: "max-content", legend: 520 }[kind] ?? 840)
      }
      onCancel={() =>
        state?.fromList ? navigate(-1) : navigate(list, { replace: true })
      }
      footer={null}
      title={
        manual
          ? titles[kind]
          : dialogs[kind] + (order ? " · " + order.invoice : "")
      }
      maskClosable={false}
    >
      <DialogBody
        {...{ legend, kind, manual, order, eng, rights, refresh, showAmounts }}
      />
    </Modal>
  );
}
function Details({
  kind,
  manual,
  order,
  eng,
  rights,
  refresh,
  reveal,
  showAmounts,
}) {
  const { message } = AntApp.useApp();
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [stale, setStale] = useState(false);
  const root = base(eng) + (manual ? "/manuals/" : "/orders/" + order.id + "/");
  const path = root + kind;
  const [{ data, error }, setData] = useData(path);
  const [related] = useData(kind === "debts" ? root + "related" : null);
  if (error || related.error)
    return (
      <div className="stack" ref={reveal}>
        <Failure error={error || related.error} />
      </div>
    );
  if (!data || (kind === "debts" && !related.data)) return null;
  const actions = data.actions ?? order?.actions ?? rights;
  async function reload() {
    const [detail] = await Promise.all([
      api.get(path),
      manual ? null : refresh(),
    ]);
    setData(detail);
    setRevision((r) => r + 1);
    setStale(false);
  }
  async function change(body, action = kind) {
    if (saving || stale) return false;
    setSaving(true);
    let result;
    try {
      result = await api.post(root + action, body);
      if (manual) setData(result);
      else {
        const [detail] = await Promise.all([api.get(path), refresh()]);
        setData(detail);
      }
      message.success({
        key: "save",
        content: demoMode ? "Сохранено в этом браузере" : "Сохранено в ERP",
      });
      return result;
    } catch (e) {
      if (result) {
        setStale(true);
        message.warning("Изменения сохранены, но данные не обновились.");
        return result;
      }
      if (e.response?.status === 409) {
        message.warning("Статус изменился. Обновляем данные из ERP.");
        try {
          await reload();
        } catch {
          setStale(true);
        }
      } else message.error(errorText(e));
      return false;
    } finally {
      setSaving(false);
    }
  }
  if (stale)
    return (
      <div className="stack">
        <Result
          status="warning"
          title="Не удалось обновить данные"
          extra={
            <Button
              onClick={() => reload().catch((e) => message.error(errorText(e)))}
            >
              Обновить без повторной отправки
            </Button>
          }
        />
      </div>
    );
  const props = {
    order: order ? { ...order, ...data } : null,
    eng,
    rights,
    actions,
    change,
  };
  return (
    <div className="stack" ref={reveal}>
      <fieldset
        key={revision}
        className="detail-form"
        disabled={saving}
        aria-busy={saving}
      >
        {kind === "invoice" ? (
          <Invoice {...props} showAmounts={showAmounts} />
        ) : kind === "design" ? (
          <Files {...props} />
        ) : kind === "debts" ? (
          <Debts
            {...props}
            orders={related.data.orders}
            debts={data.debts}
            staff={data.staff}
            save={change}
          />
        ) : (
          <Document
            {...props}
            kind={kind}
            manuals={{ [kind]: data.text }}
            saveManual={(text) => change({ text })}
          />
        )}
      </fieldset>
    </div>
  );
}
const css = getComputedStyle(document.documentElement);
const token = (name) => css.getPropertyValue("--" + name).trim();
const theme = {
  token: {
    colorPrimary: token("sk-active-button"),
    colorText: token("ui-text"),
    colorBorder: token("ui-border"),
    fontFamily: token("ui-font"),
    fontSize: parseInt(token("ui-text-size")),
    controlHeight: parseInt(token("ui-pagination-size")),
    borderRadius: parseInt(token("ui-pagination-radius")),
    boxShadowSecondary: "0 4px 16px #18243326",
  },
  components: {
    Skeleton: {
      gradientFromColor: token("skeleton-base"),
      gradientToColor: token("skeleton-highlight"),
    },
    Segmented: {
      itemSelectedBg: token("sk-active-button"),
      itemSelectedColor: token("ui-surface"),
    },
  },
};
createRoot(document.getElementById("root")).render(
  <ConfigProvider locale={ru} theme={theme}>
    <AntApp>
      {/* Поля поиска читают значение из URL синхронно с вводом. */}
      <BrowserRouter basename={import.meta.env.BASE_URL} useTransitions={false}>
        <App />
      </BrowserRouter>
    </AntApp>
  </ConfigProvider>,
);
