import React, { useState, useMemo } from 'react';
import { Student, SchoolClass, StudentExamSubmission, ExamGrade, ExamSchedule } from '../types';
import { Download, FileSpreadsheet, Search, Filter, Printer, FileText, CheckCircle2, AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { downloadExcel } from '../utils/excelExport';
import { printTablePDF } from '../utils/printHelper';
import { downloadDocx } from '../utils/docxExport';
import { getSchoolClassName, isSameClass } from '../utils/classUtils';
import ConfirmModal from './ConfirmModal';

export interface CbtResetTarget {
  id: string;
  source: 'cbt_submission' | 'exam_grade';
  studentId: string;
  studentName?: string;
  subject: string;
  date: string;
  examScheduleId?: string;
  linkedSubmissionId?: string;
  linkedGradeId?: string;
}

interface CbtScoreExporterProps {
  students: Student[];
  classes: SchoolClass[];
  studentSubmissions?: StudentExamSubmission[];
  examGrades?: ExamGrade[];
  examSchedules?: ExamSchedule[];
  teacherId?: string;
  themeColor?: 'amber' | 'teal' | 'indigo';
  onResetCbtResults?: (targets: CbtResetTarget[]) => Promise<void> | void;
}

export const CbtScoreExporter: React.FC<CbtScoreExporterProps> = ({
  students,
  classes,
  studentSubmissions = [],
  examGrades = [],
  examSchedules = [],
  themeColor = 'amber',
  onResetCbtResults
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [exportWarning, setExportWarning] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Ya, Reset Nilai',
    onConfirm: () => {},
  });

  // Extract unique subjects from schedules, submissions, and grades
  const availableSubjects = useMemo(() => {
    const subjectsSet = new Set<string>();
    examSchedules.forEach(s => s.subject && subjectsSet.add(s.subject));
    studentSubmissions.forEach(s => s.subject && subjectsSet.add(s.subject));
    examGrades.forEach(g => g.subject && subjectsSet.add(g.subject));

    if (subjectsSet.size === 0) {
      return [
        'Pendidikan Agama dan Budi Pekerti',
        'Pendidikan Pancasila',
        'Bahasa Indonesia',
        'Matematika',
        'Ilmu Pengetahuan Alam (IPA)',
        'Ilmu Pengetahuan Sosial (IPS)',
        'Bahasa Inggris',
        'Informatika',
        'PJOK',
        'Seni dan Prakarya'
      ];
    }
    return Array.from(subjectsSet).sort();
  }, [examSchedules, studentSubmissions, examGrades]);

  // Unified list of CBT results (merging student_submissions and exam_grades cleanly)
  const combinedResults = useMemo(() => {
    const results: Array<{
      id: string;
      studentId: string;
      studentName: string;
      nisn: string;
      classId: string;
      className: string;
      subject: string;
      score: number;
      status: 'Lulus' | 'Remedial';
      date: string;
      source: 'cbt_submission' | 'exam_grade';
      examType: string;
      examScheduleId?: string;
      linkedSubmissionId?: string;
      linkedGradeId?: string;
    }> = [];

    // 1. Process student CBT submissions
    studentSubmissions.forEach((sub) => {
      const student = students.find((s) => s.id === sub.studentId);
      const rawClassId = sub.classId || student?.classId || '';
      const resolvedClassName = getSchoolClassName(rawClassId, classes);
      const schedule = examSchedules.find((sch) => sch.id === sub.examScheduleId);

      // Look for linked exam_grade saved alongside this submission
      const linkedGrade = examGrades.find(
        (g) =>
          g.studentId === sub.studentId &&
          (
            (sub.examScheduleId && g.id.endsWith(`-${sub.examScheduleId}`)) ||
            (g.subject === (sub.subject || schedule?.subject) && schedule?.date && g.date === schedule.date)
          )
      );

      const score = linkedGrade?.score ?? (sub.score !== undefined ? sub.score : 0);
      const dateStr =
        schedule?.date ||
        linkedGrade?.date ||
        (sub.submittedAt ? sub.submittedAt.split('T')[0] : new Date().toISOString().split('T')[0]);

      results.push({
        id: sub.id,
        studentId: sub.studentId,
        studentName: sub.studentName || student?.name || 'Siswa',
        nisn: student?.nisn || '-',
        classId: rawClassId,
        className: resolvedClassName,
        subject: sub.subject || schedule?.subject || 'CBT',
        score: Math.round(score),
        status: score >= (schedule?.kkm ?? 75) ? 'Lulus' : 'Remedial',
        date: dateStr,
        source: 'cbt_submission',
        examType: schedule?.examType || schedule?.type || 'Evaluasi CBT',
        examScheduleId: sub.examScheduleId,
        linkedSubmissionId: sub.id,
        linkedGradeId: linkedGrade?.id,
      });
    });

    // 2. Process standalone exam grades not already paired above
    examGrades.forEach((g) => {
      const alreadyPaired = results.some(
        (r) =>
          r.linkedGradeId === g.id ||
          (r.studentId === g.studentId && r.subject === g.subject && r.date === g.date)
      );
      if (!alreadyPaired) {
        const student = students.find((s) => s.id === g.studentId);
        const rawClassId = g.classId || student?.classId || '';
        const resolvedClassName = getSchoolClassName(rawClassId, classes);

        results.push({
          id: g.id,
          studentId: g.studentId,
          studentName: student?.name || 'Siswa',
          nisn: student?.nisn || '-',
          classId: rawClassId,
          className: resolvedClassName,
          subject: g.subject,
          score: Math.round(g.score),
          status: g.status || (g.score >= 75 ? 'Lulus' : 'Remedial'),
          date: g.date || new Date().toISOString().split('T')[0],
          source: 'exam_grade',
          examType: g.examType || 'Ujian CBT',
          linkedGradeId: g.id,
        });
      }
    });

    return results;
  }, [studentSubmissions, examGrades, students, classes, examSchedules]);

  // Filtered CBT results
  const filteredResults = useMemo(() => {
    return combinedResults.filter((res) => {
      // Filter by class
      if (selectedClassId !== 'all' && !isSameClass(res.classId, selectedClassId, classes)) {
        return false;
      }
      // Filter by subject
      if (selectedSubject !== 'all' && res.subject !== selectedSubject) {
        return false;
      }
      // Filter by search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = res.studentName.toLowerCase().includes(q);
        const matchNisn = res.nisn.toLowerCase().includes(q);
        const matchSubject = res.subject.toLowerCase().includes(q);
        if (!matchName && !matchNisn && !matchSubject) return false;
      }
      return true;
    });
  }, [combinedResults, selectedClassId, selectedSubject, searchQuery, classes]);

  const executeReset = async (targets: CbtResetTarget[], successLabel: string) => {
    if (!onResetCbtResults || targets.length === 0) return;
    setIsResetting(true);
    setExportWarning(null);
    try {
      await onResetCbtResults(targets);
      setActionNotice(successLabel);
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err) {
      console.error('Failed to reset CBT results:', err);
      setExportWarning('Gagal menghapus/mereset nilai CBT dari database. Silakan coba kembali.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleRequestDeleteRow = (row: (typeof filteredResults)[number]) => {
    if (!onResetCbtResults) return;
    setConfirmState({
      isOpen: true,
      title: 'Reset / Hapus Nilai CBT Siswa',
      message: `Apakah Anda yakin ingin menghapus nilai CBT (${row.score}/100) atas nama ${row.studentName} untuk mata pelajaran ${row.subject}? Data pengerjaan siswa juga akan direset sehingga siswa dapat mengerjakan ulang apabila jadwal ujian masih aktif.`,
      confirmText: 'Ya, Hapus & Reset',
      onConfirm: () => {
        void executeReset(
          [
            {
              id: row.id,
              source: row.source,
              studentId: row.studentId,
              studentName: row.studentName,
              subject: row.subject,
              date: row.date,
              examScheduleId: row.examScheduleId,
              linkedSubmissionId: row.linkedSubmissionId,
              linkedGradeId: row.linkedGradeId,
            },
          ],
          `Nilai CBT ${row.studentName} (${row.subject}) berhasil dihapus & direset.`
        );
      },
    });
  };

  const handleRequestBatchReset = () => {
    if (!onResetCbtResults || filteredResults.length === 0) return;
    const classLabel = selectedClassId === 'all' ? 'Semua Kelas' : getSchoolClassName(selectedClassId, classes);
    const subjectLabel = selectedSubject === 'all' ? 'Semua Mata Pelajaran' : selectedSubject;
    setConfirmState({
      isOpen: true,
      title: `Reset ${filteredResults.length} Nilai CBT Terfilter`,
      message: `Anda akan menghapus dan mereset ${filteredResults.length} entri nilai & jawaban CBT untuk filter: ${classLabel} • ${subjectLabel}. Siswa terdampak dapat mengerjakan ulang CBT jika jadwal masih aktif. Tindakan ini tidak dapat dibatalkan.`,
      confirmText: `Ya, Reset ${filteredResults.length} Nilai`,
      onConfirm: () => {
        const targets: CbtResetTarget[] = filteredResults.map((row) => ({
          id: row.id,
          source: row.source,
          studentId: row.studentId,
          studentName: row.studentName,
          subject: row.subject,
          date: row.date,
          examScheduleId: row.examScheduleId,
          linkedSubmissionId: row.linkedSubmissionId,
          linkedGradeId: row.linkedGradeId,
        }));
        void executeReset(
          targets,
          `Berhasil mereset ${targets.length} data nilai & pengerjaan CBT (${classLabel} • ${subjectLabel}).`
        );
      },
    });
  };

  // Excel Export Handler
  const handleExportExcel = () => {
    if (filteredResults.length === 0) {
      setExportWarning('Tidak ada data nilai CBT yang memenuhi kriteria filter.');
      return;
    }
    setExportWarning(null);

    const classNameStr = selectedClassId === 'all' ? 'Semua_Kelas' : getSchoolClassName(selectedClassId, classes);
    const subjectStr = selectedSubject === 'all' ? 'Semua_Mapel' : selectedSubject.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `Nilai_CBT_${classNameStr}_${subjectStr}_${new Date().toISOString().split('T')[0]}`;

    const headers = ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Kategori Ujian', 'Nilai CBT (0-100)', 'Status KKM (≥75)', 'Tanggal Pengerjaan'];
    const rows = filteredResults.map((r, idx) => [
      idx + 1,
      r.nisn,
      r.studentName,
      r.className,
      r.subject,
      r.examType,
      r.score,
      r.status,
      r.date
    ]);

    downloadExcel(`${fileName}.xlsx`, headers, rows, 'Nilai CBT Siswa');
  };

  // PDF Print Handler
  const handlePrintPdf = () => {
    if (filteredResults.length === 0) {
      setExportWarning('Tidak ada data nilai CBT yang memenuhi kriteria filter.');
      return;
    }
    setExportWarning(null);

    const classNameStr = selectedClassId === 'all' ? 'Semua Kelas' : getSchoolClassName(selectedClassId, classes);
    const subjectStr = selectedSubject === 'all' ? 'Semua Mata Pelajaran' : selectedSubject;

    const pdfTitle = `REKAPITULASI HASIL NILAI UJIAN CBT SISWA - ${classNameStr} (${subjectStr})`;
    const pdfHeaders = ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Nilai CBT', 'Status KKM', 'Tanggal'];
    const pdfRows = filteredResults.map((r, idx) => [
      (idx + 1).toString(),
      r.nisn,
      r.studentName,
      r.className,
      r.subject,
      `${r.score} / 100`,
      r.status,
      r.date
    ]);

    printTablePDF(pdfTitle, pdfHeaders, pdfRows);
  };

  // Word (.docx) Export Handler
  const handleExportDocx = () => {
    if (filteredResults.length === 0) {
      setExportWarning('Tidak ada data nilai CBT yang memenuhi kriteria filter.');
      return;
    }
    setExportWarning(null);

    const classNameStr = selectedClassId === 'all' ? 'Semua Kelas' : getSchoolClassName(selectedClassId, classes);
    const subjectStr = selectedSubject === 'all' ? 'Semua Mata Pelajaran' : selectedSubject;
    const classSlug = selectedClassId === 'all' ? 'Semua_Kelas' : getSchoolClassName(selectedClassId, classes);
    const subjectSlug = selectedSubject === 'all' ? 'Semua_Mapel' : selectedSubject.replace(/[^a-zA-Z0-9]/g, '_');

    const title = `REKAPITULASI HASIL NILAI UJIAN CBT SISWA - ${classNameStr} (${subjectStr})`;
    const headers = ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Kategori Ujian', 'Nilai CBT (0-100)', 'Status KKM (≥75)', 'Tanggal Pengerjaan'];
    const rows = filteredResults.map((r, idx) => [
      idx + 1,
      r.nisn,
      r.studentName,
      r.className,
      r.subject,
      r.examType,
      r.score,
      r.status,
      r.date
    ]);

    downloadDocx(`Nilai_CBT_${classSlug}_${subjectSlug}_${new Date().toISOString().split('T')[0]}.docx`, title, headers, rows);
  };

  const btnBgClass = themeColor === 'amber'
    ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-200'
    : themeColor === 'teal'
    ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-200'
    : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200';

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmText={confirmState.confirmText}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
        isDanger
      />

      {exportWarning && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            {exportWarning}
          </span>
          <button type="button" onClick={() => setExportWarning(null)} className="text-amber-700 hover:text-amber-900 font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {actionNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            {actionNotice}
          </span>
          <button type="button" onClick={() => setActionNotice(null)} className="text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <span>Download &amp; Kelola Nilai CBT Siswa</span>
            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
              Otomatis Real-time
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Nilai diambil otomatis dari pengerjaan CBT siswa. Anda dapat memfilter, mengunduh (Word/PDF/Excel), atau menghapus/mereset nilai CBT siswa.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onResetCbtResults && filteredResults.length > 0 && (
            <button
              type="button"
              disabled={isResetting}
              onClick={handleRequestBatchReset}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl border border-rose-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Hapus dan reset seluruh nilai CBT sesuai filter aktif agar siswa bisa mengulang"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
              <span>Reset Terfilter ({filteredResults.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportDocx}
            className="px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-xs rounded-xl border border-blue-200 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-blue-600" />
            <span>Word (.docx)</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>PDF (.pdf)</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-md ${btnBgClass}`}
          >
            <Download className="w-4 h-4" />
            <span>Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Filter Controls Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 text-xs">
        {/* Class Filter */}
        <div className="space-y-1">
          <label className="block font-bold text-slate-600 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            Filter Kelas:
          </label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium text-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          >
            <option value="all">Semua Kelas ({classes.length} Kelas)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Subject Filter */}
        <div className="space-y-1">
          <label className="block font-bold text-slate-600 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            Filter Mata Pelajaran:
          </label>
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium text-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {availableSubjects.map((sbj) => (
              <option key={sbj} value={sbj}>
                {sbj}
              </option>
            ))}
          </select>
        </div>

        {/* Search Input */}
        <div className="space-y-1">
          <label className="block font-bold text-slate-600 flex items-center gap-1">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            Cari Nama / NISN Siswa:
          </label>
          <input
            type="text"
            placeholder="Ketik nama atau NISN..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-medium text-slate-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Results Summary & Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Menampilkan <strong className="text-slate-800">{filteredResults.length}</strong> entri nilai CBT</span>
          <span className="text-slate-400">Rata-rata Nilai: <strong className="text-emerald-600">{filteredResults.length > 0 ? Math.round(filteredResults.reduce((a, b) => a + b.score, 0) / filteredResults.length) : 0}</strong></span>
        </div>

        {filteredResults.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="font-bold text-slate-600 text-sm">Belum Ada Data Nilai CBT Tersedia</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Siswa belum mengerjakan ujian CBT untuk filter kelas &amp; mata pelajaran ini, atau belum ada pengerjaan yang tersimpan.
            </p>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-xl overflow-x-auto shadow-inner">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3 w-12 text-center">No</th>
                  <th className="p-3">NISN</th>
                  <th className="p-3">Nama Siswa</th>
                  <th className="p-3">Kelas</th>
                  <th className="p-3">Mata Pelajaran</th>
                  <th className="p-3 text-center">Skor CBT</th>
                  <th className="p-3 text-center">Status KKM</th>
                  <th className="p-3 text-right">Tanggal Selesai</th>
                  {onResetCbtResults && <th className="p-3 text-center">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredResults.map((r, idx) => (
                  <tr key={r.id + idx} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 text-center font-semibold text-slate-400">{idx + 1}</td>
                    <td className="p-3 font-mono text-slate-500">{r.nisn}</td>
                    <td className="p-3 font-bold text-slate-800">{r.studentName}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md font-bold text-[11px] border border-indigo-100">
                        {r.className}
                      </span>
                    </td>
                    <td className="p-3 font-semibold text-slate-700">{r.subject}</td>
                    <td className="p-3 text-center">
                      <span className={`text-sm font-extrabold ${r.score >= 75 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {r.score}
                      </span>
                      <span className="text-[10px] text-slate-400">/100</span>
                    </td>
                    <td className="p-3 text-center">
                      {r.status === 'Lulus' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Lulus
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-100 text-rose-800 text-[10px] font-bold rounded-full">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          Remedial
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right font-medium text-slate-500">{r.date}</td>
                    {onResetCbtResults && (
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          disabled={isResetting}
                          onClick={() => handleRequestDeleteRow(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                          title="Hapus & Reset nilai CBT siswa ini"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
