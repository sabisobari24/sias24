import { DigitalBook, LibraryBookCategory, LibraryBookLoan } from '../../types';

export const LIBRARY_BOOK_CATEGORIES: LibraryBookCategory[] = [
  'Buku Pelajaran',
  'Fiksi & Sastra',
  'Ensiklopedia & Referensi',
  'Sains & Teknologi',
  'Sejarah & Budaya',
  'Pengembangan Diri',
  'Keagamaan',
  'Lainnya',
];

export const TARGET_GRADE_OPTIONS: NonNullable<DigitalBook['targetGrade']>[] = [
  'Semua Kelas',
  'Kelas 7',
  'Kelas 8',
  'Kelas 9',
];

export function extractGoogleDriveFileId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const fileDMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileDMatch?.[1]) return fileDMatch[1];
  const docsDMatch = trimmed.match(/docs\.google\.com\/(?:file|document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
  if (docsDMatch?.[1]) return docsDMatch[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch?.[1] && trimmed.includes('google.com')) return idParamMatch[1];
  return null;
}

export function getBookReaderEmbedUrl(book: DigitalBook): string | null {
  const url = (book.fileUrl || '').trim();
  if (!url) return null;
  if (url.startsWith('data:application/pdf')) return url;
  const driveId = extractGoogleDriveFileId(url);
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/preview`;
  }
  if (/\.pdf(\?.*)?$/i.test(url)) {
    return url;
  }
  return null;
}

export function getBookExternalUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '#';
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/view`;
  }
  return trimmed;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const base = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getEffectiveLoanStatus(
  loan: LibraryBookLoan,
  todayIso: string = getTodayIsoDate()
): LibraryBookLoan['status'] {
  if (loan.status === 'Dikembalikan' || loan.status === 'Hilang/Rusak') {
    return loan.status;
  }
  if (loan.dueDate && loan.dueDate < todayIso) {
    return 'Terlambat';
  }
  return loan.status || 'Dipinjam';
}

export function getOverdueDays(
  dueDate: string,
  todayIso: string = getTodayIsoDate()
): number {
  if (!dueDate || dueDate >= todayIso) return 0;
  const due = new Date(`${dueDate}T00:00:00`);
  const today = new Date(`${todayIso}T00:00:00`);
  const diff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export function formatIndonesianDate(isoDate?: string): string {
  if (!isoDate) return '-';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
