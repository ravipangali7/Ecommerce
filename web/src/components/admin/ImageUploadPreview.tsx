import { useEffect, useRef, useState } from "react";
import colors from "@/constants/colors";

type ImageUploadPreviewProps = {
  label: string;
  selectedFile?: File;
  onFileChange: (file: File | undefined) => void;
  /** When set and no new file is chosen, this URL is shown (e.g. current asset on edit). */
  existingUrl?: string | null;
  accept?: string;
  className?: string;
};

export function ImageUploadPreview({
  label,
  selectedFile,
  onFileChange,
  existingUrl,
  accept = "image/*",
  className,
}: ImageUploadPreviewProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const trimmedExisting = existingUrl != null && String(existingUrl).trim() !== "" ? String(existingUrl) : null;
  const previewSrc = selectedFile && objectUrl ? objectUrl : !selectedFile ? trimmedExisting : null;
  const borderColor = isDragOver ? colors.primary : colors.border;

  return (
    <div className={className ?? "block text-sm space-y-2"}>
      <label className="block space-y-1">
        <span style={{ color: colors.textSecondary }}>{label}</span>
        <div
          className="rounded-lg border border-dashed p-3 transition-colors"
          style={{ borderColor, backgroundColor: isDragOver ? colors.primaryLight : colors.gray50 }}
          onDragOver={e => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={e => {
            e.preventDefault();
            setIsDragOver(false);
            const file = e.dataTransfer.files?.[0];
            if (file) onFileChange(file);
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="h-9 px-3 rounded-lg text-xs font-medium"
              style={{ border: `1px solid ${colors.border}`, backgroundColor: colors.white, color: colors.textPrimary }}
              onClick={() => inputRef.current?.click()}
            >
              Choose file
            </button>
            <span className="text-xs" style={{ color: colors.textMuted }}>
              or drag and drop an image
            </span>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            className="sr-only"
            onChange={e => onFileChange(e.target.files?.[0])}
          />
          {selectedFile && (
            <p className="mt-2 text-xs" style={{ color: colors.textSecondary }}>
              Selected: {selectedFile.name}
            </p>
          )}
        </div>
      </label>
      {previewSrc ? (
        <img
          src={previewSrc}
          alt=""
          className="max-h-48 max-w-full rounded-lg object-contain"
          style={{ border: `1px solid ${colors.border}` }}
          loading="lazy"
        />
      ) : null}
    </div>
  );
}
