import { demoMode, host } from "./api";
import DOMPurify from "dompurify";

// Стили из Word и старой ERP действуют только внутри самого документа.
const allowedStyle =
  /^(color|background-color|font-(size|family|weight|style|variant-caps)|text-(align|decoration(-line|-style|-color|-thickness)?|indent|transform)|(letter|word)-spacing|line-height|vertical-align|(min-|max-)?(width|height)|(margin|padding)-(left|right|top|bottom)|border-(collapse|spacing|(left|right|top|bottom)-(width|style|color))|-webkit-border-(horizontal|vertical)-spacing|table-layout|list-style-type|white-space(-collapse)?|text-wrap-mode)$/;

function filterStyle(style) {
  for (const key of [...style]) {
    const value = style.getPropertyValue(key);
    if (
      !allowedStyle.test(key) ||
      /(?:url|expression|var|attr)\s*\(/i.test(value)
    )
      style.removeProperty(key);
    else if (style.getPropertyPriority(key)) style.setProperty(key, value);
  }
}

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.style && node.hasAttribute("style")) filterStyle(node.style);
});

// При вставке или импорте HTML таблица стилей может находиться в <head>.
// Не подключаем её к странице, переносим только простые правила в разметку.
function inlineStyles(html, fragment) {
  if (!/<style[\s>]/i.test(html)) return;
  const template = document.createElement("template");
  template.innerHTML = html;
  const rules = [];
  for (const block of template.content.querySelectorAll("style")) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(block.textContent);
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSStyleRule)) continue;
      filterStyle(rule.style);
      for (const part of rule.selectorText.split(",")) {
        const selector = part.trim();
        if (!/^(?:[a-z][\w-]*)?(?:\.[\w-]+)?$/i.test(selector) || !selector)
          continue;
        const priority =
          (selector.startsWith(".") ? 0 : 1) + (selector.includes(".") ? 2 : 0);
        rules.push({ selector, priority, css: rule.style.cssText });
      }
    }
  }
  const styles = new Map();
  for (const { selector, css } of rules.sort(
    (a, b) => a.priority - b.priority,
  )) {
    for (const node of fragment.querySelectorAll(selector))
      styles.set(node, (styles.get(node) || "") + css);
  }
  for (const [node, css] of styles)
    node.style.cssText = css + node.style.cssText;
}

// CSSOM удаляет mso-list при переносе стилей из <head>. Jodit использует
// это свойство, чтобы отличить элементы списка от их номеров.
function wordListHints(fragment) {
  const hints = new Map();
  for (const node of fragment.querySelectorAll('[style*="mso-list" i]')) {
    const hint = node
      .getAttribute("style")
      .match(/\bmso-list:\s*(?:ignore|l\d+\s+level\d+(?:\s+lfo\d+)?)/i)?.[0];
    if (!hint) continue;
    // В старых отчётах номер уже записан в текст без служебного маркера.
    if (
      node.tagName === "P" &&
      /^\s*\d+[.)]/.test(node.textContent) &&
      !node.querySelector('[style*="mso-list" i]')
    ) {
      node.setAttribute("style", node.style.cssText);
      continue;
    }
    hints.set(node, hint);
  }
  return hints;
}

export function clean(
  html,
  { forEditor = false, display = forEditor, wordPaste = false } = {},
) {
  const fragment = DOMPurify.sanitize(html ?? "", {
    RETURN_DOM_FRAGMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "style",
      "form",
      "input",
      "button",
      "select",
      "textarea",
      "video",
      "audio",
      "source",
    ],
  });
  const hints = wordPaste ? wordListHints(fragment) : [];
  inlineStyles(html, fragment);
  for (const [node, hint] of hints)
    node.setAttribute("style", node.style.cssText + hint);
  for (const el of fragment.querySelectorAll("img[src],a[href]")) {
    const attr = el.tagName === "IMG" ? "src" : "href";
    let url = el.getAttribute(attr);
    if (url.startsWith(host + "/")) url = url.slice(host.length);
    if (/^\.\/ref[12]\.png$/.test(url))
      url = "/api/import/data/v2/illustrations/" + url.slice(2, 6);
    if (/^\/(files\/|api\/import\/data\/v2\/)/.test(url))
      el.setAttribute(attr, display ? host + url : url);
    if (display && attr === "href") {
      if (
        !forEditor &&
        demoMode &&
        /^#demo-file-[a-zA-Z0-9+/]*={0,2}$/.test(url)
      ) {
        el.download = el.textContent;
        el.href =
          "data:application/octet-stream;base64," +
          url.slice("#demo-file-".length);
        continue;
      }
      el.target = "_blank";
      el.rel = "noopener noreferrer";
    }
  }
  if (forEditor || display) normalizeLegacyMarkup(fragment);
  const div = document.createElement("div");
  div.append(fragment);
  return div.innerHTML;
}
export function Html({ value }) {
  return (
    <div
      className="rich"
      dangerouslySetInnerHTML={{ __html: clean(value, { display: true }) }}
    />
  );
}

// Старый редактор сохранял размеры, шрифт и выравнивание как атрибуты HTML.
function length(value) {
  return /^\d+(\.\d+)?$/.test(value) ? value + "px" : value;
}

function normalizeLegacyMarkup(fragment) {
  for (const node of fragment.querySelectorAll(
    "table, tr, td, th, col, colgroup, hr",
  )) {
    const { style } = node;
    for (const key of ["width", "height"]) {
      if (node.hasAttribute(key)) {
        style[key] ||= length(node.getAttribute(key));
        node.removeAttribute(key);
      }
    }
    if (node.bgColor) style.backgroundColor ||= node.bgColor;
    if (node.vAlign) style.verticalAlign ||= node.vAlign;
    if (node.tagName !== "TABLE") continue;
    if (node.align === "center") {
      style.marginLeft ||= "auto";
      style.marginRight ||= "auto";
    }
    if (node.cellSpacing) {
      style.borderSpacing ||= length(node.cellSpacing);
      style.borderCollapse ||=
        node.cellSpacing === "0" ? "collapse" : "separate";
    }
    if (!node.cellPadding && !node.getAttribute("bordercolor")) continue;
    for (const row of node.rows) {
      for (const cell of row.cells) {
        if (node.hasAttribute("bordercolor"))
          cell.style.borderColor ||= node.getAttribute("bordercolor");
        if (node.cellPadding) {
          for (const side of ["Top", "Bottom", "Left", "Right"])
            cell.style["padding" + side] ||= length(node.cellPadding);
        }
      }
    }
  }
  const sizes = ["10px", "13px", "16px", "18px", "24px", "32px", "48px"];
  for (const font of fragment.querySelectorAll("font, small")) {
    const span = document.createElement("span");
    span.style.cssText = font.style.cssText;
    if (font.face) span.style.fontFamily ||= font.face;
    if (font.color) span.style.color ||= font.color;
    if (font.size) span.style.fontSize ||= sizes[Number(font.size) - 1] || "";
    if (font.tagName === "SMALL") span.style.fontSize ||= "smaller";
    span.append(...font.childNodes);
    font.replaceWith(span);
  }
  for (const block of fragment.querySelectorAll("[align], center")) {
    if (block.tagName === "TABLE") continue;
    const align =
      block.tagName === "CENTER" ? "center" : block.getAttribute("align");
    if (align) block.style.textAlign ||= align;
  }
  for (const mark of fragment.querySelectorAll(
    ":is(b, strong, i, em, u, s, strike, sub, sup, a)[style]",
  )) {
    const span = document.createElement("span");
    span.style.cssText = mark.style.cssText;
    span.append(...mark.childNodes);
    mark.removeAttribute("style");
    mark.append(span);
  }
  const blocks = "p,div,center,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,pre,hr";
  for (const block of fragment.querySelectorAll("div, center")) {
    if (block.querySelector(blocks)) continue;
    const p = document.createElement("p");
    p.style.cssText = block.style.cssText;
    p.append(...block.childNodes);
    block.replaceWith(p);
  }
}
