export const PAGE_SIZE = 25;

export function parsePage(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

export function pageRange(page: number, pageSize: number = PAGE_SIZE): { from: number; to: number } {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function totalPages(total: number | null, pageSize: number = PAGE_SIZE): number {
  if (!total || total <= 0) return 1;
  return Math.ceil(total / pageSize);
}

/** Strip characters that would break a PostgREST .or() filter or act as wildcards. */
export function sanitizeSearch(raw: string | string[] | undefined): string {
  const q = (Array.isArray(raw) ? raw[0] : raw) ?? '';
  return q.replace(/[,()%_\\*]/g, ' ').trim().slice(0, 80);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

export function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
