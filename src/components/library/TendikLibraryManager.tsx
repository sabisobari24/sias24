import React, { useMemo, useState } from 'react';
import {
  DigitalBook,
  LibraryBookLoan,
  SchoolClass,
  Student,
  Teacher,
} from '../../types';
import {
  BookOpen,
  BookMarked,
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileSpreadsheet,
  Printer,
  X,
  Upload,
  Check,
  RotateCcw,
  UserCheck,
  Library,
  EyeOff,
} from 'lucide-react';
import ConfirmModal from '../ConfirmModal';
import { downloadExcel } from '../../utils/excelExport';
import { printTablePDF } from '../../utils/printHelper';
import { getSchoolClassName, isSameClass } from '../../utils/classUtils';
import { compressImageFile, convertGoogleDriveLink, getHighResMediaUrl } from '../../utils/imageHelper';
import {
  LIBRARY_BOOK_CATEGORIES,
  TARGET_GRADE_OPTIONS,
  getBookReaderEmbedUrl,
  getBookExternalUrl,
  getTodayIsoDate,
  addDaysToIsoDate,
  getEffectiveLoanStatus,
  getOverdueDays,
  formatIndonesianDate,
} from './libraryHelpers';

interface TendikLibraryManagerProps {
  teacher: Teacher;
  students: Student[];
  classes: SchoolClass[];
  digitalBooks: DigitalBook[];
  libraryBookLoans: LibraryBookLoan[];
  onAddDigitalBook: (book: Omit<DigitalBook, 'id'>) => void;
  onUpdateDigitalBook: (book: DigitalBook) => void;
  onDeleteDigitalBook: (id: string) => void;
  onAddLibraryBookLoan: (loan: Omit<LibraryBookLoan, 'id'>) => void;
  onUpdateLibraryBookLoan: (loan: LibraryBookLoan) => void;
  onDeleteLibraryBookLoan: (id: string) => void;
  headmasterName: string;
}

export default function TendikLibraryManager({
  teacher,
  students,
  classes,
  digitalBooks,
  libraryBookLoans,
  onAddDigitalBook,
  onUpdateDigitalBook,
  onDeleteDigitalBook,
  onAddLibraryBookLoan,
  onUpdateLibraryBookLoan,
  onDeleteLibraryBookLoan,
  headmasterName,
}: TendikLibraryManagerProps) {
  const [subTab, setSubTab] = useState<'katalog' | 'peminjaman'>('katalog');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Digital Book Filter States
  const [bookSearch, setBookSearch] = useState('');
  const [bookCategoryFilter, setBookCategoryFilter] = useState<string>('ALL');
  const [bookGradeFilter, setBookGradeFilter] = useState<string>('ALL');

  // Book Modal States
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<DigitalBook | null>(null);
  const [previewBook, setPreviewBook] = useState<DigitalBook | null>(null);
  const [failedCoverIds, setFailedCoverIds] = useState<Record<string, boolean>>({});

  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formPublisher, setFormPublisher] = useState('');
  const [formYear, setFormYear] = useState<string>(String(new Date().getFullYear()));
  const [formIsbn, setFormIsbn] = useState('');
  const [formCategory, setFormCategory] = useState<string>(LIBRARY_BOOK_CATEGORIES[0]);
  const [formTargetGrade, setFormTargetGrade] = useState<NonNullable<DigitalBook['targetGrade']>>('Semua Kelas');
  const [formPageCount, setFormPageCount] = useState<string>('');
  const [formFileType, setFormFileType] = useState<DigitalBook['fileType']>('pdf');
  const [formFileUrl, setFormFileUrl] = useState('');
  const [formCoverUrl, setFormCoverUrl] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPublished, setFormPublished] = useState(true);
  const [isUploadingAsset, setIsUploadingAsset] = useState(false);

  // Book Loan Filter States
  const [loanSearch, setLoanSearch] = useState('');
  const [loanStatusFilter, setLoanStatusFilter] = useState<'ALL' | LibraryBookLoan['status']>('ALL');

  // Add Loan Modal States
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [loanClassFilter, setLoanClassFilter] = useState<string>('ALL');
  const [loanStudentQuery, setLoanStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [loanBookTitle, setLoanBookTitle] = useState('');
  const [loanBookCode, setLoanBookCode] = useState('');
  const [loanBookCategory, setLoanBookCategory] = useState<string>(LIBRARY_BOOK_CATEGORIES[0]);
  const [loanQuantity, setLoanQuantity] = useState<number>(1);
  const [loanBorrowDate, setLoanBorrowDate] = useState<string>(() => getTodayIsoDate());
  const [loanDueDate, setLoanDueDate] = useState<string>(() => addDaysToIsoDate(getTodayIsoDate(), 7));
  const [loanNotes, setLoanNotes] = useState('');

  // Return Loan Modal States
  const [returningLoan, setReturningLoan] = useState<LibraryBookLoan | null>(null);
  const [returnDateInput, setReturnDateInput] = useState<string>(() => getTodayIsoDate());
  const [returnStatusInput, setReturnStatusInput] = useState<'Dikembalikan' | 'Hilang/Rusak'>('Dikembalikan');
  const [returnConditionInput, setReturnConditionInput] = useState<NonNullable<LibraryBookLoan['conditionOnReturn']>>('Baik');
  const [returnNotesInput, setReturnNotesInput] = useState('');

  // Delete Confirm Modal
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });

  const todayIso = getTodayIsoDate();

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  // Summary metrics
  const publishedBooksCount = useMemo(
    () => digitalBooks.filter((b) => b.isPublished !== false).length,
    [digitalBooks]
  );

  const loansWithEffectiveStatus = useMemo(
    () =>
      libraryBookLoans.map((loan) => ({
        ...loan,
        effectiveStatus: getEffectiveLoanStatus(loan, todayIso),
      })),
    [libraryBookLoans, todayIso]
  );

  const activeBorrowCount = useMemo(
    () =>
      loansWithEffectiveStatus
        .filter((l) => l.effectiveStatus === 'Dipinjam' || l.effectiveStatus === 'Terlambat')
        .reduce((sum, l) => sum + (Number(l.quantity) || 1), 0),
    [loansWithEffectiveStatus]
  );

  const overdueLoansCount = useMemo(
    () => loansWithEffectiveStatus.filter((l) => l.effectiveStatus === 'Terlambat').length,
    [loansWithEffectiveStatus]
  );

  const availableBookCategories = useMemo(() => {
    const custom = digitalBooks.map((b) => b.category).filter(Boolean);
    return Array.from(new Set([...LIBRARY_BOOK_CATEGORIES, ...custom]));
  }, [digitalBooks]);

  const filteredBooks = useMemo(() => {
    const q = bookSearch.trim().toLowerCase();
    return digitalBooks.filter((b) => {
      if (bookCategoryFilter !== 'ALL' && b.category !== bookCategoryFilter) return false;
      if (bookGradeFilter !== 'ALL' && (b.targetGrade || 'Semua Kelas') !== bookGradeFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        (b.publisher || '').toLowerCase().includes(q) ||
        (b.isbn || '').toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [digitalBooks, bookSearch, bookCategoryFilter, bookGradeFilter]);

  const filteredLoans = useMemo(() => {
    const q = loanSearch.trim().toLowerCase();
    return loansWithEffectiveStatus.filter((l) => {
      if (loanStatusFilter !== 'ALL' && l.effectiveStatus !== loanStatusFilter) return false;
      if (!q) return true;
      const className = getSchoolClassName(l.classId, classes, '');
      return (
        l.studentName.toLowerCase().includes(q) ||
        l.studentNisn.toLowerCase().includes(q) ||
        l.bookTitle.toLowerCase().includes(q) ||
        l.loanCode.toLowerCase().includes(q) ||
        (l.bookCode || '').toLowerCase().includes(q) ||
        className.toLowerCase().includes(q)
      );
    });
  }, [loansWithEffectiveStatus, loanSearch, loanStatusFilter, classes]);

  const filteredLoanStudents = useMemo(() => {
    const q = loanStudentQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (loanClassFilter !== 'ALL' && !isSameClass(s.classId, loanClassFilter, classes)) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [students, loanClassFilter, loanStudentQuery, classes]);

  const resetBookForm = () => {
    setEditingBook(null);
    setFormTitle('');
    setFormAuthor('');
    setFormPublisher('');
    setFormYear(String(new Date().getFullYear()));
    setFormIsbn('');
    setFormCategory(LIBRARY_BOOK_CATEGORIES[0]);
    setFormTargetGrade('Semua Kelas');
    setFormPageCount('');
    setFormFileType('pdf');
    setFormFileUrl('');
    setFormCoverUrl('');
    setFormDescription('');
    setFormPublished(true);
  };

  const openAddBookModal = () => {
    resetBookForm();
    setIsBookModalOpen(true);
  };

  const openEditBookModal = (book: DigitalBook) => {
    setEditingBook(book);
    setFormTitle(book.title);
    setFormAuthor(book.author);
    setFormPublisher(book.publisher || '');
    setFormYear(book.publicationYear ? String(book.publicationYear) : '');
    setFormIsbn(book.isbn || '');
    setFormCategory(book.category || LIBRARY_BOOK_CATEGORIES[0]);
    setFormTargetGrade(book.targetGrade || 'Semua Kelas');
    setFormPageCount(book.pageCount ? String(book.pageCount) : '');
    setFormFileType(book.fileType || 'pdf');
    setFormFileUrl(book.fileUrl || '');
    setFormCoverUrl(book.coverUrl || '');
    setFormDescription(book.description || '');
    setFormPublished(book.isPublished !== false);
    setIsBookModalOpen(true);
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAsset(true);
    try {
      const compressed = await compressImageFile(file, 640, 900, 0.85);
      if (compressed.length > 340000) {
        notify('error', 'Ukuran gambar sampul terlalu besar setelah kompresi. Gunakan gambar lebih ringan atau URL gambar.');
        return;
      }
      setFormCoverUrl(compressed);
    } catch {
      notify('error', 'Gagal memproses gambar sampul buku.');
    } finally {
      setIsUploadingAsset(false);
    }
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 320 * 1024) {
      notify(
        'error',
        'Ukuran file PDF lokal maksimal 320 KB agar sinkron cepat untuk seluruh siswa. Untuk buku PDF besar, unggah ke Google Drive lalu tempel tautannya di kolom URL.'
      );
      return;
    }
    setIsUploadingAsset(true);
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length > 490000) {
        notify('error', 'Data PDF melebihi batas penyimpanan dokumen (500 KB). Gunakan tautan Google Drive.');
      } else {
        setFormFileUrl(result);
        setFormFileType('pdf');
      }
      setIsUploadingAsset(false);
    };
    reader.onerror = () => {
      setIsUploadingAsset(false);
      notify('error', 'Gagal membaca file PDF.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim();
    const author = formAuthor.trim();
    const fileUrl = formFileUrl.trim();
    if (!title || !author || !fileUrl) {
      notify('error', 'Judul buku, penulis, dan file/tautan buku wajib diisi.');
      return;
    }
    if (fileUrl.length > 500000) {
      notify('error', 'URL atau file buku terlalu panjang (maksimal 500 KB). Gunakan tautan Google Drive.');
      return;
    }

    const parsedYear = Number(formYear);
    const publicationYear =
      formYear.trim() && Number.isFinite(parsedYear) && parsedYear >= 1900 && parsedYear <= 2100
        ? Math.round(parsedYear)
        : undefined;
    const parsedPages = Number(formPageCount);
    const pageCount =
      formPageCount.trim() && Number.isFinite(parsedPages) && parsedPages >= 0 && parsedPages <= 10000
        ? Math.round(parsedPages)
        : undefined;

    const cleanCoverUrl = formCoverUrl.trim()
      ? formCoverUrl.trim().startsWith('data:')
        ? formCoverUrl.trim()
        : convertGoogleDriveLink(formCoverUrl.trim())
      : undefined;

    if (cleanCoverUrl && cleanCoverUrl.length > 350000) {
      notify('error', 'Ukuran gambar sampul melebihi batas 350 KB.');
      return;
    }

    const nowIso = new Date().toISOString();
    const payload: Omit<DigitalBook, 'id'> = {
      title: title.slice(0, 250),
      author: author.slice(0, 180),
      publisher: formPublisher.trim() ? formPublisher.trim().slice(0, 180) : undefined,
      publicationYear,
      isbn: formIsbn.trim() ? formIsbn.trim().slice(0, 60) : undefined,
      category: formCategory.slice(0, 80),
      description: formDescription.trim() ? formDescription.trim().slice(0, 2000) : undefined,
      coverUrl: cleanCoverUrl,
      fileUrl,
      fileType: formFileType,
      targetGrade: formTargetGrade,
      pageCount,
      isPublished: formPublished,
      uploadedBy: editingBook?.uploadedBy || teacher.name || 'Tendik Perpustakaan',
      createdAt: editingBook?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (editingBook) {
      onUpdateDigitalBook({ ...payload, id: editingBook.id });
      notify('success', `Buku digital "${payload.title}" berhasil diperbarui.`);
    } else {
      onAddDigitalBook(payload);
      notify('success', `Buku digital "${payload.title}" berhasil ditambahkan ke Perpus Digital.`);
    }
    setIsBookModalOpen(false);
    resetBookForm();
  };

  const openAddLoanModal = () => {
    const today = getTodayIsoDate();
    setLoanClassFilter('ALL');
    setLoanStudentQuery('');
    setSelectedStudentId('');
    setLoanBookTitle('');
    setLoanBookCode('');
    setLoanBookCategory(LIBRARY_BOOK_CATEGORIES[0]);
    setLoanQuantity(1);
    setLoanBorrowDate(today);
    setLoanDueDate(addDaysToIsoDate(today, 7));
    setLoanNotes('');
    setIsLoanModalOpen(true);
  };

  const handleSaveLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedStudent = students.find((s) => s.id === selectedStudentId);
    if (!selectedStudent) {
      notify('error', 'Silakan pilih siswa peminjam terlebih dahulu.');
      return;
    }
    if (!loanBookTitle.trim()) {
      notify('error', 'Judul buku perpustakaan yang dipinjam wajib diisi.');
      return;
    }

    const loanCode = `LIB-${todayIso.replace(/-/g, '')}-${String(Math.floor(100 + Math.random() * 900))}`;
    const payload: Omit<LibraryBookLoan, 'id'> = {
      loanCode,
      studentId: selectedStudent.id,
      studentName: selectedStudent.name,
      studentNisn: selectedStudent.nisn || '-',
      classId: selectedStudent.classId || '',
      bookTitle: loanBookTitle.trim().slice(0, 250),
      bookCode: loanBookCode.trim() ? loanBookCode.trim().slice(0, 60) : undefined,
      bookCategory: loanBookCategory,
      quantity: Math.min(50, Math.max(1, Number(loanQuantity) || 1)),
      borrowDate: loanBorrowDate,
      dueDate: loanDueDate,
      status: loanDueDate < todayIso ? 'Terlambat' : 'Dipinjam',
      notes: loanNotes.trim() ? loanNotes.trim().slice(0, 500) : undefined,
      recordedBy: teacher.name || 'Tendik Perpustakaan',
      updatedAt: new Date().toISOString(),
    };

    onAddLibraryBookLoan(payload);
    setIsLoanModalOpen(false);
    notify('success', `Peminjaman buku "${payload.bookTitle}" atas nama ${selectedStudent.name} berhasil dicatat.`);
  };

  const openReturnModal = (loan: LibraryBookLoan) => {
    setReturningLoan(loan);
    setReturnDateInput(getTodayIsoDate());
    setReturnStatusInput('Dikembalikan');
    setReturnConditionInput('Baik');
    setReturnNotesInput(loan.notes || '');
  };

  const handleSaveReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returningLoan) return;
    onUpdateLibraryBookLoan({
      ...returningLoan,
      returnDate: returnDateInput,
      status: returnStatusInput,
      conditionOnReturn: returnConditionInput,
      notes: returnNotesInput.trim() ? returnNotesInput.trim().slice(0, 500) : undefined,
      updatedAt: new Date().toISOString(),
    });
    notify('success', `Pengembalian buku "${returningLoan.bookTitle}" oleh ${returningLoan.studentName} telah diproses.`);
    setReturningLoan(null);
  };

  const handleExportBooks = (format: 'excel' | 'pdf') => {
    const headers = ['No', 'Judul Buku', 'Penulis', 'Kategori', 'Sasaran Kelas', 'Tahun', 'Status Publikasi', 'Tautan / Jenis'];
    const rows = filteredBooks.map((b, i) => [
      i + 1,
      b.title,
      b.author,
      b.category,
      b.targetGrade || 'Semua Kelas',
      b.publicationYear || '-',
      b.isPublished !== false ? 'Terpublikasi (Tampil di Siswa)' : 'Draft / Disembunyikan',
      b.fileType.toUpperCase(),
    ]);
    if (format === 'excel') {
      downloadExcel(`Katalog_Perpus_Digital_${todayIso}.xlsx`, headers, rows, 'Katalog Buku Digital');
    } else {
      printTablePDF('Katalog Koleksi Buku Digital Sekolah', headers, rows, headmasterName);
    }
  };

  const handleExportLoans = (format: 'excel' | 'pdf') => {
    const headers = [
      'No',
      'Kode Pinjam',
      'Nama Siswa',
      'NISN',
      'Kelas',
      'Judul Buku',
      'Kategori',
      'Jml',
      'Tgl Pinjam',
      'Batas Kembali',
      'Tgl Kembali',
      'Status',
      'Petugas',
    ];
    const rows = filteredLoans.map((l, i) => [
      i + 1,
      l.loanCode,
      l.studentName,
      l.studentNisn || '-',
      getSchoolClassName(l.classId, classes, '-'),
      l.bookTitle + (l.bookCode ? ` [${l.bookCode}]` : ''),
      l.bookCategory,
      l.quantity,
      formatIndonesianDate(l.borrowDate),
      formatIndonesianDate(l.dueDate),
      l.returnDate ? formatIndonesianDate(l.returnDate) : '-',
      l.effectiveStatus,
      l.recordedBy,
    ]);
    if (format === 'excel') {
      downloadExcel(`Administrasi_Peminjaman_Buku_Perpus_${todayIso}.xlsx`, headers, rows, 'Peminjaman Buku Perpus');
    } else {
      printTablePDF('Laporan Administrasi Peminjaman Buku Perpustakaan Sekolah', headers, rows, headmasterName);
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback Toast Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between shadow-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Koleksi Buku Digital</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">{digitalBooks.length}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {publishedBooksCount} terpublikasi ke siswa
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center border border-teal-100 dark:border-teal-800">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Kategori Tersedia</p>
            <p className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1 tabular-nums">
              {new Set(digitalBooks.map((b) => b.category)).size}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Filter aktif di akun siswa</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 flex items-center justify-center border border-indigo-100 dark:border-indigo-800">
            <Library className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Buku Sedang Dipinjam</p>
            <p className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-1 tabular-nums">{activeBorrowCount}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Eksemplar aktif di siswa</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center border border-blue-100 dark:border-blue-800">
            <BookMarked className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Melewati Batas Kembali</p>
            <p
              className={`text-2xl font-black mt-1 tabular-nums ${
                overdueLoansCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {overdueLoansCount}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Transaksi perlu tindak lanjut</p>
          </div>
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center border ${
              overdueLoansCount > 0
                ? 'bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 border-rose-100 dark:border-rose-800'
                : 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800'
            }`}
          >
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Sub-tab Switcher */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-2 border border-slate-200 dark:border-slate-700 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('katalog')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
              subTab === 'katalog'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Katalog Buku Digital ({digitalBooks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('peminjaman')}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
              subTab === 'peminjaman'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <BookMarked className="w-4 h-4" />
            <span>Administrasi Peminjaman Buku ({libraryBookLoans.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'katalog' ? (
            <>
              <button
                type="button"
                onClick={() => handleExportBooks('excel')}
                className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportBooks('pdf')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak PDF</span>
              </button>
              <button
                type="button"
                onClick={openAddBookModal}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Buku Digital</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleExportLoans('excel')}
                className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportLoans('pdf')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak PDF</span>
              </button>
              <button
                type="button"
                onClick={openAddLoanModal}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Peminjaman Buku</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: KATALOG BUKU DIGITAL */}
      {subTab === 'katalog' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                  placeholder="Cari judul buku, penulis, penerbit, atau ISBN..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-600 outline-none"
                />
              </div>
              <select
                value={bookGradeFilter}
                onChange={(e) => setBookGradeFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-teal-600 outline-none"
              >
                <option value="ALL">Semua Sasaran Kelas</option>
                {TARGET_GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {/* Category Filter Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setBookCategoryFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                  bookCategoryFilter === 'ALL'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                Semua Kategori ({digitalBooks.length})
              </button>
              {availableBookCategories.map((cat) => {
                const count = digitalBooks.filter((b) => b.category === cat).length;
                if (count === 0 && bookCategoryFilter !== cat) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBookCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                      bookCategoryFilter === cat
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Book List */}
          {filteredBooks.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-10 border border-slate-200 dark:border-slate-700 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum Ada Koleksi Buku Digital</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Klik tombol &ldquo;Tambah Buku Digital&rdquo; untuk mengunggah tautan Google Drive, eBook PDF, atau referensi bacaan agar siswa dapat mengaksesnya sesuai kategori.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredBooks.map((book) => (
                <div
                  key={book.id}
                  className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden flex flex-col"
                >
                  <div className="p-4 flex gap-3.5 flex-1">
                    {/* Book Cover Thumbnail */}
                    <div className="relative w-20 sm:w-24 aspect-[3/4] rounded-xl overflow-hidden shrink-0 bg-gradient-to-br from-teal-800 to-slate-900 border border-slate-200 dark:border-slate-700 text-white shadow-xs">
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

                    {/* Metadata */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400 truncate">
                          {book.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold shrink-0 flex items-center gap-1 ${
                            book.isPublished !== false
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {book.isPublished !== false ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Publik</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Draft</span>
                            </>
                          )}
                        </span>
                      </div>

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
                          book.fileType.toUpperCase(),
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

                  {/* Card Footer Actions */}
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewBook(book)}
                      className="text-xs font-bold text-teal-700 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Pratinjau</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDigitalBook({
                            ...book,
                            isPublished: !(book.isPublished !== false),
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                        title={book.isPublished !== false ? 'Sembunyikan dari siswa' : 'Publikasikan ke siswa'}
                      >
                        {book.isPublished !== false ? 'Sembunyikan' : 'Publikasikan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditBookModal(book)}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 cursor-pointer"
                        title="Edit Buku"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            isOpen: true,
                            title: 'Hapus Buku Digital',
                            message: `Hapus "${book.title}" dari Perpus Digital sekolah?`,
                            onConfirm: () => {
                              onDeleteDigitalBook(book.id);
                              notify('success', `Buku "${book.title}" telah dihapus.`);
                            },
                          })
                        }
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 cursor-pointer"
                        title="Hapus Buku"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADMINISTRASI PEMINJAMAN BUKU PERPUSTAKAAN */}
      {subTab === 'peminjaman' && (
        <div className="space-y-4">
          {/* Search & Status Filter */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={loanSearch}
                  onChange={(e) => setLoanSearch(e.target.value)}
                  placeholder="Cari nama siswa, NISN, kelas, kode pinjam, atau judul buku..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <select
                value={loanStatusFilter}
                onChange={(e) => setLoanStatusFilter(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-blue-600 outline-none"
              >
                <option value="ALL">Semua Status ({loansWithEffectiveStatus.length})</option>
                <option value="Dipinjam">Sedang Dipinjam</option>
                <option value="Terlambat">Terlambat Kembali</option>
                <option value="Dikembalikan">Sudah Dikembalikan</option>
                <option value="Hilang/Rusak">Hilang / Rusak</option>
              </select>
            </div>
          </div>

          {/* Loans Table */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
            {filteredLoans.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <BookMarked className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum Ada Catatan Peminjaman Buku</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Catat setiap peminjaman buku cetak perpustakaan oleh siswa di sini agar status pengembalian terpantau otomatis oleh Tendik dan siswa bersangkutan.
                  </p>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Kode &amp; Siswa</th>
                      <th className="py-3 px-4">Buku Perpustakaan</th>
                      <th className="py-3 px-4">Jadwal Pinjam</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700 text-xs">
                    {filteredLoans.map((loan) => {
                      const overdueDays =
                        loan.effectiveStatus === 'Terlambat' ? getOverdueDays(loan.dueDate, todayIso) : 0;
                      const isReturned =
                        loan.effectiveStatus === 'Dikembalikan' || loan.effectiveStatus === 'Hilang/Rusak';
                      return (
                        <tr key={loan.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                          <td className="py-3 px-4 align-top">
                            <div className="font-mono text-[11px] text-slate-400 tabular-nums">{loan.loanCode}</div>
                            <div className="font-bold text-slate-900 dark:text-white">{loan.studentName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {getSchoolClassName(loan.classId, classes, '-')} · NISN {loan.studentNisn || '-'}
                            </div>
                          </td>
                          <td className="py-3 px-4 align-top">
                            <div className="font-bold text-slate-800 dark:text-slate-100">{loan.bookTitle}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {[
                                loan.bookCategory,
                                loan.bookCode ? `Kode ${loan.bookCode}` : null,
                                `${loan.quantity} eks`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                            {loan.notes && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 italic">{loan.notes}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 align-top tabular-nums">
                            <div className="text-slate-700 dark:text-slate-200">
                              Pinjam: <span className="font-semibold">{formatIndonesianDate(loan.borrowDate)}</span>
                            </div>
                            <div className="text-slate-700 dark:text-slate-200">
                              Tempo: <span className="font-semibold">{formatIndonesianDate(loan.dueDate)}</span>
                            </div>
                            {loan.returnDate && (
                              <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                Kembali: {formatIndonesianDate(loan.returnDate)}
                                {loan.conditionOnReturn ? ` (${loan.conditionOnReturn})` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 align-top">
                            {loan.effectiveStatus === 'Dipinjam' && (
                              <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Dipinjam</span>
                              </span>
                            )}
                            {loan.effectiveStatus === 'Terlambat' && (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>Terlambat {overdueDays} hari</span>
                                </span>
                              </div>
                            )}
                            {loan.effectiveStatus === 'Dikembalikan' && (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Dikembalikan</span>
                              </span>
                            )}
                            {loan.effectiveStatus === 'Hilang/Rusak' && (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Hilang / Rusak</span>
                              </span>
                            )}
                            <div className="text-[11px] text-slate-400 mt-0.5">Petugas: {loan.recordedBy}</div>
                          </td>
                          <td className="py-3 px-4 align-top text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {!isReturned && (
                                <button
                                  type="button"
                                  onClick={() => openReturnModal(loan)}
                                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Proses Kembali</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({
                                    isOpen: true,
                                    title: 'Hapus Catatan Peminjaman',
                                    message: `Hapus riwayat peminjaman "${loan.bookTitle}" atas nama ${loan.studentName}?`,
                                    onConfirm: () => {
                                      onDeleteLibraryBookLoan(loan.id);
                                      notify('success', 'Data peminjaman buku telah dihapus.');
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 cursor-pointer"
                                title="Hapus Peminjaman"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL ADD / EDIT DIGITAL BOOK */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 relative my-8">
            <button
              type="button"
              onClick={() => setIsBookModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-slate-900 dark:text-white mb-1">
              {editingBook ? 'Edit Buku Digital' : 'Tambah Koleksi Buku Digital'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Lengkapi informasi buku digital. Buku berstatus publik akan langsung tampil di Perpus Digital akun siswa.
            </p>

            <form onSubmit={handleSaveBook} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Judul Buku Digital *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Contoh: Ilmu Pengetahuan Alam SMP Kelas VIII Kurikulum Merdeka"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-teal-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Penulis / Pengarang *
                  </label>
                  <input
                    type="text"
                    required
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    placeholder="Contoh: Kemendikbudristek / Tere Liye"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-teal-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Penerbit
                  </label>
                  <input
                    type="text"
                    value={formPublisher}
                    onChange={(e) => setFormPublisher(e.target.value)}
                    placeholder="Contoh: Pusat Perbukuan Nasional"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-teal-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori Buku *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-teal-600 outline-none"
                  >
                    {LIBRARY_BOOK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sasaran Kelas
                  </label>
                  <select
                    value={formTargetGrade}
                    onChange={(e) => setFormTargetGrade(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-teal-600 outline-none"
                  >
                    {TARGET_GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tahun</label>
                    <input
                      type="number"
                      min={1900}
                      max={2100}
                      value={formYear}
                      onChange={(e) => setFormYear(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Halaman</label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={formPageCount}
                      onChange={(e) => setFormPageCount(e.target.value)}
                      placeholder="180"
                      className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Format</label>
                    <select
                      value={formFileType}
                      onChange={(e) => setFormFileType(e.target.value as DigitalBook['fileType'])}
                      className="w-full px-2 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                    >
                      <option value="pdf">PDF</option>
                      <option value="epub">EPUB</option>
                      <option value="link">Link Web</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ISBN (Opsional)</label>
                  <input
                    type="text"
                    value={formIsbn}
                    onChange={(e) => setFormIsbn(e.target.value)}
                    placeholder="Contoh: 978-602-244-..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                </div>
              </div>

              {/* File URL / Upload PDF */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Tautan Buku (Google Drive / URL PDF / eBook) atau Unggah PDF Ringan (&le;320 KB) *
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={formFileUrl}
                    onChange={(e) => setFormFileUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/.../view atau tautan buku digital"
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                  <label className="px-3 py-2 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Pilih PDF</span>
                    <input type="file" accept="application/pdf" onChange={handlePdfUpload} className="hidden" />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tautan Google Drive otomatis ditampilkan sebagai pembaca buku interaktif di modal pratinjau siswa.
                </p>
              </div>

              {/* Cover URL / Upload */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Sampul Buku (Opsional — URL Gambar / Google Drive / Upload)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  {formCoverUrl.trim() && (
                    <div className="relative w-12 aspect-[3/4] rounded-lg overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-200">
                      <img
                        src={getHighResMediaUrl(formCoverUrl.trim(), 300)}
                        alt="Pratinjau sampul"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover object-center block"
                      />
                    </div>
                  )}
                  <input
                    type="text"
                    value={formCoverUrl}
                    onChange={(e) => setFormCoverUrl(e.target.value)}
                    placeholder="URL gambar sampul buku..."
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                  <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Unggah Cover</span>
                    <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Sinopsis / Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ringkasan materi atau sinopsis buku agar siswa mudah memilih bacaan..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formPublished}
                  onChange={(e) => setFormPublished(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>Publikasikan langsung ke halaman Perpus Digital Siswa</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploadingAsset}
                  className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {editingBook ? 'Simpan Perubahan' : 'Simpan Buku Digital'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADD BOOK LOAN */}
      {isLoanModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 relative my-8">
            <button
              type="button"
              onClick={() => setIsLoanModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-slate-900 dark:text-white mb-1">
              Catat Peminjaman Buku Perpustakaan Sekolah
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Catatan ini otomatis muncul pada menu &ldquo;Buku Pinjaman Saya&rdquo; di akun siswa terkait.
            </p>

            <form onSubmit={handleSaveLoan} className="space-y-4">
              {/* Student Picker */}
              <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-blue-600" />
                    <span>Pilih Siswa Peminjam *</span>
                  </span>
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    Petugas: {teacher.name}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={loanClassFilter}
                    onChange={(e) => setLoanClassFilter(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                  >
                    <option value="ALL">Semua Kelas</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={loanStudentQuery}
                    onChange={(e) => setLoanStudentQuery(e.target.value)}
                    placeholder="Filter nama siswa atau NISN..."
                    className="px-3 py-2 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                </div>

                <select
                  required
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 rounded-xl text-xs font-bold outline-none"
                >
                  <option value="">-- Pilih Siswa ({filteredLoanStudents.length} tersedia) --</option>
                  {filteredLoanStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({getSchoolClassName(s.classId, classes, '-')} · NISN {s.nisn || '-'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Judul Buku Perpustakaan *
                  </label>
                  <input
                    type="text"
                    required
                    value={loanBookTitle}
                    onChange={(e) => setLoanBookTitle(e.target.value)}
                    placeholder="Contoh: Paket Bahasa Indonesia Kelas VII / Laskar Pelangi"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori Buku *
                  </label>
                  <select
                    value={loanBookCategory}
                    onChange={(e) => setLoanBookCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                  >
                    {LIBRARY_BOOK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Kode Eksemplar
                    </label>
                    <input
                      type="text"
                      value={loanBookCode}
                      onChange={(e) => setLoanBookCode(e.target.value)}
                      placeholder="BK-014"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Jumlah *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      required
                      value={loanQuantity}
                      onChange={(e) => setLoanQuantity(Number(e.target.value) || 1)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Pinjam *
                  </label>
                  <input
                    type="date"
                    required
                    value={loanBorrowDate}
                    onChange={(e) => setLoanBorrowDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Batas Tanggal Kembali *
                  </label>
                  <input
                    type="date"
                    required
                    value={loanDueDate}
                    onChange={(e) => setLoanDueDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  placeholder="Kondisi buku saat dipinjam atau pesan untuk siswa..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsLoanModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-extrabold shadow-sm cursor-pointer"
                >
                  Simpan Peminjaman Buku
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PROCESS RETURN */}
      {returningLoan && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 relative">
            <button
              type="button"
              onClick={() => setReturningLoan(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-slate-900 dark:text-white mb-1">
              Proses Pengembalian Buku Perpustakaan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {returningLoan.bookTitle} &bull; Peminjam: <span className="font-bold">{returningLoan.studentName}</span>
            </p>

            <form onSubmit={handleSaveReturn} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Kembali *
                  </label>
                  <input
                    type="date"
                    required
                    value={returnDateInput}
                    onChange={(e) => setReturnDateInput(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Status Pengembalian *
                  </label>
                  <select
                    value={returnStatusInput}
                    onChange={(e) => setReturnStatusInput(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                  >
                    <option value="Dikembalikan">Dikembalikan</option>
                    <option value="Hilang/Rusak">Hilang / Rusak</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Kondisi Buku Saat Kembali *
                </label>
                <select
                  value={returnConditionInput}
                  onChange={(e) => setReturnConditionInput(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold outline-none"
                >
                  <option value="Baik">Baik (Lengkap &amp; Bersih)</option>
                  <option value="Rusak Ringan">Rusak Ringan</option>
                  <option value="Rusak Berat">Rusak Berat</option>
                  <option value="Hilang">Hilang</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Pengembalian
                </label>
                <textarea
                  rows={2}
                  value={returnNotesInput}
                  onChange={(e) => setReturnNotesInput(e.target.value)}
                  placeholder="Catatan tambahan pengembalian..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setReturningLoan(null)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Selesaikan Pengembalian</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* READER PREVIEW MODAL */}
      {previewBook && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-4xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 relative my-8 space-y-4">
            <button
              type="button"
              onClick={() => setPreviewBook(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pr-8 space-y-1">
              <p className="text-xs font-bold text-teal-700 dark:text-teal-400">{previewBook.category}</p>
              <h3 className="text-lg font-black text-slate-900 dark:text-white">{previewBook.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {[
                  previewBook.author,
                  previewBook.publisher || null,
                  previewBook.publicationYear ? String(previewBook.publicationYear) : null,
                  previewBook.targetGrade || 'Semua Kelas',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            {getBookReaderEmbedUrl(previewBook) ? (
              <div className="h-[460px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100">
                <iframe
                  src={getBookReaderEmbedUrl(previewBook)!}
                  title={previewBook.title}
                  className="w-full h-full"
                />
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                <p className="font-bold text-slate-800 dark:text-slate-100">Pratinjau Tautan Eksternal</p>
                <p>Buku ini berupa tautan eksternal ({previewBook.fileType.toUpperCase()}). Klik tombol di bawah untuk membuka dokumen penuh.</p>
              </div>
            )}

            {previewBook.description && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
                {previewBook.description}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
              <a
                href={getBookExternalUrl(previewBook.fileUrl)}
                target="_blank"
                rel="noopener noreferrer"
                download={previewBook.fileUrl.startsWith('data:') ? `${previewBook.title}.pdf` : undefined}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <span>Buka Tautan Asli</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setPreviewBook(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
