import { useLocation } from "react-router-dom";
import { Skeleton } from "antd";

export function ModelSkeleton() {
  return (
    <main
      className="ui-card property"
      aria-busy="true"
      aria-label="Загрузка оборудования"
    >
      <div className="ui-card-heading">
        <span className="placeholder" />
      </div>
      <div className="ui-card-body">
        <Skeleton active paragraph={{ rows: 11 }} />
      </div>
    </main>
  );
}

function TableSkeleton({ widths, rows = 50 }) {
  return (
    <div className="scroll">
      <table className="ui-table loading-table">
        <colgroup>
          {widths.map((width, i) => (
            <col key={i} style={{ width: width + "%" }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {widths.map((_, i) => (
              <th key={i}>
                <span className="placeholder" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, row) => (
            <tr key={row}>
              {widths.map((width, i) => (
                <td key={i}>
                  <span
                    className={width <= 6 ? "placeholder icon" : "placeholder"}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bars({ count }) {
  return Array.from({ length: count }, (_, i) => (
    <span className="placeholder" key={i} />
  ));
}

export function EditorSkeleton() {
  return (
    <div
      className="loading-editor"
      role="status"
      aria-label="Загрузка редактора"
    >
      <div className="row">
        <Bars count={9} />
      </div>
      <Skeleton active title={false} paragraph={{ rows: 4 }} />
    </div>
  );
}

export function DialogSkeleton({ kind, manual, rights, showAmounts }) {
  const invoice = kind === "invoice";
  const design = kind === "design";
  const debts = kind === "debts";
  const editable = manual ? rights.manuals[kind] : rights.reports;
  return (
    <div
      className="dialog-loading"
      role="status"
      aria-label="Загрузка содержимого"
      aria-busy="true"
    >
      {invoice ? (
        <>
          <div className="loading-summary">
            <Bars count={showAmounts ? 8 : 7} />
          </div>
          <TableSkeleton
            rows={4}
            widths={[
              13,
              7,
              7,
              9,
              9,
              8,
              8,
              8,
              ...(showAmounts ? [8, 8] : []),
              15,
            ]}
          />
          {(rights.exports || rights.commercialExport) && (
            <div className="row end">
              <Bars
                count={
                  (rights.exports ? 2 : 0) + Number(!!rights.commercialExport)
                }
              />
            </div>
          )}
        </>
      ) : design ? (
        <>
          <div className="row">
            <Bars count={1} />
          </div>
          <div className="loading-folders">
            <Bars count={4} />
          </div>
          {rights.files && (
            <div className="row end">
              <Bars count={2} />
            </div>
          )}
        </>
      ) : debts ? (
        <>
          <div className="row">
            <Bars count={1} />
          </div>
          <div className="ui-card">
            <div className="ui-card-heading">
              <Bars count={1} />
            </div>
            <div className="ui-card-body">
              <Skeleton active paragraph={{ rows: 2 }} />
            </div>
          </div>
        </>
      ) : (
        <>
          {!manual && kind === "conditions" && (
            <div className="row">
              <Bars count={2} />
            </div>
          )}
          <Skeleton
            active
            title={manual}
            paragraph={{ rows: manual ? 8 : 3 }}
          />
          {(editable || kind === "conditions") && (
            <div className="row end">
              <Bars count={1} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function PageSkeleton({ eng }) {
  const { pathname, hash, search } = useLocation();
  if (pathname.includes("/models/") || hash.startsWith("#model/"))
    return <ModelSkeleton />;
  const engineering =
    eng ?? (pathname.startsWith("/engineering") || hash === "#engineering");
  const params = new URLSearchParams(search);
  const widths = engineering
    ? [10, 14, 11, 6, 4, 10, 16, 15, 10, 4]
    : [10, 11, 10, 6, 4, 10, 10, 10, 14, 10, 5];
  if (Number(params.get("model")) > 0) widths.unshift(5);
  return (
    <div
      className="workspace-loading"
      role="status"
      aria-label="Загрузка заказов"
      aria-busy="true"
    >
      <header className="ui-topmenu" aria-hidden="true">
        <span className="placeholder home" />
        <nav>
          <span className="placeholder" />
          <span className="placeholder" />
          <span className="placeholder" />
        </nav>
        <span className="placeholder profile" />
      </header>
      <div
        className="ui-pagebar ui-pagebar--centered orders-bar"
        aria-hidden="true"
      >
        <div className="row controls">
          <span className="placeholder" />
          <span className="placeholder" />
        </div>
        <h1>
          <span className="placeholder" />
        </h1>
        <div
          className={"row searches" + (engineering ? " engineer-search" : "")}
        >
          {engineering && <span className="placeholder grouping" />}
          <span className="placeholder search" />
          {!engineering && (
            <>
              <span className="placeholder search" />
              <span className="placeholder commercial-warning" />
            </>
          )}
        </div>
      </div>
      <main className="gridview" aria-hidden="true">
        {params.get("filters") === "1" && (
          <aside className="filters">
            <div className="filter-heading">
              <span className="placeholder" />
            </div>
            <div className="filter-fields">
              <span className="placeholder" />
              <span className="placeholder" />
              <span className="placeholder" />
            </div>
          </aside>
        )}
        <TableSkeleton widths={widths} />
        <footer className="ui-pagination">
          <span className="placeholder" />
          <span className="placeholder" />
        </footer>
      </main>
    </div>
  );
}
