import { useEffect, useState } from "react";
import { Button, Input, Popconfirm, Upload } from "antd";
import {
  FileText,
  FileImage,
  FileSpreadsheet,
  FileArchive,
  Trash2,
  Folder,
  FolderPlus,
  Download,
  Upload as UploadIcon,
  ChevronRight,
  FolderOpen,
  Paperclip,
} from "lucide-react";
import { host, base, asForm } from "./api";
import { timestamp } from "./data";

export function Attachment({ file, order, eng, folder }) {
  const [localUrl, setUrl] = useState();
  const path = host + base(eng) + "/orders/" + order.id + "/file";
  const params = new URLSearchParams(folder ? { folder, name: file.name } : {});
  const local = file instanceof File;
  const url = local ? localUrl : path + (folder ? "?" + params : "");
  params.set("download", "1");
  useEffect(() => {
    if (!(file instanceof File)) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const Icon = /\.(jpe?g|gif|png|webp|psd|ai|cdr)$/i.test(file.name)
    ? FileImage
    : /\.(xlsx?|csv)$/i.test(file.name)
      ? FileSpreadsheet
      : /\.(zip|7z|rar)$/i.test(file.name)
        ? FileArchive
        : FileText;
  const preview =
    /^(image\/(png|jpeg|gif|webp)|text\/plain|application\/pdf)$/.test(
      file.type,
    );
  return (
    <>
      <a
        href={url}
        download={!local || preview ? undefined : file.name}
        target="_blank"
        rel="noopener"
        className="attachment"
      >
        <Icon />
        {file.name}
      </a>
      <a
        href={local ? url : path + "?" + params}
        title="Скачать"
        download={file.name}
      >
        <Download />
      </a>
    </>
  );
}
export function FilePicker({ setFile, file, order, eng }) {
  return (
    <div className="row">
      {file && <Attachment {...{ file, order, eng }} />}
      <Upload
        showUploadList={false}
        beforeUpload={(f) => {
          setFile(f);
          return false;
        }}
      >
        <Button icon={<Paperclip />}>
          {file ? "Заменить файл" : "Прикрепить файл"}
        </Button>
      </Upload>
    </div>
  );
}
export function Remove({ title, action }) {
  return (
    <Popconfirm
      title={title}
      okText="Удалить"
      cancelText="Отмена"
      onConfirm={action}
    >
      <Button danger type="text" title="Удалить" icon={<Trash2 />} />
    </Popconfirm>
  );
}
function DesignFolder({ item, order, eng, change, can, expanded, setOpen }) {
  const { name: folder, files, readOnly } = item;
  const [pending, setPending] = useState([]);
  const writable = can && !readOnly;
  const names = [...files, ...pending].map((f) => f.name);
  const conflicts = new Set(names).size !== names.length;
  const Icon = expanded ? FolderOpen : Folder;

  async function upload() {
    const body = asForm({
      action: "upload",
      folder,
      files: pending.map((f) => f.originFileObj ?? f),
    });
    if (await change(body)) setPending([]);
  }

  return (
    <section className="design-folder">
      <div className="folder-heading">
        <button
          type="button"
          className="folder-toggle"
          aria-expanded={expanded}
          onClick={() => setOpen(folder, !expanded)}
        >
          <ChevronRight />
          <Icon />
          <span>
            {folder} ({files.length}){readOnly ? " · Только просмотр" : ""}
          </span>
        </button>
        {writable && (
          <Remove
            title="Удалить папку со всем содержимым?"
            action={async () => {
              if (await change({ action: "removeFolder", folder }))
                setOpen(folder, false);
            }}
          />
        )}
      </div>
      {expanded && (
        <div className="folder-contents">
          {files.map((file) => (
            <div className="file" key={file.name}>
              <Attachment {...{ file, order, eng, folder }} />
              {writable && (
                <Remove
                  title="Удалить файл?"
                  action={() =>
                    change({ action: "remove", folder, name: file.name })
                  }
                />
              )}
            </div>
          ))}
          {!files.length && <small>В папке нет файлов</small>}
          {writable && (
            <div className="row folder-upload">
              <Upload
                multiple
                beforeUpload={() => false}
                fileList={pending}
                onChange={({ fileList }) => setPending(fileList)}
              >
                <Button icon={<UploadIcon />}>Выбрать файлы</Button>
              </Upload>
              {conflicts && (
                <span className="red">
                  Имена файлов в одной папке должны отличаться
                </span>
              )}
              {!!pending.length && (
                <Button type="primary" disabled={conflicts} onClick={upload}>
                  Загрузить ({pending.length})
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default function Files({ order, actions, change, eng }) {
  const [expanded, setExpanded] = useState([]);
  const [name, setName] = useState("");
  const can = actions.files;
  const duplicate = order.folders.some(
    (f) => f.name.toLowerCase() === name.trim().toLowerCase(),
  );
  function setOpen(folder, open) {
    setExpanded((prev) =>
      open ? [...prev, folder] : prev.filter((key) => key !== folder),
    );
  }
  async function createFolder() {
    const folder = name.trim();
    if (await change({ action: "create", folder })) {
      setOpen(folder, true);
      setName("");
    }
  }
  return (
    <>
      <div className="row">
        <small>Последнее изменение · {timestamp(order.designDate)}</small>
        {!can && <b>Только просмотр</b>}
      </div>
      <div className="design-folders">
        {order.folders.map((item) => (
          <DesignFolder
            key={item.name}
            expanded={expanded.includes(item.name)}
            {...{ item, order, eng, change, can, setOpen }}
          />
        ))}
        {!order.folders.length && <p>Папок пока нет</p>}
      </div>
      {can && (
        <>
          <div className="row">
            <Input
              className="expand"
              placeholder="Название папки"
              maxLength={70}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              type="primary"
              icon={<FolderPlus />}
              disabled={!name.trim() || duplicate}
              onClick={createFolder}
            >
              Создать папку
            </Button>
          </div>
          {duplicate && <span className="red">Такая папка уже есть</span>}
        </>
      )}
    </>
  );
}
