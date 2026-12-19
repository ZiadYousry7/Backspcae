'use client';
export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const downloadText = (name: string, text: string, type = 'text/plain') => downloadBlob(name, new Blob([text], { type: `${type};charset=utf-8` }));
