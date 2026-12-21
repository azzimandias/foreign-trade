import { useRef, useState } from "react";
import { App } from "antd";
import { EditorContent, useEditor } from "@tiptap/react";
import { Extension } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { TableKit } from "@tiptap/extension-table";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { api, asForm, host, errorText } from "./api";
import { clean } from "./Html";
import { EditorSkeleton } from "./Loading";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignRight,
  AlignCenter,
  AlignJustify,
  List,
  ListOrdered,
  Link,
  ImagePlus,
  Paperclip,
  RemoveFormatting,
  Undo,
  Redo,
} from "lucide-react";

// Сохраняем размеры, отступы и цвета из старых документов ERP.
const documentStyles = Extension.create({
  name: "documentStyles",
  addGlobalAttributes() {
    return [
      {
        types: [
          "table",
          "tableCell",
          "tableHeader",
          "tableRow",
          "paragraph",
          "heading",
          "image",
        ],
        attributes: {
          layout: {
            default: null,
            parseHTML: (element) => {
              const style = element.style;
              return [...style]
                .filter((key) =>
                  /^(width|height|margin|margin-left|margin-bottom|padding-left|line-height|background-color|color|font-size|font-family)$/.test(
                    key,
                  ),
                )
                .map((key) => key + ": " + style.getPropertyValue(key))
                .join("; ");
            },
            renderHTML: ({ layout }) => (layout ? { style: layout } : {}),
          },
        },
      },
    ];
  },
});

const extensions = [
  StarterKit.configure({
    link: { openOnClick: false, autolink: false, linkOnPaste: false },
    trailingNode: false,
  }),
  TextStyleKit,
  TextAlign.configure({
    types: ["heading", "paragraph", "tableCell", "tableHeader"],
  }),
  // В старых памятках есть встроенные изображения. Новые загружаем в ERP.
  Image.configure({ inline: true, allowBase64: true }),
  // Стандартный TableView сбрасывает заданную в HTML ширину таблицы.
  TableKit.configure({ table: { View: null } }),
  Subscript,
  Superscript,
  documentStyles,
];
const fonts = [
  "Segoe UI",
  "Arial",
  "Calibri",
  "Georgia",
  "Times New Roman",
  "Courier New",
];
const sizes = [10, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 48];
const marks = [
  ["bold", "Жирный", Bold, "toggleBold"],
  ["italic", "Курсив", Italic, "toggleItalic"],
  ["underline", "Подчёркнутый", Underline, "toggleUnderline"],
  ["strike", "Зачёркнутый", Strikethrough, "toggleStrike"],
  ["orderedList", "Нумерация", ListOrdered, "toggleOrderedList"],
  ["bulletList", "Маркеры", List, "toggleBulletList"],
];
const alignments = [
  ["left", "По левому краю", AlignLeft],
  ["center", "По центру", AlignCenter],
  ["right", "По правому краю", AlignRight],
  ["justify", "По ширине", AlignJustify],
];
function Tool({ title, icon: Icon, active, disabled, onClick }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon />
    </button>
  );
}

function linkContent(href, text) {
  return { type: "text", text, marks: [{ type: "link", attrs: { href } }] };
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
  const [loading, setLoading] = useState(false);
  const [initial] = useState(() => clean(value, { forEditor: true }));
  const file = useRef();
  const documentFile = useRef();
  const allowed = id != null;
  const editor = useEditor({
    content: initial,
    extensions,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: "rich",
        role: "textbox",
        "aria-label": label,
        "aria-multiline": "true",
      },
      transformPastedHTML: (html) => {
        const safe = clean(html, { forEditor: true });
        if (/<img[^>]+src="\s*data:/i.test(safe)) {
          message.warning("Вставьте изображение отдельным файлом");
          return "";
        }
        return safe;
      },
      handleDOMEvents: {
        paste: (_, event) => {
          const data = event.clipboardData;
          if (!data?.files.length) return false;
          event.preventDefault();
          insertFile(data.files[0], true);
          return true;
        },
        drop: (_, event) => {
          if (!event.dataTransfer?.files.length) return false;
          event.preventDefault();
          insertFile(event.dataTransfer.files[0], true);
          return true;
        },
      },
    },
    onUpdate({ editor }) {
      const html = editor.getHTML();
      onChange(
        editor.getText().trim() || /<(img|table|hr)\b/i.test(html)
          ? clean(html)
          : "",
      );
    },
  });
  if (!editor) return <EditorSkeleton />;
  const chain = () => editor.chain().focus();

  async function insertFile(item, image) {
    if (!item || loading) return;
    if (!allowed) return message.info("Сначала сохраните задолженность");
    if (item.size > 20 * 1024 * 1024)
      return message.error("Размер файла превышает 20 МиБ");
    setLoading(true);
    onUploading(true);
    try {
      const { url, name, bytes } = await api.post(
        "/api/import/data/v2/assets/" + scope + "/" + id,
        asForm({ file: item }),
      );
      if (editor.isDestroyed) return;
      if (image && item.type.startsWith("image/")) {
        chain()
          .setImage({
            src:
              bytes == null
                ? host + url
                : "data:" + item.type + ";base64," + bytes,
            alt: name,
          })
          .run();
      } else {
        chain()
          .insertContent(
            linkContent(
              bytes == null ? host + url : "#demo-file-" + bytes,
              name,
            ),
          )
          .unsetMark("link")
          .run();
      }
    } catch (error) {
      message.error(errorText(error));
    } finally {
      setLoading(false);
      onUploading(false);
    }
  }

  function editLink() {
    const current = editor.getAttributes("link").href;
    const input = window.prompt("Адрес ссылки", current || "https://");
    if (input === null) return;
    const href = input.trim();
    if (!href) return chain().extendMarkRange("link").unsetLink().run();
    if (!/^(https?:\/\/|mailto:)/i.test(href))
      return message.warning("Укажите ссылку с http://, https:// или mailto:");
    if (!current && editor.state.selection.empty)
      return chain()
        .insertContent(linkContent(href, href))
        .unsetMark("link")
        .run();
    chain().extendMarkRange("link").setLink({ href }).run();
  }

  const style = editor.getAttributes("textStyle");
  return (
    <div className="editor">
      <div className="toolbar row" role="group" aria-label="Форматирование">
        <select
          aria-label="Стиль"
          value={editor.getAttributes("heading").level ?? 0}
          onChange={(e) => {
            const level = Number(e.target.value);
            if (level) chain().setHeading({ level }).run();
            else chain().setParagraph().run();
          }}
        >
          <option value="0">Абзац</option>
          {[1, 2, 3, 4, 5, 6].map((level) => (
            <option key={level} value={level}>
              Заголовок {level}
            </option>
          ))}
        </select>
        <select
          aria-label="Шрифт"
          value={style.fontFamily?.replace(/["']/g, "") || ""}
          onChange={(e) =>
            e.target.value
              ? chain().setFontFamily(e.target.value).run()
              : chain().unsetFontFamily().run()
          }
        >
          <option value="">Шрифт</option>
          {fonts.map((font) => (
            <option key={font}>{font}</option>
          ))}
        </select>
        <select
          aria-label="Размер"
          value={style.fontSize || ""}
          onChange={(e) =>
            e.target.value
              ? chain().setFontSize(e.target.value).run()
              : chain().unsetFontSize().run()
          }
        >
          <option value="">Размер</option>
          {sizes.map((size) => (
            <option key={size} value={size + "px"}>
              {size} px
            </option>
          ))}
        </select>
        <input
          type="color"
          title="Цвет текста"
          aria-label="Цвет текста"
          defaultValue="#182433"
          onChange={(e) => chain().setColor(e.target.value).run()}
        />
        <input
          type="color"
          title="Фон текста"
          aria-label="Фон текста"
          defaultValue="#fff092"
          onChange={(e) => chain().setBackgroundColor(e.target.value).run()}
        />
        {marks.map(([mark, title, icon, command]) => (
          <Tool
            key={mark}
            {...{ title, icon }}
            active={editor.isActive(mark)}
            onClick={() => chain()[command]().run()}
          />
        ))}
        {alignments.map(([textAlign, title, icon]) => (
          <Tool
            key={textAlign}
            {...{ title, icon }}
            active={editor.isActive({ textAlign })}
            onClick={() => chain().setTextAlign(textAlign).run()}
          />
        ))}
        <Tool
          title="Ссылка"
          icon={Link}
          active={editor.isActive("link")}
          onClick={editLink}
        />
        <Tool
          title="Изображение"
          icon={ImagePlus}
          disabled={!allowed || loading}
          onClick={() => file.current.click()}
        />
        <Tool
          title="Прикрепить документ"
          icon={Paperclip}
          disabled={!allowed || loading}
          onClick={() => documentFile.current.click()}
        />
        <Tool
          title="Очистить форматирование"
          icon={RemoveFormatting}
          onClick={() => chain().unsetAllMarks().clearNodes().run()}
        />
        <Tool
          title="Отменить действие"
          icon={Undo}
          disabled={!editor.can().undo()}
          onClick={() => chain().undo().run()}
        />
        <Tool
          title="Повторить"
          icon={Redo}
          disabled={!editor.can().redo()}
          onClick={() => chain().redo().run()}
        />
        {loading && (
          <span
            className="placeholder uploading-file"
            role="status"
            aria-label="Загрузка файла"
          />
        )}
        <input
          hidden
          ref={documentFile}
          type="file"
          onChange={(e) => {
            insertFile(e.target.files[0], false);
            e.target.value = "";
          }}
        />
        <input
          hidden
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={(e) => {
            insertFile(e.target.files[0], true);
            e.target.value = "";
          }}
        />
      </div>
      <EditorContent className="editor-content" editor={editor} />
    </div>
  );
}
