"use client";

import type { ChangeEvent } from "react";

interface UploadDropzoneProps {
  onFileSelected: (filename: string) => void;
  disabled?: boolean;
}

/**
 * The guaranteed capture path on every platform (UX-SPEC §2a) — a real
 * `<input type="file">`, never disabled based on feature detection (that's
 * the record button's job, not built here — see PLAN.md's cut order).
 *
 * Mock-mode note: real audio bytes are never decoded pre-window (no
 * Speechmatics key exists yet); the mock transcriber maps the filename to a
 * fixture transcript (`inferFixtureIdFromFilename`). This keeps a genuine
 * upload interaction working end to end without a live provider.
 */
export function UploadDropzone({ onFileSelected, disabled = false }: UploadDropzoneProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onFileSelected(file.name);
  }

  return (
    <div className="upload-dropzone">
      <label htmlFor="capture-file-input" className="upload-dropzone__label">
        <span aria-hidden="true">⬆</span> Upload audio file
      </label>
      <p className="upload-dropzone__hint">Drop a file or click to browse. .m4a .wav .mp3</p>
      <input
        id="capture-file-input"
        type="file"
        accept="audio/*,.m4a,.wav,.mp3"
        onChange={handleChange}
        disabled={disabled}
      />
    </div>
  );
}
