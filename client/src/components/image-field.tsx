import { useId, useRef, useState } from 'react';
import { usePreview } from '../hooks/use-preview';

interface ImageFieldProps {
  label: string;
  file?: File;
  onChange: (file?: File) => void;
  accept: string;
  allowedMimeTypes?: string[];
  maxSizeBytes?: number;
  disabled?: boolean;
}

export function ImageField({
  label,
  file,
  onChange,
  accept,
  allowedMimeTypes,
  maxSizeBytes,
  disabled = false,
}: ImageFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const preview = usePreview(file);
  const [dragging, setDragging] = useState(false);
  const [validationError, setValidationError] = useState('');

  function choose(files: FileList | File[]) {
    if (disabled) return;
    if (files.length !== 1) {
      setValidationError('Choose exactly one screenshot at a time.');
      return;
    }
    const next = files[0];
    if (allowedMimeTypes && !allowedMimeTypes.includes(next.type)) {
      setValidationError(`Unsupported file type. Choose ${allowedMimeTypes.join(' or ')}.`);
      return;
    }
    if (maxSizeBytes !== undefined && next.size > maxSizeBytes) {
      setValidationError(`File is too large. Maximum size is ${formatBytes(maxSizeBytes)}.`);
      return;
    }
    setValidationError('');
    onChange(next);
  }

  function remove() {
    if (disabled) return;
    setValidationError('');
    onChange(undefined);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <section className="image-field">
      <label htmlFor={inputId} className="image-field__label">{label}</label>
      <div
        className={`image-dropzone${dragging ? ' image-dropzone--active' : ''}`}
        onDragEnter={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          const related = event.relatedTarget;
          if (!(related instanceof Node) || !event.currentTarget.contains(related)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          className="visually-hidden"
          type="file"
          accept={accept}
          disabled={disabled}
          onChange={(event) => {
            if (event.target.files) choose(event.target.files);
            event.target.value = '';
          }}
        />
        {!file && <p>Drag and drop one screenshot here, or choose a file.</p>}
        <button type="button" className="secondary-button" disabled={disabled} onClick={() => inputRef.current?.click()}>
          {file ? 'Replace image' : 'Choose image'}
        </button>
      </div>

      {validationError && <p className="field-error" role="alert">{validationError}</p>}
      {file && (
        <div className="image-preview">
          {preview && <img src={preview} alt={`${label} preview`} />}
          <div className="image-preview__meta">
            <span>{file.name}</span>
            <span>{formatBytes(file.size)}</span>
            <button type="button" className="text-button" disabled={disabled} onClick={remove}>Remove image</button>
          </div>
        </div>
      )}
    </section>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1) return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
