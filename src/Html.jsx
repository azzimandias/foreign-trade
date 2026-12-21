import { demoMode, host } from "./api";
import DOMPurify from "dompurify";

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (!node.style) return;
  for (const property of [...node.style]) {
    if (
      !/^(color|background-color|font(-[a-z]+)?|text-[a-z-]+|line-height|vertical-align|width|height|margin(-[a-z]+)?|padding(-[a-z]+)?|border(-[a-z]+)*|list-style-type|white-space)$/.test(
        property,
      ) ||
      /url\s*\(/i.test(node.style.getPropertyValue(property))
    )
      node.style.removeProperty(property);
  }
});
export function clean(html, { forEditor = false, display = forEditor } = {}) {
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
  if (forEditor) normalizeLegacyMarkup(fragment);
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

// Старый редактор сохранял шрифт и выравнивание как атрибуты HTML.
function normalizeLegacyMarkup(fragment) {
  const sizes = ["10px", "13px", "16px", "18px", "24px", "32px", "48px"];
  for (const font of fragment.querySelectorAll("font, small")) {
    const span = document.createElement("span");
    span.style.cssText = font.style.cssText;
    if (font.face) span.style.fontFamily = font.face;
    if (font.color) span.style.color = font.color;
    if (font.size) span.style.fontSize = sizes[Number(font.size) - 1] || "";
    if (font.tagName === "SMALL") span.style.fontSize = "smaller";
    span.append(...font.childNodes);
    font.replaceWith(span);
  }
  for (const block of fragment.querySelectorAll("div, center, [align]")) {
    const align =
      block.tagName === "CENTER" ? "center" : block.getAttribute("align");
    if (align) block.style.textAlign = align;
    if (!block.matches("div, center")) continue;
    const children = block.querySelectorAll(
      "p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,pre",
    );
    if (children.length) {
      for (const child of children)
        child.style.textAlign ||= block.style.textAlign;
    } else {
      const p = document.createElement("p");
      p.style.cssText = block.style.cssText;
      p.append(...block.childNodes);
      block.replaceWith(p);
    }
  }
}
