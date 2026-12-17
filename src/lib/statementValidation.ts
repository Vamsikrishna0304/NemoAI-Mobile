export const maximumStatementBytes = 10 * 1024 * 1024;

export function validatePdfSelection(file: {
  name: string;
  mimeType?: string | null;
  size?: number | null;
}) {
  if (!file.name.toLowerCase().endsWith(".pdf")) return "Choose a file with a .pdf extension.";
  if (file.mimeType && file.mimeType !== "application/pdf") return "The selected file is not identified as a PDF.";
  if (file.size !== undefined && file.size !== null && file.size <= 0) return "The selected PDF is empty.";
  if (file.size !== undefined && file.size !== null && file.size > maximumStatementBytes) {
    return "Choose a PDF smaller than 10 MB.";
  }
  return null;
}

export function formatFileSize(size: number | null) {
  if (size === null) return "Size unavailable";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
