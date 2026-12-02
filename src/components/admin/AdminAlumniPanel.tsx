import React, { useMemo, useState } from 'react';
import {
  GraduationCap,
  Users,
  Search,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Building2,
  School,
  ArrowRightCircle,
  FileSpreadsheet,
  FileText,
  Upload,
  Check,
  X,
  Filter,
  Award,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import {
  AlumniDestinationLevel,
  AlumniDestinationType,
  AlumniRecord,
  SchoolClass,
  Student,
} from '../../types';
import { getSchoolClassName, isSameClass } from '../../utils/classUtils';
import { resolveGradeFromClass } from '../../utils/schoolStatsHelper';
import { downloadExcel, parseExcel } from '../../utils/excelExport';
import { printTablePDF } from '../../utils/printHelper';
import ConfirmModal from '../ConfirmModal';

interface AdminAlumniPanelProps {
  alumni: AlumniRecord[];
  students: Student[];
  classes: SchoolClass[];
  adminName?: string;
  headmasterName?: string;
  onSaveAlumni: (record: AlumniRecord) => Promise<void> | void;
  onSaveAlumniBatch: (records: AlumniRecord[]) => Promise<void> | void;
  onDeleteAlumni: (id: string) => Promise<void> | void;
  onGraduateStudentsToAlumni: (params: {
    studentIds: string[];
    graduationYear: number;
    defaultDestinationType: AlumniDestinationType;
    defaultDestinationLevel: AlumniDestinationLevel;
    defaultDestinationSchool?: string;
    notes?: string;
  }) => Promise<number>;
}

const DESTINATION_TYPES: AlumniDestinationType[] = ['Negeri', 'Swasta', 'Belum Terdata'];
const DESTINATION_LEVELS: AlumniDestinationLevel[] = ['SMA', 'SMK', 'MA', 'Pondok Pesantren', 'Lainnya'];

export default function AdminAlumniPanel({
  alumni,
  students,
  classes,
  adminName = 'Administrator',
  headmasterName = 'Dra. Hj. Endah Purwani, M.M.',
  onSaveAlumni,
  onSaveAlumniBatch,
  onDeleteAlumni,
  onGraduateStudentsToAlumni,
}: AdminAlumniPanelProps) {
  const currentYear = new Date().getFullYear();

  const [subTab, setSubTab] = useState<'tracking' | 'pelulusan'>('tracking');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterType, setFilterType] = useState<'all' | AlumniDestinationType>('all');
  const [filterLevel, setFilterLevel] = useState<'all' | AlumniDestinationLevel>('all');
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Graduation / Migration states (Siswa Kelas 9 -> Alumni)
  const [gradClassFilter, setGradClassFilter] = useState<string>('all');
  const [gradSearch, setGradSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [gradYear, setGradYear] = useState<number>(currentYear);
  const [gradDefaultType, setGradDefaultType] = useState<AlumniDestinationType>('Belum Terdata');
  const [gradDefaultLevel, setGradDefaultLevel] = useState<AlumniDestinationLevel>('SMA');
  const [gradDefaultSchool, setGradDefaultSchool] = useState('');
  const [gradNotes, setGradNotes] = useState('');
  const [isGraduating, setIsGraduating] = useState(false);

  // Add / Edit Alumni Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAlumni, setEditingAlumni] = useState<AlumniRecord | null>(null);
  const [formName, setFormName] = useState('');
  const [formNisn, setFormNisn] = useState('');
  const [formGender, setFormGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [formLastClass, setFormLastClass] = useState('Kelas IX-A');
  const [formGradYear, setFormGradYear] = useState<number>(currentYear);
  const [formPhone, setFormPhone] = useState('');
  const [formDestType, setFormDestType] = useState<AlumniDestinationType>('Negeri');
  const [formDestLevel, setFormDestLevel] = useState<AlumniDestinationLevel>('SMA');
  const [formDestSchool, setFormDestSchool] = useState('');
  const [formMajor, setFormMajor] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [isSavingForm, setIsSavingForm] = useState(false);

  // Confirm Dialogs (no window.confirm)
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const showNotice = (type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
    window.setTimeout(() => setStatusBanner(null), 5000);
  };

  // Available graduation years in alumni dataset
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    alumni.forEach((a) => {
      const yr = Number(a.graduationYear);
      if (Number.isFinite(yr) && yr > 2000) years.add(yr);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [alumni, currentYear]);

  // Grade 9 classes and active Grade 9 students eligible for graduation
  const grade9Classes = useMemo(() => {
    return classes
      .filter((c) => resolveGradeFromClass(c.name || c.id, classes) === '9')
      .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id, 'id'));
  }, [classes]);

  const grade9Students = useMemo(() => {
    return students
      .filter((s) => resolveGradeFromClass(s.classId, classes) === '9')
      .sort((a, b) => {
        const clsA = getSchoolClassName(a.classId, classes);
        const clsB = getSchoolClassName(b.classId, classes);
        const clsDiff = clsA.localeCompare(clsB, 'id');
        if (clsDiff !== 0) return clsDiff;
        return a.name.localeCompare(b.name, 'id');
      });
  }, [students, classes]);

  const filteredGrade9Students = useMemo(() => {
    const q = gradSearch.trim().toLowerCase();
    return grade9Students.filter((s) => {
      const matchClass = gradClassFilter === 'all' || isSameClass(s.classId, gradClassFilter, classes);
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.nisn && s.nisn.toLowerCase().includes(q));
      return matchClass && matchSearch;
    });
  }, [grade9Students, gradClassFilter, gradSearch, classes]);

  // Filtered Alumni for Tracking table
  const filteredAlumni = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...alumni]
      .filter((a) => {
        const matchYear = filterYear === 'all' || String(a.graduationYear) === filterYear;
        const matchType = filterType === 'all' || a.destinationType === filterType;
        const matchLevel = filterLevel === 'all' || a.destinationLevel === filterLevel;
        const matchSearch =
          !q ||
          a.name.toLowerCase().includes(q) ||
          (a.nisn && a.nisn.toLowerCase().includes(q)) ||
          (a.lastClass && a.lastClass.toLowerCase().includes(q)) ||
          (a.destinationSchool && a.destinationSchool.toLowerCase().includes(q));
        return matchYear && matchType && matchLevel && matchSearch;
      })
      .sort((a, b) => {
        const yrDiff = (Number(b.graduationYear) || 0) - (Number(a.graduationYear) || 0);
        if (yrDiff !== 0) return yrDiff;
        return a.name.localeCompare(b.name, 'id');
      });
  }, [alumni, filterYear, filterType, filterLevel, searchQuery]);

  // Aggregate summary metrics
  const summary = useMemo(() => {
    const total = alumni.length;
    const negeri = alumni.filter((a) => a.destinationType === 'Negeri').length;
    const swasta = alumni.filter((a) => a.destinationType === 'Swasta').length;
    const belumTerdata = alumni.filter((a) => a.destinationType !== 'Negeri' && a.destinationType !== 'Swasta').length;
    const negeriPct = total > 0 ? Math.round((negeri / total) * 100) : 0;
    const swastaPct = total > 0 ? Math.round((swasta / total) * 100) : 0;
    return { total, negeri, swasta, belumTerdata, negeriPct, swastaPct };
  }, [alumni]);

  const openAddModal = () => {
    setEditingAlumni(null);
    setFormName('');
    setFormNisn('');
    setFormGender('Laki-laki');
    setFormLastClass(grade9Classes[0]?.name || 'Kelas IX-A');
    setFormGradYear(currentYear);
    setFormPhone('');
    setFormDestType('Negeri');
    setFormDestLevel('SMA');
    setFormDestSchool('');
    setFormMajor('');
    setFormNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (record: AlumniRecord) => {
    setEditingAlumni(record);
    setFormName(record.name || '');
    setFormNisn(record.nisn || '');
    setFormGender(record.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki');
    setFormLastClass(record.lastClass || 'Kelas IX-A');
    setFormGradYear(Number(record.graduationYear) || currentYear);
    setFormPhone(record.phone || '');
    setFormDestType(record.destinationType || 'Belum Terdata');
    setFormDestLevel(record.destinationLevel || 'SMA');
    setFormDestSchool(record.destinationSchool || '');
    setFormMajor(record.majorOrProgram || '');
    setFormNotes(record.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showNotice('error', 'Nama alumni wajib diisi.');
      return;
    }
    setIsSavingForm(true);
    try {
      const id = editingAlumni?.id || `alm-${formNisn.trim() || Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const record: AlumniRecord = {
        id,
        studentId: editingAlumni?.studentId,
        name: formName.trim(),
        nisn: formNisn.trim() || '-',
        gender: formGender,
        lastClass: formLastClass.trim() || 'Kelas IX',
        graduationYear: Number(formGradYear) || currentYear,
        phone: formPhone.trim(),
        parentPhone: editingAlumni?.parentPhone || '',
        destinationType: formDestType,
        destinationLevel: formDestLevel,
        destinationSchool:
          formDestType === 'Belum Terdata' && !formDestSchool.trim()
            ? 'Belum Mengisi Sekolah Lanjutan'
            : formDestSchool.trim() || '-',
        majorOrProgram: formMajor.trim(),
        statusLulus: 'Lulus',
        notes: formNotes.trim(),
        recordedBy: adminName,
        updatedAt: new Date().toISOString(),
      };
      await onSaveAlumni(record);
      setIsModalOpen(false);
      showNotice('success', editingAlumni ? 'Data tracking alumni berhasil diperbarui.' : 'Data alumni baru berhasil ditambahkan.');
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal menyimpan data alumni.');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleToggleStudentSelection = (id: string) => {
    setSelectedStudentIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSelectAllFilteredGrade9 = () => {
    const filteredIds = filteredGrade9Students.map((s) => s.id);
    const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedStudentIds.includes(id));
    if (allSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedStudentIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleConfirmGraduation = () => {
    if (selectedStudentIds.length === 0) {
      showNotice('error', 'Pilih minimal 1 siswa Kelas 9 yang akan diluluskan ke Alumni.');
      return;
    }
    setConfirmState({
      isOpen: true,
      title: `Luluskan ${selectedStudentIds.length} Siswa ke Alumni?`,
      message: `${selectedStudentIds.length} siswa Kelas 9 terpilih akan diubah statusnya menjadi Lulus Tahun ${gradYear}, dipindahkan ke Data Alumni, dan dihapus dari daftar Siswa Aktif agar statistik Beranda & Portal SIAS tetap sinkron.`,
      confirmText: 'Ya, Luluskan ke Alumni',
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        setIsGraduating(true);
        try {
          const movedCount = await onGraduateStudentsToAlumni({
            studentIds: selectedStudentIds,
            graduationYear: Number(gradYear) || currentYear,
            defaultDestinationType: gradDefaultType,
            defaultDestinationLevel: gradDefaultLevel,
            defaultDestinationSchool: gradDefaultSchool.trim(),
            notes: gradNotes.trim(),
          });
          setSelectedStudentIds([]);
          setSubTab('tracking');
          showNotice('success', `${movedCount} siswa Kelas 9 berhasil diluluskan dan dipindahkan ke Data Alumni.`);
        } catch (err: any) {
          showNotice('error', err?.message || 'Gagal memproses kelulusan siswa.');
        } finally {
          setIsGraduating(false);
        }
      },
    });
  };

  const handleExportAlumni = (format: 'excel' | 'pdf') => {
    const excelHeaders = [
      'No',
      'NISN',
      'Nama Lengkap',
      'L/P',
      'Kelas Terakhir',
      'Tahun Lulus',
      'Status Lulus',
      'Status Sekolah Lanjutan',
      'Jenjang',
      'Nama Sekolah Lanjutan',
      'Jurusan / Peminatan',
      'No. Kontak',
      'Keterangan',
    ];

    if (format === 'excel') {
      const excelRows = filteredAlumni.map((a, idx) => [
        idx + 1,
        a.nisn || '-',
        a.name,
        a.gender === 'Perempuan' ? 'P' : 'L',
        a.lastClass || '-',
        a.graduationYear,
        a.statusLulus || 'Lulus',
        a.destinationType,
        a.destinationLevel,
        a.destinationSchool || '-',
        a.majorOrProgram || '-',
        a.phone || '-',
        a.notes || '-',
      ]);
      downloadExcel(
        `Data_Alumni_SMPN50_${filterYear === 'all' ? 'Semua' : filterYear}.xlsx`,
        excelHeaders,
        excelRows,
        'Data Alumni'
      );
    } else {
      const headers = ['No', 'NISN', 'Nama Lengkap', 'Kelas Terakhir', 'Thn Lulus', 'Status Sekolah', 'Jenjang', 'Nama Sekolah Lanjutan'];
      const body = filteredAlumni.map((a, idx) => [
        String(idx + 1),
        a.nisn || '-',
        a.name,
        a.lastClass || '-',
        String(a.graduationYear),
        a.destinationType,
        a.destinationLevel,
        a.destinationSchool || '-',
      ]);
      printTablePDF(
        `LAPORAN TRACKING DATA ALUMNI (${filterYear === 'all' ? 'Semua Angkatan' : `Angkatan ${filterYear}`})`,
        headers,
        body,
        headmasterName
      );
    }
  };

  const handleDownloadAlumniTemplate = () => {
    const templateHeaders = [
      'NISN',
      'Nama Lengkap',
      'Jenis Kelamin',
      'Kelas Terakhir',
      'Tahun Lulus',
      'Status Sekolah (Negeri/Swasta/Belum Terdata)',
      'Jenjang (SMA/SMK/MA/Pondok Pesantren/Lainnya)',
      'Nama Sekolah Lanjutan',
      'Jurusan / Peminatan',
      'No HP',
      'Keterangan',
    ];
    const templateRows = [
      [
        '0091234567',
        'Contoh Nama Alumni',
        'Laki-laki',
        'Kelas IX-A',
        currentYear,
        'Negeri',
        'SMA',
        'SMAN 14 Jakarta',
        'IPA / Kurikulum Merdeka',
        '08123456789',
        'Diterima jalur zonasi',
      ],
    ];
    downloadExcel(
      'Template_Import_Tracking_Alumni_SMPN50.xlsx',
      templateHeaders,
      templateRows,
      'Template Alumni'
    );
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const matrixRows = await new Promise<any[][]>((resolve, reject) => {
        parseExcel(file, resolve, reject);
      });

      if (!matrixRows || matrixRows.length < 2) {
        showNotice('error', 'File Excel kosong atau tidak memiliki baris data alumni.');
        return;
      }

      const rawHeaders = (matrixRows[0] || []).map((h) => String(h || '').trim().toLowerCase());
      const findColValue = (cells: any[], candidates: string[]) => {
        for (const cand of candidates) {
          const exactIdx = rawHeaders.findIndex((h) => h === cand);
          if (exactIdx !== -1) return cells[exactIdx];
        }
        for (const cand of candidates) {
          const partialIdx = rawHeaders.findIndex((h) => h.includes(cand));
          if (partialIdx !== -1) return cells[partialIdx];
        }
        return '';
      };

      const records: AlumniRecord[] = matrixRows
        .slice(1)
        .map((cells: any[], idx: number) => {
          const name = String(findColValue(cells, ['nama lengkap', 'nama', 'name']) || '').trim();
          if (!name || name.toLowerCase().includes('contoh nama alumni')) return null;

          const nisn = String(findColValue(cells, ['nisn']) || '').trim() || '-';
          const rawGender = String(findColValue(cells, ['jenis kelamin', 'l/p', 'gender']) || '').toLowerCase();
          const gender: 'Laki-laki' | 'Perempuan' =
            rawGender === 'p' || rawGender.includes('perempuan') ? 'Perempuan' : 'Laki-laki';
          const lastClass = String(findColValue(cells, ['kelas terakhir', 'kelas']) || 'Kelas IX').trim();
          const graduationYear = Number(findColValue(cells, ['tahun lulus', 'angkatan'])) || currentYear;

          const rawType = String(
            findColValue(cells, ['status sekolah', 'status sekolah lanjutan']) || ''
          ).toLowerCase();
          const destinationType: AlumniDestinationType = rawType.includes('negeri')
            ? 'Negeri'
            : rawType.includes('swasta')
            ? 'Swasta'
            : 'Belum Terdata';

          const rawLevel = String(findColValue(cells, ['jenjang']) || '').toUpperCase();
          const destinationLevel: AlumniDestinationLevel = rawLevel.includes('SMK')
            ? 'SMK'
            : rawLevel === 'MA' || rawLevel.includes('ALIYAH')
            ? 'MA'
            : rawLevel.includes('PESANTREN') || rawLevel.includes('PONDOK')
            ? 'Pondok Pesantren'
            : rawLevel === 'SMA'
            ? 'SMA'
            : 'Lainnya';

          const destinationSchool =
            String(findColValue(cells, ['nama sekolah lanjutan', 'sekolah lanjutan']) || '').trim() || '-';
          const majorOrProgram = String(findColValue(cells, ['jurusan', 'peminatan']) || '').trim();
          const phone = String(findColValue(cells, ['no hp', 'no. kontak', 'telepon', 'hp']) || '').trim();
          const notes = String(findColValue(cells, ['keterangan', 'catatan']) || '').trim();

          return {
            id: `alm-${nisn !== '-' ? nisn : Date.now()}-${idx}`,
            name,
            nisn,
            gender,
            lastClass,
            graduationYear,
            phone,
            destinationType,
            destinationLevel,
            destinationSchool,
            majorOrProgram,
            statusLulus: 'Lulus' as const,
            notes,
            recordedBy: adminName,
            updatedAt: new Date().toISOString(),
          };
        })
        .filter(Boolean) as AlumniRecord[];

      if (records.length === 0) {
        showNotice('error', 'Tidak ada baris valid yang ditemukan untuk diimpor.');
        return;
      }

      await onSaveAlumniBatch(records);
      showNotice('success', `Berhasil mengimpor ${records.length} data tracking alumni.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Gagal membaca file Excel alumni.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Status Toast Banner */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button type="button" onClick={() => setStatusBanner(null)} className="p-1 hover:bg-black/5 rounded-lg cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header & KPI Cards */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                Kelola Data Alumni &amp; Tracking Lulusan Kelas 9
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Luluskan siswa Kelas 9 dari Siswa Aktif menjadi Alumni serta pantau keterserapan ke Sekolah Negeri maupun Swasta secara real-time.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('tracking')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                subTab === 'tracking'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Tracking Alumni ({alumni.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('pelulusan')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                subTab === 'pelulusan'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700'
              }`}
            >
              <ArrowRightCircle className="w-3.5 h-3.5" />
              <span>Luluskan Kelas 9 ({grade9Students.length})</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Alumni</span>
              <span className="text-2xl font-black text-slate-800 tabular-nums">{summary.total}</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-emerald-700 uppercase block">Sekolah Negeri</span>
              <span className="text-2xl font-black text-emerald-900 tabular-nums">
                {summary.negeri}{' '}
                <span className="text-xs font-bold text-emerald-600">({summary.negeriPct}%)</span>
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <School className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-amber-700 uppercase block">Sekolah Swasta</span>
              <span className="text-2xl font-black text-amber-900 tabular-nums">
                {summary.swasta}{' '}
                <span className="text-xs font-bold text-amber-600">({summary.swastaPct}%)</span>
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Belum Terdata</span>
              <span className="text-2xl font-black text-slate-700 tabular-nums">{summary.belumTerdata}</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* SUBTAB 1: TRACKING & CRUD ALUMNI */}
      {subTab === 'tracking' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NISN, sekolah tujuan..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-indigo-400"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 bg-white outline-none cursor-pointer"
                >
                  <option value="all">Semua Tahun Lulus</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      Lulusan {yr}
                    </option>
                  ))}
                </select>

                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as any)}
                  className="border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 bg-white outline-none cursor-pointer"
                >
                  <option value="all">Semua Status Sekolah</option>
                  <option value="Negeri">Sekolah Negeri</option>
                  <option value="Swasta">Sekolah Swasta</option>
                  <option value="Belum Terdata">Belum Terdata</option>
                </select>

                <select
                  value={filterLevel}
                  onChange={(e) => setFilterLevel(e.target.value as any)}
                  className="border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 bg-white outline-none cursor-pointer"
                >
                  <option value="all">Semua Jenjang</option>
                  {DESTINATION_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openAddModal}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Alumni</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadAlumniTemplate}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Unduh Template Excel Import Alumni"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Template</span>
              </button>

              <label className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Import Excel</span>
                <input type="file" accept=".xlsx,.xls" onChange={handleImportExcel} className="hidden" />
              </label>

              <button
                type="button"
                onClick={() => handleExportAlumni('excel')}
                className="px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={() => handleExportAlumni('pdf')}
                className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-rose-500" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          {/* Alumni Table */}
          {filteredAlumni.length === 0 ? (
            <div className="p-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl space-y-2">
              <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-600">Belum ada data alumni yang sesuai filter</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Anda dapat menambahkan alumni secara manual, mengimpor file Excel, atau langsung memindahkan siswa Kelas 9 melalui tab{' '}
                <button
                  type="button"
                  onClick={() => setSubTab('pelulusan')}
                  className="text-emerald-600 font-bold underline cursor-pointer"
                >
                  Luluskan Kelas 9
                </button>
                .
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">No</th>
                    <th className="py-3 px-3">Nama Alumni &amp; NISN</th>
                    <th className="py-3 px-3">Kelas Terakhir</th>
                    <th className="py-3 px-3 text-center">Tahun Lulus</th>
                    <th className="py-3 px-3">Status Lanjutan</th>
                    <th className="py-3 px-3">Sekolah Lanjutan &amp; Jurusan</th>
                    <th className="py-3 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAlumni.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 text-center font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-800">{item.name}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          NISN: {item.nisn || '-'} &bull; {item.gender || 'Laki-laki'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700">{item.lastClass}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold text-[10px] tabular-nums">
                          {item.graduationYear}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                            item.destinationType === 'Negeri'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : item.destinationType === 'Swasta'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {item.destinationType} &bull; {item.destinationLevel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-bold text-slate-800">{item.destinationSchool || '-'}</p>
                        {item.majorOrProgram && (
                          <p className="text-[11px] text-slate-500">Minat/Jurusan: {item.majorOrProgram}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-600 cursor-pointer"
                            title="Edit Tracking Alumni"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                isOpen: true,
                                title: 'Hapus Data Alumni?',
                                message: `Data alumni atas nama "${item.name}" akan dihapus permanen dari database.`,
                                confirmText: 'Hapus',
                                onConfirm: async () => {
                                  setConfirmState((prev) => ({ ...prev, isOpen: false }));
                                  await onDeleteAlumni(item.id);
                                  showNotice('success', `Data alumni ${item.name} telah dihapus.`);
                                },
                              })
                            }
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Hapus Data Alumni"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: PELULUSAN SISWA KELAS 9 (SISWA AKTIF -> ALUMNI) */}
      {subTab === 'pelulusan' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-5">
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-emerald-950 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>Perpindahan Status Siswa Aktif Kelas 9 Menjadi Alumni (Lulus)</span>
              </h3>
              <p className="text-xs text-emerald-800/80">
                Siswa yang diluluskan akan otomatis tercatat di Data Alumni, statusnya menjadi <strong>Lulus</strong>, dan dikeluarkan dari daftar Siswa Aktif sehingga grafik Beranda &amp; Portal SIAS tetap akurat.
              </p>
            </div>
            <span className="text-xs font-black px-3 py-1.5 rounded-xl bg-white text-emerald-700 border border-emerald-200 shrink-0 self-start md:self-auto">
              Terpilih: {selectedStudentIds.length} / {grade9Students.length} Siswa
            </span>
          </div>

          {/* Graduation Settings Form */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Tahun Kelulusan</label>
              <input
                type="number"
                min={2015}
                max={2099}
                value={gradYear}
                onChange={(e) => setGradYear(Number(e.target.value) || currentYear)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Status Awal Sekolah Lanjutan</label>
              <select
                value={gradDefaultType}
                onChange={(e) => setGradDefaultType(e.target.value as AlumniDestinationType)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white outline-none focus:border-emerald-500 cursor-pointer"
              >
                {DESTINATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Jenjang Awal</label>
              <select
                value={gradDefaultLevel}
                onChange={(e) => setGradDefaultLevel(e.target.value as AlumniDestinationLevel)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white outline-none focus:border-emerald-500 cursor-pointer"
              >
                {DESTINATION_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Sekolah Lanjutan (Opsional)</label>
              <input
                type="text"
                value={gradDefaultSchool}
                onChange={(e) => setGradDefaultSchool(e.target.value)}
                placeholder="Kosongkan jika diisi belakangan"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-emerald-500"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <input
                type="text"
                value={gradNotes}
                onChange={(e) => setGradNotes(e.target.value)}
                placeholder="Catatan kelulusan / SK Kepala Sekolah (opsional, misal: SK Kelulusan Tahun 2026)..."
                className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                disabled={selectedStudentIds.length === 0 || isGraduating}
                onClick={handleConfirmGraduation}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed transition-colors shrink-0"
              >
                <GraduationCap className="w-4 h-4" />
                <span>
                  {isGraduating
                    ? 'Memproses Pelulusan...'
                    : `Luluskan & Pindahkan (${selectedStudentIds.length} Siswa)`}
                </span>
              </button>
            </div>
          </div>

          {/* Filter & Select Grade 9 Students */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={gradSearch}
                  onChange={(e) => setGradSearch(e.target.value)}
                  placeholder="Cari nama / NISN Kelas 9..."
                  className="pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs outline-none focus:border-emerald-500"
                />
              </div>
              <select
                value={gradClassFilter}
                onChange={(e) => setGradClassFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-bold bg-white outline-none cursor-pointer"
              >
                <option value="all">Semua Rombel Kelas 9 ({grade9Students.length})</option>
                {grade9Classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSelectAllFilteredGrade9}
              disabled={filteredGrade9Students.length === 0}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {filteredGrade9Students.length > 0 &&
                filteredGrade9Students.every((s) => selectedStudentIds.includes(s.id))
                  ? 'Batal Pilih Semua Tampil'
                  : `Pilih Semua Tampil (${filteredGrade9Students.length})`}
              </span>
            </button>
          </div>

          {filteredGrade9Students.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-xs text-slate-500 font-semibold">
              Tidak ada siswa aktif Kelas 9 yang ditemukan untuk diluluskan.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200/80 rounded-xl max-h-[420px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">Pilih</th>
                    <th className="py-3 px-3">Nama Siswa</th>
                    <th className="py-3 px-3">NISN</th>
                    <th className="py-3 px-3">Kelas</th>
                    <th className="py-3 px-3">L/P</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGrade9Students.map((student) => {
                    const checked = selectedStudentIds.includes(student.id);
                    return (
                      <tr
                        key={student.id}
                        onClick={() => handleToggleStudentSelection(student.id)}
                        className={`cursor-pointer transition-colors ${
                          checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleStudentSelection(student.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-4 h-4 accent-emerald-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-800">{student.name}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">{student.nisn || '-'}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700">
                          {getSchoolClassName(student.classId, classes)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{student.gender || 'Laki-laki'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT ALUMNI MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-indigo-600" />
                <span>{editingAlumni ? 'Edit Tracking Alumni' : 'Tambah Data Alumni'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-3.5 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Nama Lengkap Alumni *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Nama lengkap sesuai ijazah"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">NISN</label>
                  <input
                    type="text"
                    value={formNisn}
                    onChange={(e) => setFormNisn(e.target.value)}
                    placeholder="00xxxxxxxx"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jenis Kelamin</label>
                  <select
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value as 'Laki-laki' | 'Perempuan')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white outline-none focus:border-indigo-500"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kelas Terakhir (SMP)</label>
                  <input
                    type="text"
                    value={formLastClass}
                    onChange={(e) => setFormLastClass(e.target.value)}
                    placeholder="Contoh: Kelas IX-A"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tahun Lulus</label>
                  <input
                    type="number"
                    min={2015}
                    max={2099}
                    value={formGradYear}
                    onChange={(e) => setFormGradYear(Number(e.target.value) || currentYear)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Status Sekolah Lanjutan *</label>
                  <select
                    value={formDestType}
                    onChange={(e) => setFormDestType(e.target.value as AlumniDestinationType)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-bold outline-none focus:border-indigo-500"
                  >
                    {DESTINATION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t === 'Negeri' ? 'Sekolah Negeri' : t === 'Swasta' ? 'Sekolah Swasta' : 'Belum Terdata'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jenjang Lanjutan</label>
                  <select
                    value={formDestLevel}
                    onChange={(e) => setFormDestLevel(e.target.value as AlumniDestinationLevel)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white outline-none focus:border-indigo-500"
                  >
                    {DESTINATION_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Nama Sekolah Lanjutan</label>
                  <input
                    type="text"
                    value={formDestSchool}
                    onChange={(e) => setFormDestSchool(e.target.value)}
                    placeholder="Contoh: SMAN 14 Jakarta / SMKN 22 Jakarta / SMA Labschool"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jurusan / Peminatan</label>
                  <input
                    type="text"
                    value={formMajor}
                    onChange={(e) => setFormMajor(e.target.value)}
                    placeholder="Opsional (misal: TKJ, Akuntansi)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nomor Kontak / WA</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Keterangan / Jalur Masuk</label>
                  <textarea
                    rows={2}
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Contoh: Diterima melalui SPMB Jalur Prestasi Akademik"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isSavingForm ? 'Menyimpan...' : editingAlumni ? 'Simpan Perubahan' : 'Simpan Alumni'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}
