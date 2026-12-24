import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { App } from "antd";
import { Jodit } from "jodit";
import "jodit/esm/plugins/justify/justify.js";
import "jodit/esm/plugins/paste/paste.js";
import "jodit/esm/plugins/paste-from-word/paste-from-word.js";
import "jodit/esm/plugins/table-keyboard-navigation/table-keyboard-navigation.js";
import { isHtmlFromWord } from "jodit/esm/core/helpers/checker/is-html-from-word.js";
import {
  readWordListItems,
  wrapWordListItems,
} from "jodit/esm/core/helpers/html/word-lists.js";
import "jodit/es2021/jodit.min.css";
import { api, asForm, host, errorText } from "./api";
import { clean } from "./Html";
import "./Editor.css";

function uploadButton(name, icon, tooltip, input, allowed) {
  return {
    name,
    icon,
    tooltip,
    isDisabled: () => !allowed,
    exec: () => input.current.click(),
  };
}

export default function Editor({
  label,
  value,
  onChange,
  scope,
  id,
  onUploading,
}) {
  const { message } = App.useApp();
  const source = useRef(null);
  const image = useRef(null);
  const attachment = useRef(null);
  const [loading, setLoading] = useState(false);
  const update = useEffectEvent(onChange);
  const uploading = useEffectEvent(onUploading);
  const readValue = useEffectEvent(() => value);

  // Импорт и переход от новой задолженности к сохранённой создают новый
  // экземпляр. Обычный ввод не должен сбрасывать выделение и историю.
  useLayoutEffect(() => {
    const initial = readValue() || "";
    source.current.value = clean(initial, { forEditor: true });
    const editor = Jodit.make(source.current, {
      language: "ru",
      height: "auto",
      minHeight: 0,
      minWidth: 0,
      statusbar: false,
      toolbarSticky: false,
      toolbarAdaptive: false,
      toolbarButtonSize: "small",
      editorClassName: "rich",
      placeholder: "Введите текст или вставьте из Word с помощью Ctrl+V",
      table: { leaveStylesToPage: true },
      link: { processVideoLink: false, processPastedLink: false },
      buttons: [
        "undo",
        "redo",
        "|",
        "paragraph",
        "font",
        "fontsize",
        "|",
        "bold",
        "italic",
        "underline",
        "strikethrough",
        "brush",
        "|",
        "ul",
        "ol",
        "align",
        "|",
        "table",
        "link",
        uploadButton("insertImage", "image", "Изображение", image, id != null),
        uploadButton(
          "attachFile",
          "file",
          "Прикрепить документ",
          attachment,
          id != null,
        ),
        {
          name: "eraser",
          command: "removeFormat",
          tooltip: "Очистить форматирование",
        },
      ],
      controls: {
        undo: { tooltip: "Отменить действие" },
        font: { list: { Calibri: "Calibri", "'Segoe UI'": "Segoe UI" } },
        fontsize: {
          list: [
            8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72,
            96,
          ],
        },
      },
      processPasteFromWord: true,
      askBeforePasteFromWord: false,
      defaultActionOnPasteFromWord: "insert_as_html",
      askBeforePasteHTML: false,
      processPasteHTML: false,
      events: {
        beforePasteInsert: (html) =>
          typeof html === "string" ? clean(html, { forEditor: true }) : html,
      },
    });
    const surface = editor.editor;
    surface.setAttribute("role", "textbox");
    surface.setAttribute("aria-label", label);
    surface.setAttribute("aria-multiline", "true");
    const baseline = editor.value;
    // У Jodit отложенное событие change. Забираем последние символы до
    // нажатия «Сохранить», даже если сразу после ввода ушёл фокус.
    editor.e.on("input blur afterCommand", () => editor.setEditorValue());
    editor.e.on("change", (html) => {
      if (html === baseline) return update(initial);
      const hasContent =
        surface.textContent.trim() || surface.querySelector("img,table,hr");
      update(hasContent ? clean(html) : "");
    });

    let busy = false;
    async function insertFile(item, picture) {
      if (!item || busy) return;
      if (id == null) return message.info("Сначала сохраните задолженность");
      if (item.size > 20 * 1024 * 1024)
        return message.error("Размер файла превышает 20 МиБ");
      busy = true;
      setLoading(true);
      uploading(true);
      try {
        const { url, name, bytes } = await api.post(
          "/api/import/data/v2/assets/" + scope + "/" + id,
          asForm({ file: item }),
        );
        if (editor.isInDestruct) return;
        const isImage = picture && item.type.startsWith("image/");
        const node = document.createElement(isImage ? "img" : "a");
        if (isImage) {
          node.src =
            bytes == null
              ? host + url
              : "data:" + item.type + ";base64," + bytes;
          node.alt = name;
        } else {
          node.href = bytes == null ? host + url : "#demo-file-" + bytes;
          node.textContent = name;
        }
        editor.s.insertNode(node);
      } catch (error) {
        message.error(errorText(error));
      } finally {
        busy = false;
        if (!editor.isInDestruct) {
          setLoading(false);
          uploading(false);
        }
      }
    }

    function chooseFile(event) {
      const input = event.target;
      insertFile(input.files[0], input === image.current);
      input.value = "";
    }

    function transfer(event) {
      const data = event.clipboardData || event.dataTransfer;
      if (!data) return;
      const html = data.getData("text/html");
      const word = isHtmlFromWord(html);
      if (!html && !data.files.length && event.type === "paste") return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === "drop")
        editor.s.insertCursorAtPoint(event.clientX, event.clientY);
      if (data.files.length && !word) return insertFile(data.files[0], true);
      if (!html) {
        editor.s.insertNode(
          document.createTextNode(data.getData("text/plain")),
        );
        return;
      }
      // Очищаем HTML до того, как плагин Word откроет его во временном документе.
      const safe = clean(html, { wordPaste: word, forEditor: !word });
      if (/<img[^>]+src="\s*data:/i.test(safe))
        return message.warning("Вставьте изображение отдельным файлом");
      if (!word) return editor.s.insertHTML(safe);
      // Полный конвертер Word в Jodit вырезает colgroup и округляет pt.
      // Для таблиц используем только его преобразование списков.
      if (/<table\b/i.test(safe)) {
        const template = document.createElement("template");
        template.innerHTML = safe;
        wrapWordListItems(readWordListItems(template.content));
        return editor.s.insertHTML(
          clean(template.innerHTML, { forEditor: true }),
        );
      }
      const markup =
        '<html xmlns:w="urn:schemas-microsoft-com:office:word"><body>' +
        safe +
        "</body></html>";
      editor.e.fire("processHTML", event, markup, {
        html: markup,
        plain: data.getData("text/plain"),
      });
    }

    const inputs = [image.current, attachment.current];
    for (const input of inputs) input.addEventListener("change", chooseFile);
    surface.addEventListener("paste", transfer, true);
    surface.addEventListener("drop", transfer, true);
    return () => {
      for (const input of inputs)
        input.removeEventListener("change", chooseFile);
      surface.removeEventListener("paste", transfer, true);
      surface.removeEventListener("drop", transfer, true);
      if (busy) uploading(false);
      editor.destruct();
    };
  }, [scope, id, label, message]);

  return (
    <div className="editor">
      <textarea ref={source} />
      <input hidden ref={attachment} type="file" />
      <input
        hidden
        ref={image}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
      />
      {loading && (
        <span
          className="placeholder uploading-file"
          role="status"
          aria-label="Загрузка файла"
        />
      )}
    </div>
  );
}
