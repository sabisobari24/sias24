import React, { useMemo, useState } from 'react';
import {
  DigitalBook,
  LibraryBookLoan,
  SchoolClass,
  Student,
} from '../../types';
import {
  BookOpen,
  BookMarked,
  Search,
  ExternalLink,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
  Library,
} from 'lucide-react';
import { getSchoolClassName } from '../../utils/classUtils';
import { getHighResMediaUrl } from '../../utils/imageHelper';
import {
  LIBRARY_BOOK_CATEGORIES,
  TARGET_GRADE_OPTIONS,
  getBookReaderEmbedUrl,
  getBookExternalUrl,
  getTodayIsoDate,
  getEffectiveLoanStatus,
  getOverdueDays,
  formatIndonesianDate,
} from './libraryHelpers';

interface StudentDigitalLibraryProps {
  student: Student;
  classes: SchoolClass[];
  digitalBooks: DigitalBook[];
  libraryBookLoans: LibraryBookLoan[];
}

export default function StudentDigitalLibrary({
  student,
  classes,
  digitalBooks,
  libraryBookLoans,
}: StudentDigitalLibraryProps) {
  const [subTab, setSubTab] = useState<'katalog' | 'pinjaman'>('katalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');
  const [readerBook, setReaderBook] = useState<DigitalBook | null>(null);
  const [failedCoverIds, setFailedCoverIds] = useState<Record<string, boolean>>({});

  const todayIso = getTodayIsoDate();

  // Only show published books to students
  const publishedBooks = useMemo(
    () => digitalBooks.filter((b) => b.isPublished !== false),
    [digitalBooks]
  );

  // Student's physical library loans matched by studentId or nisn
  const myLoans = useMemo(() => {
    const sId = String(student.id || '').trim();
    const sNisn = String(student.nisn || '').trim();
    return libraryBookLoans
      .filter((l) => {
        if (sId && String(l.studentId || '').trim() === sId) return true;
        if (sNisn && (String(l.studentId || '').trim() === sNisn || String(l.studentNisn || '').trim() === sNisn)) {
          return true;
        }
        return false;
      })
      .map((l) => ({
        ...l,
        effectiveStatus: getEffectiveLoanStatus(l, todayIso),
      }))
      .sort((a, b) => (b.borrowDate || '').localeCompare(a.borrowDate || ''));
  }, [libraryBookLoans, student.id, student.nisn, todayIso]);

  const activeLoans = useMemo(
    () => myLoans.filter((l) => l.effectiveStatus === 'Dipinjam' || l.effectiveStatus === 'Terlambat'),
    [myLoans]
  );

  const overdueLoans = useMemo(
    () => myLoans.filter((l) => l.effectiveStatus === 'Terlambat'),
    [myLoans]
  );

  const historyLoans = useMemo(
    () => myLoans.filter((l) => l.effectiveStatus === 'Dikembalikan' || l.effectiveStatus === 'Hilang/Rusak'),
    [myLoans]
  );

  const categoriesWithCounts = useMemo(() => {
    const countMap = new Map<string, number>();
    for (const book of publishedBooks) {
      const cat = book.category || 'Lainnya';
      countMap.set(cat, (countMap.get(cat) || 0) + 1);
    }
    const ordered: Array<{ name: string; count: number }> = LIBRARY_BOOK_CATEGORIES.map((cat) => ({
      name: cat,
      count: countMap.get(cat) || 0,
    }));
    // Append any custom category not in default list
    for (const [cat, count] of countMap.entries()) {
      if (!LIBRARY_BOOK_CATEGORIES.includes(cat as any)) {
        ordered.push({ name: cat, count });
      }
    }
    return ordered;
  }, [publishedBooks]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedBooks.filter((b) => {
      if (selectedCategory !== 'ALL' && b.category !== selectedCategory) return false;
      if (selectedGrade !== 'ALL' && (b.targetGrade || 'Semua Kelas') !== selectedGrade) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        (b.publisher || '').toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        (b.description || '').toLowerCase().includes(q)
      );
    });
  }, [publishedBooks, searchQuery, selectedCategory, selectedGrade]);

  const studentClassName = getSchoolClassName(student.classId, classes, '-');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-teal-900 rounded-2xl p-5 sm:p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-300">
            <Library className="w-4 h-4" />
            <span>Perpustakaan Digital SMPN 50 Jakarta</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">Perpus Digital &amp; Pantau Pinjaman Buku</h2>
          <p className="text-xs sm:text-sm text-indigo-100 max-w-2xl">
            Jelajahi koleksi eBook sekolah berdasarkan kategori atau pantau daftar buku cetak perpustakaan yang sedang kamu pinjam.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 shrink-0">
          <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-teal-200 font-bold">E-Book</p>
            <p className="text-lg font-black tabular-nums">{publishedBooks.length}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-blue-200 font-bold">Dipinjam</p>
            <p className="text-lg font-black tabular-nums">{activeLoans.length}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-3 py-2 text-center">
            <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">Selesai</p>
            <p className="text-lg font-black tabular-nums">{historyLoans.length}</p>
          </div>
        </div>
      </div>

      {/* Sub-Tab Navigation */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-2 border border-slate-200 dark:border-slate-700 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('katalog')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              subTab === 'katalog'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Katalog Buku Digital ({publishedBooks.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('pinjaman')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              subTab === 'pinjaman'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <BookMarked className="w-4 h-4" />
            <span>Buku Pinjaman Saya ({activeLoans.length} Aktif)</span>
          </button>
        </div>

        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-2">
          {student.name} &middot; {studentClassName}
        </p>
      </div>

      {/* Overdue Alert Strip (visible on both tabs if student has overdue library books) */}
      {overdueLoans.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold">
                Ada {overdueLoans.length} buku perpustakaan yang melewati batas waktu pengembalian.
              </p>
              <p className="text-rose-700 dark:text-rose-300 mt-0.5">
                Segera kembalikan buku ke petugas perpustakaan / Tendik agar status peminjaman diperbarui.
              </p>
            </div>
          </div>
          {subTab !== 'pinjaman' && (
            <button
              type="button"
              onClick={() => setSubTab('pinjaman')}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer"
            >
              Lihat Buku Pinjaman
            </button>
          )}
        </div>
      )}

      {/* SUB-TAB 1: KATALOG BUKU DIGITAL */}
      {subTab === 'katalog' && (
        <div className="space-y-4">
          {/* Search + Category Filter Bar */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari judul buku, penulis, atau kata kunci topik..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
              >
                <option value="ALL">Semua Tingkatan Kelas</option>
                {TARGET_GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {/* Interactive Category Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  selectedCategory === 'ALL'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                Semua Kategori ({publishedBooks.length})
              </button>
              {categoriesWithCounts.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setSelectedCategory(cat.name)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    selectedCategory === cat.name
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cat.name} ({cat.count})
                </button>
              ))}
            </div>
          </div>

          {/* Book Catalog Grid */}
          {filteredBooks.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-10 border border-slate-200 dark:border-slate-700 text-center space-y-2">
              <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {publishedBooks.length === 0
                  ? 'Belum Ada Buku Digital Tersedia'
                  : 'Tidak Ada Buku yang Sesuai Filter'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {publishedBooks.length === 0
                  ? 'Petugas Perpustakaan (Tendik) belum mempublikasikan koleksi buku digital. Silakan cek kembali secara berkala.'
                  : 'Coba pilih kategori lain atau hapus kata kunci pencarian.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredBooks.map((book) => (
                <div
                  key={book.id}
                  className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden flex flex-col"
                >
                  <div className="p-4 flex gap-3.5 flex-1">
                    {/* Book Cover Thumbnail or Typographic Spine */}
                    <div className="relative w-20 sm:w-24 aspect-[3/4] rounded-xl overflow-hidden shrink-0 bg-gradient-to-br from-indigo-800 via-blue-900 to-slate-900 border border-slate-200 dark:border-slate-700 text-white shadow-xs">
                      {book.coverUrl && !failedCoverIds[book.id] ? (
                        <img
                          src={getHighResMediaUrl(book.coverUrl, 600)}
                          alt={book.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedCoverIds((prev) => ({ ...prev, [book.id]: true }))
                          }
                          className="absolute inset-0 w-full h-full object-cover object-center block"
                        />
                      ) : (
                        <div className="w-full h-full p-2.5 flex flex-col justify-between">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-teal-200 line-clamp-2">
                            {book.category}
                          </span>
                          <span className="text-[11px] font-black leading-tight line-clamp-3">
                            {book.title}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                        {book.category}
                      </p>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {book.title}
                      </h3>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                        {book.author}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {[
                          book.targetGrade || 'Semua Kelas',
                          book.publicationYear ? String(book.publicationYear) : null,
                          book.pageCount ? `${book.pageCount} hlm` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {book.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {book.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                      {book.fileType}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReaderBook(book)}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Baca / Buka Buku</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: BUKU PINJAMAN SAYA (PERPUSTAKAAN SEKOLAH) */}
      {subTab === 'pinjaman' && (
        <div className="space-y-6">
          {/* Active & Overdue Borrowed Books */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Buku yang Sedang Kamu Pinjam
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Data dicatat langsung oleh petugas Perpustakaan / Tendik SMPN 50 Jakarta.
                </p>
              </div>
              <span className="text-xs font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
                {activeLoans.length} Buku Aktif
              </span>
            </div>

            {activeLoans.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Tidak Ada Peminjaman Buku Aktif
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Saat kamu meminjam buku cetak dari perpustakaan sekolah melalui petugas Tendik, daftar buku beserta batas tanggal pengembaliannya akan tampil di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeLoans.map((loan) => {
                  const isOverdue = loan.effectiveStatus === 'Terlambat';
                  const overdueDays = isOverdue ? getOverdueDays(loan.dueDate, todayIso) : 0;
                  return (
                    <div
                      key={loan.id}
                      className={`p-4 rounded-xl border space-y-2.5 ${
                        isOverdue
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">{loan.loanCode}</p>
                          <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                            {loan.bookTitle}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {[
                              loan.bookCategory,
                              loan.bookCode ? `Kode ${loan.bookCode}` : null,
                              `${loan.quantity} eksemplar`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>

                        {isOverdue ? (
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-rose-600 dark:text-rose-400 shrink-0 tabular-nums">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Terlambat {overdueDays} hr</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-700 dark:text-blue-400 shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Sedang Dipinjam</span>
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700 text-xs tabular-nums">
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                            Tanggal Pinjam
                          </span>
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            {formatIndonesianDate(loan.borrowDate)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                            Batas Kembali
                          </span>
                          <span
                            className={`font-bold ${
                              isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {formatIndonesianDate(loan.dueDate)}
                          </span>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Dicatat oleh: <span className="font-semibold">{loan.recordedBy}</span>
                        {loan.notes ? ` · ${loan.notes}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Return History */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Riwayat Pengembalian Buku Perpustakaan
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Arsip buku perpustakaan yang telah dikembalikan atau diselesaikan.
                </p>
              </div>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {historyLoans.length} Riwayat
              </span>
            </div>

            {historyLoans.length === 0 ? (
              <p className="text-xs text-slate-400 italic text-center py-4">
                Belum ada riwayat pengembalian buku perpustakaan.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Judul Buku</th>
                      <th className="py-2.5 px-3">Kategori &amp; Jml</th>
                      <th className="py-2.5 px-3">Tanggal Pinjam &amp; Kembali</th>
                      <th className="py-2.5 px-3">Status &amp; Kondisi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700 text-xs">
                    {historyLoans.map((loan) => (
                      <tr key={loan.id}>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-800 dark:text-slate-100">{loan.bookTitle}</div>
                          <div className="font-mono text-[10px] text-slate-400">{loan.loanCode}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {loan.bookCategory} &middot; {loan.quantity} eks
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {formatIndonesianDate(loan.borrowDate)} &rarr; {formatIndonesianDate(loan.returnDate)}
                        </td>
                        <td className="py-2.5 px-3">
                          {loan.effectiveStatus === 'Dikembalikan' ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                Dikembalikan{loan.conditionOnReturn ? ` (${loan.conditionOnReturn})` : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>
                                {loan.effectiveStatus}
                                {loan.conditionOnReturn ? ` (${loan.conditionOnReturn})` : ''}
                              </span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* READER MODAL FOR DIGITAL BOOKS */}
      {readerBook && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-4xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 relative my-8 space-y-4">
            <button
              type="button"
              onClick={() => setReaderBook(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-8 space-y-1">
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{readerBook.category}</p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">{readerBook.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {[
                  readerBook.author,
                  readerBook.publisher || null,
                  readerBook.publicationYear ? String(readerBook.publicationYear) : null,
                  readerBook.isbn ? `ISBN ${readerBook.isbn}` : null,
                  readerBook.targetGrade || 'Semua Kelas',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            {getBookReaderEmbedUrl(readerBook) ? (
              <div className="h-[460px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100">
                <iframe
                  src={getBookReaderEmbedUrl(readerBook)!}
                  title={readerBook.title}
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  Buku Digital Format {readerBook.fileType.toUpperCase()}
                </p>
                <p>
                  Klik tombol &ldquo;Buka / Unduh Buku&rdquo; di bawah untuk membaca buku ini di tab baru secara penuh.
                </p>
              </div>
            )}

            {readerBook.description && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-bold text-slate-700 dark:text-slate-200">Sinopsis: </span>
                {readerBook.description}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
              <a
                href={getBookExternalUrl(readerBook.fileUrl)}
                target="_blank"
                rel="noopener noreferrer"
                download={readerBook.fileUrl.startsWith('data:') ? `${readerBook.title}.pdf` : undefined}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <span>Buka / Unduh Buku</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setReaderBook(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
