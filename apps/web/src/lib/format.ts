export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function formatDate(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) {
    return 'Just now';
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return `${days}d ago`;
  }
  return formatDate(isoString);
}

export function getFileTypeLabel(mimeType: string, filename: string): string {
  const ext = filename.split('.').pop()?.toUpperCase();
  if (mimeType === 'application/pdf' || ext === 'PDF') {
    return 'PDF';
  }
  if (
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'DOCX' ||
    ext === 'DOC'
  ) {
    return 'DOCX';
  }
  if (
    mimeType ===
      'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    ext === 'PPTX'
  ) {
    return 'PPTX';
  }
  if (
    mimeType ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    ext === 'XLSX' ||
    ext === 'CSV'
  ) {
    return ext === 'CSV' ? 'CSV' : 'XLSX';
  }
  if (mimeType === 'text/markdown' || ext === 'MD') {
    return 'MD';
  }
  if (mimeType === 'text/html' || ext === 'HTML') {
    return 'HTML';
  }
  if (mimeType.startsWith('image/')) {
    return ext ?? 'IMG';
  }
  return ext || 'FILE';
}
