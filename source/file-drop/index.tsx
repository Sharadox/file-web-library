"use client";
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Button } from "@sharadox/interface-web-library/button";
import { ProgressBar } from "@sharadox/interface-web-library/progress-bar";
import { useToast } from "@sharadox/interface-web-library/toast";
import { classNames } from "@sharadox/web-library/class-name";
import { uploadFile } from "@sharadox/file-web-library/file-upload";
import styles from "./index.module.scss";
import type { FileDropProperties } from "@sharadox/file-web-library/file-drop/type";

/** A file on its way: its name and how much of it is sent (0 to 100). */
interface Sending {
  id: number;
  name: string;
  percent: number;
}

/**
 * Where files are added: dropped on the zone or chosen with its button, each uploaded the direct way (`uploadFile`:
 * the server starts it, the browser sends the bytes to the storage, the server checks and completes it), one after
 * another, each with its progress bar. Every result is a notification (done, a refusal explained, a failure), and
 * each stored file is handed to `onUploaded`.
 *
 * @example
 * <FileDrop accept="image/jpeg,image/heic,application/pdf" multiple words={words}
 *   createUpload={startPhotoUpload} completeUpload={completePhotoUpload} onUploaded={(file) => add(file)} />
 */
export function FileDrop({
  accept,
  multiple = false,
  disabled = false,
  words,
  createUpload,
  completeUpload,
  onUploaded,
  send,
  className,
}: FileDropProperties) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState<Sending[]>([]);
  const next = useRef(0);
  const { notify } = useToast();

  const upload = async (files: File[]) => {
    for (const file of files) {
      const id = (next.current += 1);
      setSending((list) => [...list, { id, name: file.name, percent: 0 }]);
      const onProgress = (loaded: number, total: number) =>
        setSending((list) =>
          list.map((one) => (one.id === id ? { ...one, percent: Math.round((loaded / total) * 100) } : one)),
        );
      try {
        const result = await uploadFile(file, { createUpload, completeUpload }, { onProgress, send });
        if (result.uploaded) {
          onUploaded?.(result.file);
          notify(words.done, "success");
        } else notify(words.explain(result.reason), "error");
      } catch {
        notify(words.failed, "error");
      }
      setSending((list) => list.filter((one) => one.id !== id));
    }
  };

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length > 0) await upload(files);
  };
  const over = (event: DragEvent) => {
    event.preventDefault();
    if (!disabled) setDragging(true);
  };
  const dropped = async (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) await upload([...event.dataTransfer.files]);
  };

  return (
    <div
      role="group"
      aria-label={words.title}
      data-dragging={dragging}
      className={classNames(styles.drop, className)}
      onDragEnter={over}
      onDragOver={over}
      onDragLeave={() => setDragging(false)}
      onDrop={dropped}
    >
      <p className={styles.title}>{words.title}</p>
      <p className={styles.hint}>{words.hint}</p>
      <input
        ref={input}
        id={inputId}
        type="file"
        aria-label={words.choose}
        className={styles.input}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        onChange={choose}
      />
      <Button look="secondary" icon="upload" disabled={disabled} onClick={() => input.current!.click()}>
        {words.choose}
      </Button>
      {sending.length > 0 && (
        <ul className={styles.uploads}>
          {sending.map(({ id, name, percent }) => (
            <li key={id}>
              <ProgressBar label={name} value={percent} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
