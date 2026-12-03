import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  Shield,
  BookOpen,
  GraduationCap,
  HeartHandshake,
  Eye,
  User,
  Users,
  LogOut,
  Database,
  School,
  Activity,
  ArrowRight,
  Sparkles,
  Info,
  X,
  TrendingUp,
  Globe,
  Calendar,
  Award,
  FileCheck,
  CheckCircle2,
  Percent,
  FileText,
  BarChart2,
  AlertTriangle,
  UserCheck,
  UserPlus,
  Search,
  Save,
  MessageSquare,
  Check,
  Menu,
  ChevronLeft,
  Wifi,
  WifiOff,
  RefreshCw,
  AlertCircle,
  Instagram,
  MessageCircle,
  Mail,
  ShieldCheck,
  CreditCard,
  Package,
  ClipboardList,
  DollarSign,
  Sun,
  Moon,
  LayoutDashboard,
  Leaf,
  Recycle,
  DoorOpen,
  ClipboardCheck,
  MessageSquareText,
  Library
} from 'lucide-react';
import { useDownload } from './context/DownloadContext';
import UnifiedDownloadMenu from './components/UnifiedDownloadMenu';

import { normalizeClassId, getSchoolClassName } from './utils/classUtils';
import { safeLocalStorageSet, safeLocalStorageGet } from './utils/storageHelper';
import {
  signInWithGoogle,
  signOutUser,
  pingFirestoreServer,
  testDatabaseReadWrite,
  getCollectionDocs,
  deleteDocumentsByField,
  getActiveDbBackend,
  isSupabaseConfigured,
  onFirestoreQuotaChange,
  isQuotaExceededError,
  formatFirestoreErrorMessage,
  FIRESTORE_UPGRADE_URL,
  setSupabaseClientRole,
  setSupabaseActiveStudentKeys,
  refreshSupabasePoolerStatus,
  getDocumentById,
  queryDocumentsByField,
  queryDocumentsByFieldValues,
  getPublicSchoolStats
} from './lib/firebase';
import { computePublicSchoolStats, PublicSchoolStats } from './utils/schoolStatsHelper';
import {
  sanitizeSecurityInput,
  checkLoginRateLimit,
  recordFailedLogin,
  resetLoginRateLimit
} from './utils/securityHelper';

import {
  Student,
  Teacher,
  SchoolClass,
  Attendance,
  ViolationType,
  StudentViolation,
  CounselorNote,
  HomeroomNote,
  ParentMessage,
  UserRole,
  ExamSchedule,
  ExamGrade,
  AbsentTeacher,
  ImportantEvent,
  TeachingJournal,
  BimbinganJournal,
  BimbinganSchedule,
  PendingRegistration,
  StudentAchievement,
  PemberkasanSchedule,
  NomorSurat,
  InventoryItem,
  InventoryLoan,
  BosBopReport,
  StudentExamSubmission,
  SchoolTimeConfig,
  ELearningMaterial,
  StudentLearningProgress,
  EcoWasteCategory,
  EcoWasteDeposit,
  EcoReward,
  EcoRedemption,
  EcoConfig,
  StudentPermitLog,
  StudentPermitType,
  PkksIndicator,
  PkksEvidenceItem,
  PkksAssessment,
  AlumniRecord,
  AlumniDestinationType,
  AlumniDestinationLevel,
  DigitalBook,
  LibraryBookLoan
} from './types';

import {
  INITIAL_CLASSES,
  DEFAULT_ADMIN_ACCOUNT,
  INITIAL_STUDENTS,
  INITIAL_VIOLATION_TYPES,
  INITIAL_ATTENDANCE,
  INITIAL_VIOLATIONS,
  INITIAL_COUNSELOR_NOTES,
  INITIAL_HOMEROOM_NOTES,
  INITIAL_PARENT_MESSAGES,
  INITIAL_EXAM_SCHEDULES,
  INITIAL_EXAM_GRADES,
  INITIAL_ABSENT_TEACHERS,
  INITIAL_IMPORTANT_EVENTS,
  INITIAL_STUDENT_ACHIEVEMENTS,
  INITIAL_PEMBERKASAN_SCHEDULES,
  INITIAL_NOMOR_SURAT,
  INITIAL_INVENTORY_ITEMS,
  INITIAL_INVENTORY_LOANS,
  INITIAL_BOS_BOP_REPORTS,
  INITIAL_SCHOOL_TIME_CONFIG,
  INITIAL_ECO_CATEGORIES,
  INITIAL_ECO_REWARDS,
  INITIAL_ECO_DEPOSITS,
  INITIAL_ECO_REDEMPTIONS,
  INITIAL_ECO_CONFIG,
  INITIAL_DIGITAL_BOOKS,
  INITIAL_LIBRARY_BOOK_LOANS
} from './data/initialData';

import {
  INITIAL_ELEARNING_MATERIALS,
  INITIAL_ELEARNING_PROGRESS
} from './data/initialELearning';
import { INITIAL_PKKS_INDICATORS } from './data/initialPkksData';

// Component Imports
import RoleBadge from './components/RoleBadge';
import SiswaPanel from './components/SiswaPanel';
import OrangTuaPanel from './components/OrangTuaPanel';
import GuruPanel from './components/GuruPanel';
import WaliKelasPanel from './components/WaliKelasPanel';
import BKPanel from './components/BKPanel';
import PiketPanel from './components/PiketPanel';
import AdminPanel from './components/AdminPanel';
import GuruWaliPanel from './components/GuruWaliPanel';
import CoachPanel from './components/CoachPanel';
import TendikPanel from './components/TendikPanel';
import PengawasPanel from './components/pkks/PengawasPanel';
import ProfileEditModal from './components/ProfileEditModal';
import RegisterModal from './components/RegisterModal';
import ReturnToWebConfirmModal from './components/common/ReturnToWebConfirmModal';
import { ScrollNavigator } from './components/ScrollNavigator';
import { CbtResetTarget } from './components/CbtScoreExporter';

// Website component imports
import WebHome from './components/website/WebHome';
import WebAkademik from './components/website/WebAkademik';
import WebKesiswaan from './components/website/WebKesiswaan';
import WebSarpras from './components/website/WebSarpras';
import WebBerita from './components/website/WebBerita';
import { syncCollection, syncHeadmaster, syncCbtConfig, saveCbtBypassPin, syncCollectionWithArray, saveDocument, deleteDocument, saveDocumentsBatch, deleteDocumentsBatch, clearAllCollections, clearDeletedIds, trackDeletedId, untrackDeletedId, deduplicateStudents, onFirestoreStatusChange, syncCardDesign } from './lib/firebase';
import { saveSchoolCardLogo } from './utils/schoolLogoHelper';
import { resolveStudentAvatarUrl } from './utils/avatarHelper';
import { INITIAL_WEB_CONTENT } from './data/initialWebContent';

export interface AppProps {
  initialMode?: 'landing' | 'portal';
}

export default function App({ initialMode }: AppProps = {}) {
  // Dark Mode State
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('theme_mode');
      if (saved) return saved === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (isDarkMode) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('theme_mode', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('theme_mode', 'light');
      }
    } catch { /* ignore */ }
  }, [isDarkMode]);

  // Contextual Download Menu for all dashboards
  const { downloadActions, clearDownloadActions } = useDownload();

  // Firebase connection monitor state
  const [dbStatus, setDbStatus] = useState<'online' | 'offline' | 'high_latency'>('online');
  const [dbLatency, setDbLatency] = useState<number>(0);
  const [lastSyncTime, setLastSyncTime] = useState<number>(Date.now());
  const [hasSyncError, setHasSyncError] = useState<boolean>(false);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(false);
  const [quotaErrorDetail, setQuotaErrorDetail] = useState<string>('');
  const [isCheckingConnection, setIsCheckingConnection] = useState<boolean>(false);
  const [isMonitorOpen, setIsMonitorOpen] = useState<boolean>(false);
  const [diagnosticResult, setDiagnosticResult] = useState<string | null>(null);
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState<boolean>(false);

  const consecutiveFailuresRef = useRef<number>(0);
  const lastSyncTimeRef = useRef<number>(Date.now());

  // Connection check function using getDocFromServer so offline/quota errors aren't masked by local cache
  const checkFirebaseConnection = useCallback(async () => {
    if (!navigator.onLine) {
      setDbStatus('offline');
      setHasSyncError(true);
      return;
    }

    setIsCheckingConnection(true);

    try {
      const startTime = performance.now();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Connection timeout')), 12000)
      );

      await Promise.race([pingFirestoreServer(), timeoutPromise]);
      if (getActiveDbBackend() === 'supabase') {
        void refreshSupabasePoolerStatus().catch(() => {});
      }

      const endTime = performance.now();
      const latencyVal = Math.round(endTime - startTime);

      setDbLatency(latencyVal);
      consecutiveFailuresRef.current = 0;
      setHasSyncError(false);
      setIsQuotaExceeded(false);
      setQuotaErrorDetail('');

      if (latencyVal > 3000) {
        setDbStatus('high_latency');
      } else {
        setDbStatus('online');
      }
      const now = Date.now();
      lastSyncTimeRef.current = now;
      setLastSyncTime(now);
    } catch (error) {
      console.warn("Connection ping notice:", error);
      consecutiveFailuresRef.current += 1;
      const activeBackend = getActiveDbBackend();
      if (activeBackend !== 'supabase' && isQuotaExceededError(error)) {
        setIsQuotaExceeded(true);
        setQuotaErrorDetail(formatFirestoreErrorMessage(error));
        setDbStatus('offline');
        setHasSyncError(true);
      } else if (activeBackend === 'supabase') {
        const msg = formatFirestoreErrorMessage(error);
        setIsQuotaExceeded(false);
        setQuotaErrorDetail(msg);
        if (
          !navigator.onLine ||
          msg.includes('Secret Key') ||
          msg.includes('sias_documents') ||
          msg.includes('RLS') ||
          consecutiveFailuresRef.current >= 4
        ) {
          setDbStatus('offline');
          setHasSyncError(true);
        } else {
          setDbStatus('high_latency');
        }
      } else if (!navigator.onLine) {
        setDbStatus('offline');
        setHasSyncError(true);
      } else if (consecutiveFailuresRef.current >= 5) {
        setDbStatus('high_latency');
      }
    } finally {
      setIsCheckingConnection(false);
    }
  }, []);

  const runDbDiagnostics = useCallback(async () => {
    const activeBackend = getActiveDbBackend();
    const backendLabel = activeBackend === 'supabase' ? 'Supabase Pro (PostgreSQL)' : 'Firebase Firestore';
    setIsRunningDiagnostic(true);
    setDiagnosticResult(`Memulai diagnosis koneksi ${backendLabel}...`);
    try {
      setDiagnosticResult(`1/2: Menguji pembacaan & hak tulis langsung ke server ${backendLabel}...`);
      const { totalMs } = await testDatabaseReadWrite();
      setDiagnosticResult(`SUKSES: Koneksi database ${backendLabel} 100% Berhasil! (Baca & Tulis server dalam ${totalMs}ms)`);
      setDbStatus('online');
      setHasSyncError(false);
      setIsQuotaExceeded(false);
      setQuotaErrorDetail('');
    } catch (err: any) {
      console.error("Diagnostic error:", err);
      const msg = formatFirestoreErrorMessage(err);
      if (activeBackend !== 'supabase' && isQuotaExceededError(err)) {
        setIsQuotaExceeded(true);
        setQuotaErrorDetail(msg);
        setDiagnosticResult(`KUOTA HABIS: ${msg}`);
      } else {
        setIsQuotaExceeded(false);
        setQuotaErrorDetail(msg);
        setDiagnosticResult(`GAGAL (${backendLabel}): ${msg}`);
      }
      setDbStatus('offline');
      setHasSyncError(true);
    } finally {
      setIsRunningDiagnostic(false);
    }
  }, []);

  // Monitor navigator online/offline & real-time database status events
  useEffect(() => {
    const handleOnline = () => {
      checkFirebaseConnection();
    };
    const handleOffline = () => {
      setDbStatus('offline');
      setHasSyncError(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribeFirestoreStatus = onFirestoreStatusChange((status, latency) => {
      if (status === 'online') {
        consecutiveFailuresRef.current = 0;
        setDbStatus('online');
        setHasSyncError(false);
        setIsQuotaExceeded(false);
        setQuotaErrorDetail('');
        if (latency !== undefined) setDbLatency(latency);
        const now = Date.now();
        lastSyncTimeRef.current = now;
        setLastSyncTime(now);
      } else if (status === 'high_latency') {
        setDbStatus('high_latency');
        if (latency !== undefined) setDbLatency(latency);
      } else if (status === 'offline') {
        setDbStatus('offline');
      }
    });

    const unsubscribeQuota = onFirestoreQuotaChange((exceeded, detail) => {
      if (getActiveDbBackend() === 'supabase') return;
      setIsQuotaExceeded(exceeded);
      setQuotaErrorDetail(detail || '');
      if (exceeded) {
        setDbStatus('offline');
        setHasSyncError(true);
      }
    });

    // Initial check (staggered slightly on load if Supabase so startup batch reads take priority)
    const initialPingTimer = window.setTimeout(() => {
      if (Date.now() - lastSyncTimeRef.current >= 8000) {
        checkFirebaseConnection();
      }
    }, 1500 + Math.floor(Math.random() * 2000));

    // Jittered 90-115s background health check; skips if real DB traffic succeeded within 60s
    let pingLoopTimer: number | null = null;
    const scheduleNextPing = () => {
      const nextDelay = 90000 + Math.floor(Math.random() * 25000);
      pingLoopTimer = window.setTimeout(() => {
        if (
          (typeof document === 'undefined' || document.visibilityState === 'visible') &&
          Date.now() - lastSyncTimeRef.current >= 60000
        ) {
          checkFirebaseConnection();
        }
        scheduleNextPing();
      }, nextDelay);
    };
    scheduleNextPing();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeFirestoreStatus();
      unsubscribeQuota();
      window.clearTimeout(initialPingTimer);
      if (pingLoopTimer !== null) window.clearTimeout(pingLoopTimer);
    };
  }, [checkFirebaseConnection]);

  // Database States
  const [students, setStudents] = useState<Student[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_students');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          if (parsed.length > 0) {
            const { uniqueStudents, removedIds } = deduplicateStudents(parsed);
            if (removedIds.length > 0) {
              deleteDocumentsBatch('students', removedIds).catch(() => {});
              safeLocalStorageSet('siakad_students', JSON.stringify(uniqueStudents));
            }
            return uniqueStudents;
          }
          return [];
        }
      }
    } catch { /* ignore */ }
    const isInit = localStorage.getItem('siakad_col_initialized_students') === 'true';
    if (!isInit) {
      return [];
    }
    return [];
  });
  const [teachers, setTeachers] = useState<Teacher[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_teachers');
      const parsed = saved ? JSON.parse(saved) : [];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
      return [DEFAULT_ADMIN_ACCOUNT];
    } catch { return [DEFAULT_ADMIN_ACCOUNT]; }
  });
  const [classes, setClasses] = useState<SchoolClass[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_classes');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [violationTypes, setViolationTypes] = useState<ViolationType[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_violation_types');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [violations, setViolations] = useState<StudentViolation[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_violations');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [attendance, setAttendance] = useState<Attendance[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_attendance');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [counselorNotes, setCounselorNotes] = useState<CounselorNote[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_counselor_notes');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [homeroomNotes, setHomeroomNotes] = useState<HomeroomNote[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_homeroom_notes');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [parentMessages, setParentMessages] = useState<ParentMessage[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_parent_messages');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [examSchedules, setExamSchedules] = useState<ExamSchedule[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_exam_schedules');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [examGrades, setExamGrades] = useState<ExamGrade[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_exam_grades');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [absentTeachers, setAbsentTeachers] = useState<AbsentTeacher[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_absent_teachers');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [importantEvents, setImportantEvents] = useState<ImportantEvent[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_important_events');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [teachingJournals, setTeachingJournals] = useState<TeachingJournal[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_teaching_journals');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [bimbinganJournals, setBimbinganJournals] = useState<BimbinganJournal[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_bimbingan_journals');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [bimbinganSchedules, setBimbinganSchedules] = useState<BimbinganSchedule[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_bimbingan_schedules');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  const [studentAchievements, setStudentAchievements] = useState<StudentAchievement[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_student_achievements');
      return saved ? JSON.parse(saved) : INITIAL_STUDENT_ACHIEVEMENTS;
    } catch { return INITIAL_STUDENT_ACHIEVEMENTS; }
  });
  const [studentSubmissions, setStudentSubmissions] = useState<StudentExamSubmission[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_student_submissions');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  // E-Learning States
  const [elearningMaterials, setElearningMaterials] = useState<ELearningMaterial[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_elearning_materials');
      return saved ? JSON.parse(saved) : INITIAL_ELEARNING_MATERIALS;
    } catch { return INITIAL_ELEARNING_MATERIALS; }
  });

  const [elearningProgress, setElearningProgress] = useState<StudentLearningProgress[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_elearning_progress');
      return saved ? JSON.parse(saved) : INITIAL_ELEARNING_PROGRESS;
    } catch { return INITIAL_ELEARNING_PROGRESS; }
  });

  const handleAddELearningMaterial = async (matData: Omit<ELearningMaterial, 'id'>) => {
    const id = `mat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newMaterial: ELearningMaterial = { ...matData, id };

    setElearningMaterials((prev) => {
      const updated = [newMaterial, ...prev];
      safeLocalStorageSet('siakad_elearning_materials', JSON.stringify(updated));
      return updated;
    });

    try {
      await saveDocument('elearning_materials', id, newMaterial);
    } catch (err) {
      console.error('Error saving elearning material:', err);
    }
  };

  const handleDeleteELearningMaterial = async (id: string) => {
    setElearningMaterials((prev) => {
      const updated = prev.filter((m) => m.id !== id);
      safeLocalStorageSet('siakad_elearning_materials', JSON.stringify(updated));
      return updated;
    });

    try {
      await deleteDocument('elearning_materials', id);
    } catch (err) {
      console.error('Error deleting elearning material:', err);
    }
  };

  const handleUpdateELearningProgress = async (progData: StudentLearningProgress) => {
    setElearningProgress((prev) => {
      const existingIdx = prev.findIndex((p) => p.id === progData.id);
      let updated: StudentLearningProgress[];
      if (existingIdx >= 0) {
        updated = [...prev];
        updated[existingIdx] = progData;
      } else {
        updated = [progData, ...prev];
      }
      safeLocalStorageSet('siakad_elearning_progress', JSON.stringify(updated));
      return updated;
    });

    try {
      await saveDocument('elearning_progress', progData.id, progData);
    } catch (err) {
      console.error('Error saving elearning progress:', err);
    }
  };
  const [webHomeContent, setWebHomeContent] = useState<any>(() => {
    const defaultHome = INITIAL_WEB_CONTENT.find((doc) => doc.id === 'home') || null;
    try {
      const saved = localStorage.getItem('siakad_web_home_content');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (!parsed.headerMotto) {
          parsed.headerMotto = 'Berpacu dalam Prestasi';
        }
        return parsed;
      }
      return defaultHome;
    } catch { return defaultHome; }
  });
  const [headmasterName, setHeadmasterName] = useState<string>(() => {
    const saved = localStorage.getItem('siakad_headmaster_name');
    return saved || 'Dra. Hj. Endah Purwani, M.M.';
  });
  const [headmasterLogoRight, setHeadmasterLogoRight] = useState<string>(() => {
    return localStorage.getItem('siakad_logo_right') || '';
  });

  // Tendik States
  const [pemberkasanSchedules, setPemberkasanSchedules] = useState<PemberkasanSchedule[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_pemberkasan_schedules');
      return saved ? JSON.parse(saved) : INITIAL_PEMBERKASAN_SCHEDULES;
    } catch { return INITIAL_PEMBERKASAN_SCHEDULES; }
  });
  const [nomorSuratList, setNomorSuratList] = useState<NomorSurat[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_nomor_surat');
      return saved ? JSON.parse(saved) : INITIAL_NOMOR_SURAT;
    } catch { return INITIAL_NOMOR_SURAT; }
  });
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_inventory_items');
      return saved ? JSON.parse(saved) : INITIAL_INVENTORY_ITEMS;
    } catch { return INITIAL_INVENTORY_ITEMS; }
  });
  const [inventoryLoans, setInventoryLoans] = useState<InventoryLoan[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_inventory_loans');
      return saved ? JSON.parse(saved) : INITIAL_INVENTORY_LOANS;
    } catch { return INITIAL_INVENTORY_LOANS; }
  });
  const [bosBopReports, setBosBopReports] = useState<BosBopReport[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_bos_bop_reports');
      return saved ? JSON.parse(saved) : INITIAL_BOS_BOP_REPORTS;
    } catch { return INITIAL_BOS_BOP_REPORTS; }
  });
  const [digitalBooks, setDigitalBooks] = useState<DigitalBook[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_library_books');
      const parsed = saved ? JSON.parse(saved) : INITIAL_DIGITAL_BOOKS;
      return Array.isArray(parsed) ? parsed : INITIAL_DIGITAL_BOOKS;
    } catch { return INITIAL_DIGITAL_BOOKS; }
  });
  const [libraryBookLoans, setLibraryBookLoans] = useState<LibraryBookLoan[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_library_book_loans');
      const parsed = saved ? JSON.parse(saved) : INITIAL_LIBRARY_BOOK_LOANS;
      return Array.isArray(parsed) ? parsed : INITIAL_LIBRARY_BOOK_LOANS;
    } catch { return INITIAL_LIBRARY_BOOK_LOANS; }
  });

  // School Time & Late Penalty Config State
  const [schoolTimeConfig, setSchoolTimeConfig] = useState<SchoolTimeConfig>(() => {
    try {
      const saved = localStorage.getItem('siakad_school_time_config');
      return saved ? JSON.parse(saved) : INITIAL_SCHOOL_TIME_CONFIG;
    } catch { return INITIAL_SCHOOL_TIME_CONFIG; }
  });

  const handleUpdateSchoolTimeConfig = (config: SchoolTimeConfig) => {
    setSchoolTimeConfig(config);
    safeLocalStorageSet('siakad_school_time_config', JSON.stringify(config));
    saveDocument('settings', 'school_time_config', config)
      .catch((err) => console.error("Error saving school time config:", err));
  };

  // ECo-Tiket (Bank Sampah & Duta Kebersihan) States
  const [ecoCategories, setEcoCategories] = useState<EcoWasteCategory[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_eco_categories');
      return saved ? JSON.parse(saved) : INITIAL_ECO_CATEGORIES;
    } catch { return INITIAL_ECO_CATEGORIES; }
  });

  const [ecoRewards, setEcoRewards] = useState<EcoReward[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_eco_rewards');
      return saved ? JSON.parse(saved) : INITIAL_ECO_REWARDS;
    } catch { return INITIAL_ECO_REWARDS; }
  });

  const [ecoDeposits, setEcoDeposits] = useState<EcoWasteDeposit[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_eco_deposits');
      return saved ? JSON.parse(saved) : INITIAL_ECO_DEPOSITS;
    } catch { return INITIAL_ECO_DEPOSITS; }
  });

  const [ecoRedemptions, setEcoRedemptions] = useState<EcoRedemption[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_eco_redemptions');
      return saved ? JSON.parse(saved) : INITIAL_ECO_REDEMPTIONS;
    } catch { return INITIAL_ECO_REDEMPTIONS; }
  });

  const [ecoConfig, setEcoConfig] = useState<EcoConfig>(() => {
    try {
      const saved = localStorage.getItem('siakad_eco_config');
      return saved ? JSON.parse(saved) : INITIAL_ECO_CONFIG;
    } catch { return INITIAL_ECO_CONFIG; }
  });

  // Student Permits State (Toilet, Keluar Kelas, Pulang Cepat, Investigasi Insiden)
  const [studentPermits, setStudentPermits] = useState<StudentPermitLog[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_student_permits');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  // Active Session State
  const [activeRole, setActiveRole] = useState<UserRole | null>(() => {
    const validRoles: UserRole[] = ['admin', 'guru', 'wali_kelas', 'bk', 'piket', 'guru_wali', 'pelatih', 'tendik', 'pengawas', 'siswa', 'orang_tua'];
    try {
      const savedRole = localStorage.getItem('siakad_active_role');
      if (savedRole && validRoles.includes(savedRole as UserRole)) {
        return savedRole as UserRole;
      }
    } catch { /* ignore */ }
    return null;
  });

  useEffect(() => {
    setSupabaseClientRole(activeRole);
    if (!activeRole) {
      setSupabaseActiveStudentKeys([]);
      clearDownloadActions();
    }
  }, [activeRole, clearDownloadActions]);
  const [activeUser, setActiveUser] = useState<any>(() => {
    try {
      const savedUser = localStorage.getItem('siakad_active_user');
      if (!savedUser) return null;
      const parsed = JSON.parse(savedUser);
      if (parsed && typeof parsed === 'object' && (parsed.id || parsed.nip || parsed.nisn)) {
        return parsed;
      }
    } catch {
      try {
        localStorage.removeItem('siakad_active_user');
        localStorage.removeItem('siakad_active_role');
      } catch { /* ignore */ }
    }
    return null;
  });

  useEffect(() => {
    if (!activeUser) {
      setSupabaseActiveStudentKeys([]);
      return;
    }
    const keys = [activeUser.id, activeUser.nisn]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    setSupabaseActiveStudentKeys(keys);
  }, [activeUser?.id, activeUser?.nisn]);

  // Page mode: 'landing' (index.html) or 'portal' (login.html)
  const [pageMode, setPageMode] = useState<'landing' | 'portal'>(() => {
    if (initialMode === 'portal') return 'portal';
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (
        pathname.includes('login') ||
        pathname.endsWith('login.html') ||
        search.includes('login') ||
        hash.includes('login')
      ) {
        return 'portal';
      }
      const savedPageMode = localStorage.getItem('siakad_page_mode');
      const savedUser = localStorage.getItem('siakad_active_user');
      const savedRole = localStorage.getItem('siakad_active_role');
      if (savedUser && savedRole && savedPageMode === 'portal') {
        return 'portal';
      }
    }
    return initialMode || 'landing';
  });

  useEffect(() => {
    safeLocalStorageSet('siakad_page_mode', pageMode);
  }, [pageMode]);

  // Sync pageMode when URL changes
  useEffect(() => {
    const handleLocationChange = () => {
      if (typeof window === 'undefined') return;
      const pathname = window.location.pathname.toLowerCase();
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (
        pathname.includes('login') ||
        pathname.endsWith('login.html') ||
        search.includes('login') ||
        hash.includes('login')
      ) {
        setPageMode('portal');
      } else {
        // If user is currently logged in to SIAS dashboard, do not kick them to landing page!
        const savedRole = localStorage.getItem('siakad_active_role');
        const savedUser = localStorage.getItem('siakad_active_user');
        if (!savedRole && !savedUser && !activeRole && !activeUser) {
          setPageMode('landing');
        }
      }
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, [activeRole, activeUser]);

  const navigateToLoginPortal = (e?: React.MouseEvent) => {
    if (e) {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
    }
    if (typeof window !== 'undefined') {
      if (!window.location.pathname.includes('login')) {
        try {
          window.location.href = '/login.html';
          return;
        } catch {
          // fallback
        }
      }
    }
    setPageMode('portal');
    setPublicTab('portal');
  };

  const navigateToLandingPage = (e?: React.MouseEvent, tab: 'beranda' | 'akademik' | 'kesiswaan' | 'sarpras' | 'berita' = 'beranda') => {
    if (e) {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
    }
    if (typeof window !== 'undefined') {
      if (window.location.pathname.includes('login')) {
        try {
          window.location.href = '/index.html';
          return;
        } catch {
          // fallback
        }
      }
    }
    setPageMode('landing');
    setPublicTab(tab);
  };

  // Public website tab state
  const [publicTab, setPublicTab] = useState<'beranda' | 'akademik' | 'kesiswaan' | 'sarpras' | 'berita' | 'portal'>('beranda');
  const [publicSchoolStats, setPublicSchoolStats] = useState<PublicSchoolStats | null>(() => {
    try {
      const saved = localStorage.getItem('siakad_public_school_stats');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.totalStudents === 'number' && parsed.byGrade && parsed.bosBop) {
          return parsed as PublicSchoolStats;
        }
      }
    } catch {
      /* ignore invalid cached stats */
    }
    return null;
  });
  const [isStudentsRosterSynced, setIsStudentsRosterSynced] = useState(false);
  const lastPublicStatsFetchAtRef = useRef<number>(0);

  const [adminTabOverride, setAdminTabOverride] = useState<'ringkasan' | 'siswa' | 'guru' | 'database-settings' | 'setting-cbt' | 'validasi-akun' | 'kelola-web' | 'prestasi' | 'setting-sertifikat' | 'setting-kartu-pelajar' | 'eco-tiket' | 'izin-siswa' | 'pelatih' | 'orang-tua' | 'kelola-pkks' | 'alumni' | null>(null);

  const [siswaTab, setSiswaTab] = useState<'profil' | 'absensi' | 'cbt-ujian' | 'pelanggaran' | 'catatan' | 'elearning' | 'perpus-digital' | 'eco-tiket'>('profil');
  const [orangTuaTab, setOrangTuaTab] = useState<'profil' | 'absensi' | 'pelanggaran' | 'catatan' | 'komunikasi'>('profil');
  const [guruTab, setGuruTab] = useState<'presensi' | 'pelanggaran' | 'riwayat' | 'verifikasi-mandiri' | 'jurnal-harian' | 'jadwal-ujian' | 'guru-wali-view' | 'bank-soal' | 'elearning' | 'izin-siswa' | 'eco-tiket'>('presensi');
  const [waliKelasTab, setWaliKelasTab] = useState<'beranda' | 'catatan' | 'ekskul' | 'prestasi' | 'pesan'>('beranda');
  const [bkTab, setBkTab] = useState<'beranda' | 'bimbingan' | 'jurnal' | 'jadwal' | 'pesan' | 'prestasi'>('beranda');
  const [guruWaliTab, setGuruWaliTab] = useState<'beranda' | 'bimbingan' | 'bimbingan-bk' | 'bakat-minat' | 'pesan'>('beranda');
  const [piketTab, setPiketTab] = useState<'pintu-depan' | 'absensi-piket' | 'guru-absen' | 'kejadian-piket' | 'verifikasi-mandiri' | 'izin-siswa' | 'eco-tiket'>('pintu-depan');
  const [tendikTab, setTendikTab] = useState<'ringkasan' | 'pemberkasan' | 'kjp' | 'nomor-surat' | 'inventaris' | 'peminjaman-barang' | 'bos-bop' | 'perpus-digital'>('ringkasan');
  const [pengawasTab, setPengawasTab] = useState<'penilaian' | 'grafik' | 'umpan-balik'>('penilaian');
  const [pkksIndicators, setPkksIndicators] = useState<PkksIndicator[]>(INITIAL_PKKS_INDICATORS);
  const [pkksEvidences, setPkksEvidences] = useState<PkksEvidenceItem[]>([]);
  const [pkksAssessments, setPkksAssessments] = useState<PkksAssessment[]>([]);
  const [alumni, setAlumni] = useState<AlumniRecord[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_alumni');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [pendingRegistrations, setPendingRegistrations] = useState<PendingRegistration[]>(() => {
    try {
      const saved = localStorage.getItem('siakad_pending_registrations');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed)
        ? parsed.filter((p: any) => p && p.id && p.id !== 'test-diagnostics' && !p.test && p.name && p.name.trim())
        : [];
    } catch {
      return [];
    }
  });

  // State & Handlers for CBT bypass PIN and Website Social Media configurations
  const [cbtBypassPin, setCbtBypassPin] = useState(() => {
    return localStorage.getItem('siakad_cbt_bypass_pin') || '9999';
  });

  const handleUpdateCbtBypassPin = async (pin: string) => {
    try {
      setCbtBypassPin(pin);
      safeLocalStorageSet('siakad_cbt_bypass_pin', pin);
      await saveCbtBypassPin(pin);
    } catch (err) {
      console.error("Gagal memperbarui PIN CBT:", err);
    }
  };

  const handleUpdateSocialLinks = async (instagram: string, whatsapp: string, email: string) => {
    try {
      setWebHomeContent(prev => ({ ...prev, instagram, whatsapp, email }));
      await saveDocument('web_content', 'home', { id: 'home', instagram, whatsapp, email });
    } catch (err) {
      console.error("Gagal menyimpan media sosial:", err);
    }
  };

  // Keep session synced to localStorage
  useEffect(() => {
    if (activeRole) {
      safeLocalStorageSet('siakad_active_role', activeRole);
    } else {
      localStorage.removeItem('siakad_active_role');
    }
  }, [activeRole]);

  useEffect(() => {
    if (activeUser) {
      safeLocalStorageSet('siakad_active_user', JSON.stringify(activeUser));
    } else {
      localStorage.removeItem('siakad_active_user');
    }
  }, [activeUser]);

  // Sync activeUser automatically when teachers or students list changes & reject tampered sessions
  useEffect(() => {
    if (!activeUser || !activeRole) return;

    const ADMIN_EMAIL_ALLOWLIST = ['sobari.661@guru.smp.belajar.id', 'sobari@sekolah.sch.id', 'admin50@smpn50jakarta.sch.id'];
    const GENERIC_PLACEHOLDER_EMAILS = new Set([
      'guru@sekolah.sch.id',
      'admin@sekolah.sch.id',
      'tendik@sekolah.sch.id',
      'pelatih@sekolah.sch.id',
      'bk@sekolah.sch.id',
      'piket@sekolah.sch.id',
    ]);

    if (activeRole !== 'siswa' && activeRole !== 'orang_tua') {
      if (teachers.length === 0) {
        // Bootstrap fallback only permitted before teachers collection is populated
        if (
          activeRole === 'admin' &&
          (activeUser.id === 't-sobari' ||
            activeUser.id === DEFAULT_ADMIN_ACCOUNT.id ||
            activeUser.nip === DEFAULT_ADMIN_ACCOUNT.nip)
        ) return;
      }

      const activeId = String(activeUser.id || '').trim();
      const activeNip = String(activeUser.nip || '').trim();
      const activeEmail = String(activeUser.email || '').toLowerCase().trim();

      // Tiered strict matching: 1) Exact ID, 2) Exact NIP, 3) Unique non-placeholder Email
      let freshTeacher = activeId ? teachers.find((t) => t.id === activeId) : undefined;
      if (!freshTeacher && activeNip) {
        freshTeacher = teachers.find((t) => String(t.nip || '').trim() === activeNip);
      }
      if (!freshTeacher && activeEmail && !GENERIC_PLACEHOLDER_EMAILS.has(activeEmail)) {
        const emailMatches = teachers.filter(
          (t) => String(t.email || '').toLowerCase().trim() === activeEmail
        );
        if (emailMatches.length === 1) {
          freshTeacher = emailMatches[0];
        }
      }

      if (freshTeacher) {
        const currentRoles = freshTeacher.roles && freshTeacher.roles.length > 0 ? freshTeacher.roles : [freshTeacher.role];
        const isRoleAuthorized =
          currentRoles.includes(activeRole as any) ||
          (activeRole === 'admin' && ADMIN_EMAIL_ALLOWLIST.includes((freshTeacher.email || '').toLowerCase().trim()));

        if (!isRoleAuthorized) {
          const fallbackRole = (currentRoles[0] || 'guru') as UserRole;
          setActiveRole(fallbackRole);
          safeLocalStorageSet('siakad_active_role', fallbackRole);
        }

        const mergedTeacher = {
          ...freshTeacher,
          avatarUrl: activeUser.avatarUrl || freshTeacher.avatarUrl
        };
        if (JSON.stringify(mergedTeacher) !== JSON.stringify(activeUser)) {
          setActiveUser(mergedTeacher);
          safeLocalStorageSet('siakad_active_user', JSON.stringify(mergedTeacher));
        }
      } else if (teachers.length > 0) {
        const isBootstrapAdmin =
          activeRole === 'admin' &&
          (activeUser.id === DEFAULT_ADMIN_ACCOUNT.id || activeUser.nip === DEFAULT_ADMIN_ACCOUNT.nip);
        if (!isBootstrapAdmin && !(activeRole === 'admin' && ADMIN_EMAIL_ALLOWLIST.includes(activeEmail))) {
          setActiveUser(null);
          setActiveRole(null);
          localStorage.removeItem('siakad_active_user');
          localStorage.removeItem('siakad_active_role');
        }
      }
    } else if (activeRole === 'siswa' || activeRole === 'orang_tua') {
      const STAFF_ROLES_CHECK = new Set(['admin', 'guru', 'wali_kelas', 'bk', 'guru_wali', 'piket', 'pelatih', 'tendik', 'pengawas']);
      if (!STAFF_ROLES_CHECK.has(activeRole) && students.length > 0) {
        const activeId = String(activeUser.id || '').trim();
        const activeNisn = String(activeUser.nisn || '').trim();
        let freshStudent = activeId ? students.find((s) => s.id === activeId) : undefined;
        if (!freshStudent && activeNisn) {
          freshStudent = students.find((s) => String(s.nisn || '').trim() === activeNisn);
        }
        if (freshStudent) {
          const mergedStudent = {
            ...freshStudent,
            avatarUrl: activeUser.avatarUrl || freshStudent.avatarUrl
          };
          if (JSON.stringify(mergedStudent) !== JSON.stringify(activeUser)) {
            setActiveUser(mergedStudent);
            safeLocalStorageSet('siakad_active_user', JSON.stringify(mergedStudent));
          }
        }
      }
    }
  }, [teachers, students, activeRole, activeUser?.id]);

  // Single-row refresh for active student/parent session (avoids downloading 1,500 student rows)
  useEffect(() => {
    if ((activeRole !== 'siswa' && activeRole !== 'orang_tua') || !activeUser?.id) return;
    let cancelled = false;
    getDocumentById<Student>('students', String(activeUser.id))
      .then((freshStudent) => {
        if (cancelled || !freshStudent) return;
        const mergedStudent = {
          ...freshStudent,
          avatarUrl: activeUser.avatarUrl || freshStudent.avatarUrl
        };
        if (JSON.stringify(mergedStudent) !== JSON.stringify(activeUser)) {
          setActiveUser(mergedStudent);
          safeLocalStorageSet('siakad_active_user', JSON.stringify(mergedStudent));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeRole, activeUser?.id]);

  // Form Login States
  const [loginRole, setLoginRole] = useState<UserRole>('siswa');
  const [selectedCardTitle, setSelectedCardTitle] = useState('Siswa');
  const [loginCode, setLoginCode] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);

  // Loading indicator - Never block the initial landing page or when local cache is present
  const [isLoading, setIsLoading] = useState(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      if (!pathname.includes('login')) {
        return false;
      }
    }
    return false;
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isReturnToWebModalOpen, setIsReturnToWebModalOpen] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);

  // Lockout countdown timer
  useEffect(() => {
    if (lockoutSeconds > 0) {
      const timer = setInterval(() => {
        setLockoutSeconds((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setLoginError('');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [lockoutSeconds]);

  // Check rate limit on opening login modal
  useEffect(() => {
    if (isLoginModalOpen) {
      const status = checkLoginRateLimit();
      if (status.isLocked) {
        setLockoutSeconds(status.remainingSeconds);
        setLoginError(`Sistem Terkunci Demi Keamanan: Terdeteksi aktivitas login berulang. Coba lagi dalam ${status.remainingSeconds} detik.`);
      }
    }
  }, [isLoginModalOpen]);

  const handleGoogleSignIn = async () => {
    setIsGoogleSigningIn(true);
    setLoginError('');
    try {
      const res = await signInWithGoogle();
      setIsGoogleSigningIn(false);
      if (!res.success || !res.user) {
        setLoginError(res.error || 'Gagal masuk dengan Google.');
        return;
      }
      if (res.user.emailVerified === false) {
        await signOutUser().catch(() => {});
        setLoginError('Email Google Anda belum terverifikasi. Silakan verifikasi email terlebih dahulu.');
        return;
      }
      const googleEmail = (res.user.email || '').toLowerCase().trim();
      if (!googleEmail) {
        setLoginError('Akun Google tidak memiliki alamat email yang valid.');
        return;
      }

      const ADMIN_EMAIL_ALLOWLIST = [
        'sobari.661@guru.smp.belajar.id',
        'sobari@sekolah.sch.id'
      ];

      // 1. Match with exact verified Super Admin allowlist (strict email/NIP/Sobari identity, never steal another user's profile)
      if (ADMIN_EMAIL_ALLOWLIST.includes(googleEmail)) {
        resetLoginRateLimit();
        const existingAdmin =
          teachers.find((t) => (t.email || '').toLowerCase().trim() === googleEmail) ||
          teachers.find(
            (t) =>
              t.id === 't-sobari' ||
              t.nip === '199504242023211018' ||
              t.id === DEFAULT_ADMIN_ACCOUNT.id ||
              t.nip === DEFAULT_ADMIN_ACCOUNT.nip
          );
        const adminUser: Teacher = {
          ...(existingAdmin || {}),
          id: existingAdmin?.id || res.user.uid,
          name: existingAdmin?.name || res.user.displayName || 'Administrator SMPN 50',
          nip: existingAdmin?.nip || '199504242023211018',
          email: googleEmail,
          role: 'admin',
          roles: Array.from(new Set([...(existingAdmin?.roles || []), 'admin'])) as any,
          avatarUrl: res.user.photoURL || existingAdmin?.avatarUrl || ''
        };

        setTeachers(prev => {
          const exists = prev.some(t => t.id === adminUser.id || (adminUser.nip && t.nip === adminUser.nip));
          const next = exists
            ? prev.map(t => (t.id === adminUser.id || (adminUser.nip && t.nip === adminUser.nip)) ? adminUser : t)
            : [...prev, adminUser];
          safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
          return next;
        });

        setAdminTabOverride(null);
        setActiveRole('admin');
        setActiveUser(adminUser);
        setPageMode('portal');
        safeLocalStorageSet('siakad_active_role', 'admin');
        safeLocalStorageSet('siakad_active_user', JSON.stringify(adminUser));
        safeLocalStorageSet('siakad_page_mode', 'portal');
        setIsLoginModalOpen(false);
        return;
      }
      
      // 2. Match strictly by exact unique registered email in Teachers / Staff (exclude shared placeholder emails)
      const PLACEHOLDER_TEACHER_EMAILS = new Set(['guru@sekolah.sch.id', 'admin@sekolah.sch.id', 'tendik@sekolah.sch.id', 'pelatih@sekolah.sch.id']);
      const emailTeacherMatches = PLACEHOLDER_TEACHER_EMAILS.has(googleEmail)
        ? []
        : teachers.filter(t => (t.email || '').toLowerCase().trim() === googleEmail);
      const matchTeacher = emailTeacherMatches.length === 1 ? emailTeacherMatches[0] : undefined;
      if (matchTeacher) {
        resetLoginRateLimit();
        const userRoles = matchTeacher.roles || [matchTeacher.role];
        const targetRole = matchTeacher.role || userRoles[0] || 'guru';
        setAdminTabOverride(null);
        setActiveRole(targetRole);
        setActiveUser(matchTeacher);
        setPageMode('portal');
        safeLocalStorageSet('siakad_active_role', targetRole);
        safeLocalStorageSet('siakad_active_user', JSON.stringify(matchTeacher));
        safeLocalStorageSet('siakad_page_mode', 'portal');
        setIsLoginModalOpen(false);
        return;
      }

      // 3. Match strictly by exact parentEmail in Students / Parents (uses indexed lookup if full roster isn't loaded)
      let matchStudent = students.find(s =>
        Boolean(s.parentEmail) && (s.parentEmail || '').toLowerCase().trim() === googleEmail
      );
      if (!matchStudent) {
        const parentMatches = await queryDocumentsByField<Student>('students', 'parentEmail', googleEmail).catch(() => []);
        matchStudent = parentMatches.find(s =>
          Boolean(s.parentEmail) && (s.parentEmail || '').toLowerCase().trim() === googleEmail
        );
      }
      if (matchStudent) {
        resetLoginRateLimit();
        setActiveRole('orang_tua');
        setActiveUser(matchStudent);
        setPageMode('portal');
        safeLocalStorageSet('siakad_active_role', 'orang_tua');
        safeLocalStorageSet('siakad_active_user', JSON.stringify(matchStudent));
        safeLocalStorageSet('siakad_page_mode', 'portal');
        setIsLoginModalOpen(false);
        return;
      }

      setLoginError(`Akun Google (${googleEmail}) terverifikasi, namun belum ditautkan ke data Guru/Staf/Orang Tua SMPN 50. Silakan hubungi Administrator untuk menautkan email resmi Anda.`);
    } catch (e: any) {
      setIsGoogleSigningIn(false);
      setLoginError(e.message || 'Terjadi kesalahan autentikasi Google.');
    }
  };

  // Sort core lists alphabetically by name (A-Z)
  const sortedStudents = useMemo(() => {
    return [...students].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [students]);

  const sortedTeachers = useMemo(() => {
    return [...teachers].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [teachers]);

  const sortedClasses = useMemo(() => {
    return [...classes].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [classes]);

  const sortedViolationTypes = useMemo(() => {
    return [...violationTypes].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [violationTypes]);

  // 1. Core Public & Auth Listeners (Lightweight: 5 collections only, prevents quota exhaustion from public traffic)
  useEffect(() => {
    // One-time cleanup of legacy stale localStorage caches when running on Supabase PostgreSQL
    if (getActiveDbBackend() === 'supabase' && typeof window !== 'undefined') {
      try {
        if (!localStorage.getItem('siakad_supabase_cache_clean_v4')) {
          const keysToPurge: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k) continue;
            if (
              k.startsWith('siakad_deleted_') ||
              k.startsWith('siakad_col_initialized_') ||
              k === 'siakad_students' ||
              k === 'siakad_teachers' ||
              k === 'siakad_pending_registrations' ||
              k === 'siakad_classes'
            ) {
              keysToPurge.push(k);
            }
          }
          keysToPurge.forEach((k) => localStorage.removeItem(k));
          safeLocalStorageSet('siakad_supabase_cache_clean_v4', 'true');
        }
      } catch { /* ignore storage cleanup failure */ }
    }

    const unsubHeadmaster = syncHeadmaster((settings) => {
      setHeadmasterName(settings.name);
      safeLocalStorageSet('siakad_headmaster_name', settings.name);
      if (settings.nip) safeLocalStorageSet('siakad_headmaster_nip', settings.nip);
      if (settings.govTitle) safeLocalStorageSet('siakad_kop_gov_title', settings.govTitle);
      if (settings.deptTitle) safeLocalStorageSet('siakad_kop_dept_title', settings.deptTitle);
      if (settings.sudinTitle) safeLocalStorageSet('siakad_kop_sudin_title', settings.sudinTitle);
      if (settings.schoolTitle) safeLocalStorageSet('siakad_kop_school_title', settings.schoolTitle);
      if (settings.addressText) safeLocalStorageSet('siakad_kop_address_text', settings.addressText);
      if (settings.contactText) safeLocalStorageSet('siakad_kop_contact_text', settings.contactText);
      if (settings.docNumber !== undefined) safeLocalStorageSet('siakad_kop_doc_number', settings.docNumber);

      if (settings.logoLeft) {
        safeLocalStorageSet('siakad_logo_left', settings.logoLeft);
        if (localStorage.getItem('siakad_cert_logo_autosync') !== 'false') {
          safeLocalStorageSet('siakad_cert_logo_left', settings.logoLeft);
        }
      } else {
        localStorage.removeItem('siakad_logo_left');
      }
      if (settings.logoRight) {
        safeLocalStorageSet('siakad_logo_right', settings.logoRight);
        setHeadmasterLogoRight(settings.logoRight);
        if (localStorage.getItem('siakad_cert_logo_autosync') !== 'false') {
          safeLocalStorageSet('siakad_cert_logo_right', settings.logoRight);
        }
        window.dispatchEvent(new CustomEvent('siakad_logo_updated', { detail: { logo: settings.logoRight } }));
      } else {
        localStorage.removeItem('siakad_logo_right');
        setHeadmasterLogoRight('');
      }

      if (settings.photo || settings.headImage) {
        const photoToSave = settings.photo || settings.headImage || '';
        safeLocalStorageSet('siakad_headmaster_photo', photoToSave);
        setWebHomeContent(prev => ({
          ...(prev || {}),
          headImage: photoToSave,
          headName: settings.name
        }));
        window.dispatchEvent(new CustomEvent('siakad_headmaster_updated', {
          detail: {
            headImage: photoToSave,
            headName: settings.name
          }
        }));
      }
    }, 'Dra. Hj. Endah Purwani, M.M.');

    const unsubTeachers = syncCollection<Teacher>('teachers', (data) => {
      const hasRequestedAdmin = data.some(
        (t) => t.nip === DEFAULT_ADMIN_ACCOUNT.nip || t.id === DEFAULT_ADMIN_ACCOUNT.id
      );
      const hasAnyAdmin = data.some(
        (t) => t.role === 'admin' || t.roles?.includes('admin')
      );
      let resolvedTeachers = data;
      if (!hasRequestedAdmin && (data.length === 0 || !hasAnyAdmin)) {
        resolvedTeachers = [...data, DEFAULT_ADMIN_ACCOUNT];
        saveDocument('teachers', DEFAULT_ADMIN_ACCOUNT.id, DEFAULT_ADMIN_ACCOUNT).catch(() => {});
      }
      setTeachers(resolvedTeachers);
      safeLocalStorageSet('siakad_teachers', JSON.stringify(resolvedTeachers));
    }, [DEFAULT_ADMIN_ACCOUNT]);

    // Active session headmaster migration
    try {
      const savedUser = localStorage.getItem('siakad_active_user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        if (parsed && parsed.name === 'Dra. Hj. Endah Purwani, M.M.' && (parsed.nip === '196805151992032005' || parsed.nip === '197508122001121002')) {
          parsed.nip = '196711261991032004';
          localStorage.setItem('siakad_active_user', JSON.stringify(parsed));
          setActiveUser(parsed);
        }
      }
    } catch (e) {
      console.error(e);
    }

    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1000);

    return () => {
      unsubHeadmaster();
      unsubTeachers();
      clearTimeout(timer);
    };
  }, []);

  // 1a. Web Content Sync (Full sync ONLY on public landing page or admin CMS; single home-doc fallback if uncached on /login portal)
  useEffect(() => {
    const applyHomeDoc = (homeDoc: any) => {
      if (!homeDoc) return;
      const clonedHome = { ...homeDoc };
      if (Array.isArray(clonedHome.slides)) {
        clonedHome.slides = clonedHome.slides.map((s: any) => s ? {
          ...s,
          title: (s.title || '').replace(/<[^>]*>/g, '').trim(),
          desc: (s.desc || '').replace(/<[^>]*>/g, '').trim()
        } : s);
      }
      if (!clonedHome.headerMotto) {
        clonedHome.headerMotto = 'Berpacu dalam Prestasi';
      }
      if (clonedHome.headImage) {
        safeLocalStorageSet('siakad_headmaster_photo', clonedHome.headImage);
      }
      if (clonedHome.headName) {
        safeLocalStorageSet('siakad_headmaster_name', clonedHome.headName);
        setHeadmasterName(clonedHome.headName);
      }
      setWebHomeContent(clonedHome);
      safeLocalStorageSet('siakad_web_home_content', JSON.stringify(clonedHome));
    };

    const needsFullWebContent = pageMode === 'landing' || activeRole === 'admin';
    if (needsFullWebContent) {
      const unsubWebContent = syncCollection<any>('web_content', (data) => {
        const fallbackHome = INITIAL_WEB_CONTENT.find(doc => doc.id === 'home');
        const homeDoc = data.find(doc => doc.id === 'home') || fallbackHome;
        applyHomeDoc(homeDoc);
      }, INITIAL_WEB_CONTENT);
      return () => {
        unsubWebContent();
      };
    }

    // On /login or student/parent dashboards, skip downloading heavy website slides/news unless never cached yet
    if (!localStorage.getItem('siakad_web_home_content')) {
      let cancelled = false;
      getDocumentById<any>('web_content', 'home')
        .then((doc) => {
          if (!cancelled && doc) applyHomeDoc(doc);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [pageMode, activeRole]);

  const refreshPublicSchoolStats = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastPublicStatsFetchAtRef.current < 5000) return;
    lastPublicStatsFetchAtRef.current = now;
    try {
      const stats = await getPublicSchoolStats();
      setPublicSchoolStats(stats);
      safeLocalStorageSet('siakad_public_school_stats', JSON.stringify(stats));
    } catch {
      /* keep previous cached public stats on transient error */
    }
  }, []);

  // 1b. Students & Classes Sync (1,500-user scaling: full student roster loads ONLY for Staff or Register modal;
  //     Public landing, /login.html, and Student/Parent portals use pooled/non-PII stats + scoped queries)
  useEffect(() => {
    const STAFF_ROLES_SET = new Set([
      'admin', 'guru', 'wali_kelas', 'bk', 'guru_wali', 'piket', 'pelatih', 'tendik', 'pengawas'
    ]);
    const needsFullStudentRoster = isRegisterModalOpen || Boolean(activeRole && STAFF_ROLES_SET.has(activeRole));
    const needsClasses = needsFullStudentRoster || pageMode === 'portal' || isLoginModalOpen || Boolean(activeRole);
    const hasBosSync = activeRole === 'admin' || activeRole === 'tendik';
    const cleanups: Array<() => void> = [];

    if (!needsFullStudentRoster || !hasBosSync) {
      void refreshPublicSchoolStats(true);
    }

    let dirtyTimer: number | null = null;
    const handleDirtyStats = () => {
      if (dirtyTimer !== null) window.clearTimeout(dirtyTimer);
      dirtyTimer = window.setTimeout(() => {
        void refreshPublicSchoolStats(true);
      }, 250);
    };
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void refreshPublicSchoolStats(false);
    };
    window.addEventListener('siakad_public_stats_dirty', handleDirtyStats);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    cleanups.push(() => {
      if (dirtyTimer !== null) window.clearTimeout(dirtyTimer);
      window.removeEventListener('siakad_public_stats_dirty', handleDirtyStats);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    });

    if (needsFullStudentRoster) {
      cleanups.push(
        syncCollection<Student>('students', (data) => {
          const { uniqueStudents } = deduplicateStudents(data);
          setStudents(uniqueStudents);
          setIsStudentsRosterSynced(true);
          safeLocalStorageSet('siakad_students', JSON.stringify(uniqueStudents));
        }, INITIAL_STUDENTS)
      );
    } else {
      setIsStudentsRosterSynced(false);
    }

    if (needsClasses) {
      cleanups.push(
        syncCollection<SchoolClass>('classes', (data) => {
          setClasses(data);
          safeLocalStorageSet('siakad_classes', JSON.stringify(data));
        }, INITIAL_CLASSES)
      );
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [pageMode, publicTab, isLoginModalOpen, isRegisterModalOpen, activeRole, refreshPublicSchoolStats]);

  const effectiveSchoolStats = useMemo<PublicSchoolStats>(() => {
    const STAFF_ROLES_SET = new Set([
      'admin', 'guru', 'wali_kelas', 'bk', 'guru_wali', 'piket', 'pelatih', 'tendik', 'pengawas'
    ]);
    const hasStaffOrRegRoster = isRegisterModalOpen || Boolean(activeRole && STAFF_ROLES_SET.has(activeRole));
    const hasBosSync = activeRole === 'admin' || activeRole === 'tendik';
    const hasAlumniSync = activeRole === 'admin';

    if (hasStaffOrRegRoster && (isStudentsRosterSynced || students.length > 0)) {
      const liveStats = computePublicSchoolStats({
        rawStudents: students,
        classes,
        teachersCount: teachers.length,
        bosBopReports: hasBosSync ? bosBopReports : [],
        alumni: hasAlumniSync ? alumni : [],
      });
      return {
        ...liveStats,
        ...(!hasBosSync && publicSchoolStats?.bosBop ? { bosBop: publicSchoolStats.bosBop } : {}),
        ...(!hasAlumniSync && publicSchoolStats?.alumni ? { alumni: publicSchoolStats.alumni } : {}),
      };
    }

    if (publicSchoolStats) {
      return {
        ...publicSchoolStats,
        totalTeachers: teachers.length > 0 ? teachers.length : publicSchoolStats.totalTeachers,
        totalClasses: classes.length > 0 ? classes.length : publicSchoolStats.totalClasses,
      };
    }

    return computePublicSchoolStats({
      rawStudents: students,
      classes,
      teachersCount: teachers.length,
      bosBopReports: hasBosSync ? bosBopReports : [],
      alumni: hasAlumniSync ? alumni : [],
    });
  }, [isRegisterModalOpen, activeRole, isStudentsRosterSynced, students, classes, teachers.length, bosBopReports, alumni, publicSchoolStats]);

  useEffect(() => {
    const isAdminOrTendik = activeRole === 'admin' || activeRole === 'tendik';
    if (isAdminOrTendik && isStudentsRosterSynced) {
      safeLocalStorageSet('siakad_public_school_stats', JSON.stringify(effectiveSchoolStats));
    }
  }, [activeRole, isStudentsRosterSynced, effectiveSchoolStats]);

  // Keep browser tab favicon aligned with official school logo (and never mistakenly use headmaster portrait)
  useEffect(() => {
    const rawLogo = (webHomeContent?.schoolLogo || '').trim();
    const headImg = (webHomeContent?.headImage || '').trim();
    const isCustomLogo =
      rawLogo !== '' &&
      rawLogo !== '/logo.png' &&
      rawLogo !== '/logo-dki.png' &&
      rawLogo !== headImg &&
      !rawLogo.includes('1SoERM5qadbCj4AeCOUhZcJpDDi0fEVNj');

    const dynamicLinkId = 'dynamic-school-favicon';
    let dynamicLink = document.getElementById(dynamicLinkId) as HTMLLinkElement | null;

    if (isCustomLogo) {
      if (!dynamicLink) {
        dynamicLink = document.createElement('link');
        dynamicLink.id = dynamicLinkId;
        dynamicLink.rel = 'icon';
        document.head.appendChild(dynamicLink);
      }
      dynamicLink.href = rawLogo;
    } else if (dynamicLink) {
      dynamicLink.remove();
    }
  }, [webHomeContent?.schoolLogo, webHomeContent?.headImage]);

  // 2. Pending Registrations Listener (Only active on Register modal or Admin view, saves reads for 1000+ students)
  useEffect(() => {
    const shouldSyncRegistrations = isRegisterModalOpen || activeRole === 'admin';
    if (!shouldSyncRegistrations) return;

    clearDeletedIds('pending_registrations');

    const handleLocalRegCreated = (e: any) => {
      if (e?.detail) {
        setPendingRegistrations((prev) => {
          if (prev.some((p) => p.id === e.detail.id)) return prev;
          const next = [e.detail, ...prev];
          safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(next));
          return next;
        });
      }
    };
    window.addEventListener('siakad_registration_created', handleLocalRegCreated);

    const unsubRegistrations = syncCollection<PendingRegistration>('pending_registrations', (data) => {
      const validData = data.filter((item) => {
        if (!item || typeof item !== 'object') return false;
        if (!item.id || item.id === 'test-diagnostics' || (item as any).test === true) {
          return false;
        }
        return Boolean(item.role && (item.name || item.nipOrNisnOrNik || item.phone));
      });
      validData.sort((a, b) => (b.id || '').localeCompare(a.id || ''));
      setPendingRegistrations(validData);
      safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(validData));
    }, []);

    return () => {
      unsubRegistrations();
      window.removeEventListener('siakad_registration_created', handleLocalRegCreated);
    };
  }, [isRegisterModalOpen, activeRole]);

  // 3. Operational Dashboard Listeners (Attached ONLY after login & strictly scoped per role for 1000+ concurrent users)
  useEffect(() => {
    if (!activeRole) return;

    const cleanups: Array<() => void> = [];
    const registerCleanup = (fn: (() => void) | undefined | null) => {
      if (typeof fn === 'function') cleanups.push(fn);
    };

    const isAdmin = activeRole === 'admin';
    const isGuru = activeRole === 'guru';
    const isWaliKelas = activeRole === 'wali_kelas';
    const isBk = activeRole === 'bk';
    const isGuruWali = activeRole === 'guru_wali';
    const isPiket = activeRole === 'piket';
    const isTendik = activeRole === 'tendik';
    const isPengawas = activeRole === 'pengawas';
    const isPelatih = activeRole === 'pelatih';
    const isSiswa = activeRole === 'siswa';
    const isOrangTua = activeRole === 'orang_tua';

    if (isAdmin || isGuru || isSiswa) {
      registerCleanup(
        syncCbtConfig((pin) => {
          setCbtBypassPin(pin);
          safeLocalStorageSet('siakad_cbt_bypass_pin', pin);
        })
      );
    }

    if (isAdmin || isSiswa || isTendik) {
      registerCleanup(
        syncCardDesign((design) => {
          if (design.presetId) safeLocalStorageSet('siakad_card_preset', design.presetId);
          if (design.bgType) safeLocalStorageSet('siakad_card_bg_type', design.bgType);
          if (design.customBgImage !== undefined) safeLocalStorageSet('siakad_card_bg_image', design.customBgImage);
          if (design.showWatermark !== undefined) safeLocalStorageSet('siakad_card_show_watermark', design.showWatermark ? 'true' : 'false');
          if (design.watermarkOpacity !== undefined) safeLocalStorageSet('siakad_card_watermark_opacity', design.watermarkOpacity.toString());
          if (design.backTitle) safeLocalStorageSet('siakad_card_back_title', design.backTitle);
          if (design.rules) safeLocalStorageSet('siakad_card_rules', JSON.stringify(design.rules));
          if (design.footerNote) safeLocalStorageSet('siakad_card_footer_note', design.footerNote);
          if (design.cardLogo) saveSchoolCardLogo(design.cardLogo);
          if (design.schoolName) safeLocalStorageSet('siakad_kop_school_title', design.schoolName);
          if (design.headmasterName) {
            setHeadmasterName(design.headmasterName);
            safeLocalStorageSet('siakad_headmaster_name', design.headmasterName);
          }
          if (design.headmasterNip) safeLocalStorageSet('siakad_headmaster_nip', design.headmasterNip);
          if (design.cardTitle) safeLocalStorageSet('siakad_card_title', design.cardTitle);
          if (design.cardTagline) safeLocalStorageSet('siakad_card_tagline', design.cardTagline);
          if (design.cardSubtitle) safeLocalStorageSet('siakad_card_subtitle', design.cardSubtitle);
          if (design.cardValidity) safeLocalStorageSet('siakad_card_validity', design.cardValidity);
          if (design.issueDate) safeLocalStorageSet('siakad_card_issue_date', design.issueDate);

          window.dispatchEvent(new CustomEvent('siakad_card_design_updated'));
          window.dispatchEvent(new CustomEvent('siakad_logo_updated'));
        })
      );
    }

    const studentIdentityKeys = Array.from(
      new Set([activeUser?.id, activeUser?.nisn].map((v) => String(v || '').trim()).filter(Boolean))
    );
    const isScopedStudentView = (isSiswa || isOrangTua) && studentIdentityKeys.length > 0;
    const studentIdentitySet = new Set(studentIdentityKeys);
    const scopedRefreshers = new Map<string, () => void>();

    const loadStudentScopedCollection = <T extends { id: string; studentId?: string }>(
      colName: string,
      cacheKey: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      filterValues: string[]
    ) => {
      let cancelledQuery = false;
      const valueSet = new Set(filterValues);
      const cachedRaw = safeLocalStorageGet(cacheKey);
      if (cachedRaw) {
        try {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed)) {
            setter(parsed.filter((item: any) => item && (!item.studentId || valueSet.has(String(item.studentId)))));
          }
        } catch {
          /* ignore */
        }
      }
      const fetchScoped = () => {
        queryDocumentsByFieldValues<T>(colName, 'studentId', filterValues)
          .then((rows) => {
            if (cancelledQuery) return;
            setter(rows);
            safeLocalStorageSet(cacheKey, JSON.stringify(rows));
          })
          .catch((err) => {
            console.warn(`Could not load student-scoped ${colName}:`, err);
          });
      };
      fetchScoped();
      scopedRefreshers.set(colName, fetchScoped);
      return () => {
        cancelledQuery = true;
        scopedRefreshers.delete(colName);
      };
    };

    if (!isTendik && !isPengawas && !isPelatih) {
      registerCleanup(
        syncCollection<ViolationType>('violation_types', (data) => {
          setViolationTypes(data);
          safeLocalStorageSet('siakad_violation_types', JSON.stringify(data));
        }, INITIAL_VIOLATION_TYPES)
      );

      if (isScopedStudentView) {
        registerCleanup(
          loadStudentScopedCollection<StudentViolation>('violations', 'siakad_violations', setViolations, studentIdentityKeys)
        );
        registerCleanup(
          loadStudentScopedCollection<Attendance>('attendance', 'siakad_attendance', setAttendance, [String(activeUser.id)])
        );
      } else {
        registerCleanup(
          syncCollection<StudentViolation>('violations', (data) => {
            setViolations(data);
            safeLocalStorageSet('siakad_violations', JSON.stringify(data));
          }, INITIAL_VIOLATIONS)
        );

        registerCleanup(
          syncCollection<Attendance>('attendance', (data) => {
            setAttendance(data);
            safeLocalStorageSet('siakad_attendance', JSON.stringify(data));
          }, INITIAL_ATTENDANCE)
        );
      }
    }

    if (isAdmin || isBk || isGuruWali || isSiswa || isOrangTua) {
      if (isScopedStudentView) {
        registerCleanup(
          loadStudentScopedCollection<CounselorNote>('counselor_notes', 'siakad_counselor_notes', setCounselorNotes, studentIdentityKeys)
        );
      } else {
        registerCleanup(
          syncCollection<CounselorNote>('counselor_notes', (data) => {
            setCounselorNotes(data);
            safeLocalStorageSet('siakad_counselor_notes', JSON.stringify(data));
          }, INITIAL_COUNSELOR_NOTES)
        );
      }
    }

    if (isAdmin || isWaliKelas || isSiswa || isOrangTua) {
      if (isScopedStudentView) {
        registerCleanup(
          loadStudentScopedCollection<HomeroomNote>('homeroom_notes', 'siakad_homeroom_notes', setHomeroomNotes, studentIdentityKeys)
        );
      } else {
        registerCleanup(
          syncCollection<HomeroomNote>('homeroom_notes', (data) => {
            setHomeroomNotes(data);
            safeLocalStorageSet('siakad_homeroom_notes', JSON.stringify(data));
          }, INITIAL_HOMEROOM_NOTES)
        );
      }
    }

    if (isAdmin || isWaliKelas || isBk || isGuruWali || isOrangTua) {
      if (isScopedStudentView) {
        registerCleanup(
          loadStudentScopedCollection<ParentMessage>('parent_messages', 'siakad_parent_messages', setParentMessages, studentIdentityKeys)
        );
      } else {
        registerCleanup(
          syncCollection<ParentMessage>('parent_messages', (data) => {
            setParentMessages(data);
            safeLocalStorageSet('siakad_parent_messages', JSON.stringify(data));
          }, INITIAL_PARENT_MESSAGES)
        );
      }
    }

    if (isAdmin || isGuru || isSiswa) {
      registerCleanup(
        syncCollection<ExamSchedule>('exam_schedules', (data) => {
          setExamSchedules(data);
          safeLocalStorageSet('siakad_exam_schedules', JSON.stringify(data));
        }, INITIAL_EXAM_SCHEDULES)
      );

      if (isSiswa && activeUser?.id) {
        registerCleanup(
          loadStudentScopedCollection<ExamGrade>('exam_grades', 'siakad_exam_grades', setExamGrades, studentIdentityKeys)
        );

        const handleGradeSaved = (ev: any) => {
          const saved = ev?.detail as ExamGrade | undefined;
          if (!saved || !saved.id) return;
          setExamGrades((prev) => {
            const next = [saved, ...prev.filter((g) => g.id !== saved.id)];
            safeLocalStorageSet('siakad_exam_grades', JSON.stringify(next));
            return next;
          });
        };
        window.addEventListener('siakad_grade_saved', handleGradeSaved);
        registerCleanup(() => {
          window.removeEventListener('siakad_grade_saved', handleGradeSaved);
        });
      } else {
        registerCleanup(
          syncCollection<ExamGrade>('exam_grades', (data) => {
            setExamGrades(data);
            safeLocalStorageSet('siakad_exam_grades', JSON.stringify(data));
          }, INITIAL_EXAM_GRADES)
        );
      }

      if (isSiswa && activeUser?.id) {
        // High-concurrency optimization: a student only downloads their own CBT submission rows
        // via indexed JSONB query instead of loading all 1,000 students' submissions.
        let cancelledSubmissionQuery = false;
        const studentIdKey = String(activeUser.id);
        const cachedRaw = safeLocalStorageGet('siakad_student_submissions');
        if (cachedRaw) {
          try {
            const parsed = JSON.parse(cachedRaw);
            if (Array.isArray(parsed)) {
              setStudentSubmissions(parsed.filter((s: any) => s && studentIdentitySet.has(String(s.studentId))));
            }
          } catch {
            /* ignore */
          }
        }

        const fetchOwnSubmissions = () => {
          queryDocumentsByField<StudentExamSubmission>('student_submissions', 'studentId', studentIdKey)
            .then((ownRows) => {
              if (cancelledSubmissionQuery) return;
              setStudentSubmissions(ownRows);
              safeLocalStorageSet('siakad_student_submissions', JSON.stringify(ownRows));
            })
            .catch((err) => {
              console.warn('Could not load student own CBT submissions:', err);
            });
        };
        fetchOwnSubmissions();
        scopedRefreshers.set('student_submissions', fetchOwnSubmissions);

        const handleSubmissionSaved = (ev: any) => {
          const saved = ev?.detail as StudentExamSubmission | undefined;
          if (!saved || !saved.id) return;
          setStudentSubmissions((prev) => {
            const next = [saved, ...prev.filter((s) => s.id !== saved.id)];
            safeLocalStorageSet('siakad_student_submissions', JSON.stringify(next));
            return next;
          });
        };
        window.addEventListener('siakad_submission_saved', handleSubmissionSaved);
        registerCleanup(() => {
          cancelledSubmissionQuery = true;
          scopedRefreshers.delete('student_submissions');
          window.removeEventListener('siakad_submission_saved', handleSubmissionSaved);
        });
      } else {
        registerCleanup(
          syncCollection<StudentExamSubmission>('student_submissions', (data) => {
            setStudentSubmissions(data);
            safeLocalStorageSet('siakad_student_submissions', JSON.stringify(data));
          }, [])
        );
      }

      registerCleanup(
        syncCollection<ELearningMaterial>('elearning_materials', (data) => {
          setElearningMaterials(data);
          safeLocalStorageSet('siakad_elearning_materials', JSON.stringify(data));
        }, INITIAL_ELEARNING_MATERIALS)
      );

      if (isSiswa && activeUser?.id) {
        registerCleanup(
          loadStudentScopedCollection<StudentLearningProgress>(
            'elearning_progress',
            'siakad_elearning_progress',
            setElearningProgress,
            studentIdentityKeys
          )
        );
      } else {
        registerCleanup(
          syncCollection<StudentLearningProgress>('elearning_progress', (data) => {
            setElearningProgress(data);
            safeLocalStorageSet('siakad_elearning_progress', JSON.stringify(data));
          }, INITIAL_ELEARNING_PROGRESS)
        );
      }
    }

    if (isAdmin || isPiket) {
      registerCleanup(
        syncCollection<AbsentTeacher>('absent_teachers', (data) => {
          setAbsentTeachers(data);
          safeLocalStorageSet('siakad_absent_teachers', JSON.stringify(data));
        }, INITIAL_ABSENT_TEACHERS)
      );

      registerCleanup(
        syncCollection<ImportantEvent>('important_events', (data) => {
          setImportantEvents(data);
          safeLocalStorageSet('siakad_important_events', JSON.stringify(data));
        }, INITIAL_IMPORTANT_EVENTS)
      );
    }

    if (isAdmin || isGuru) {
      registerCleanup(
        syncCollection<TeachingJournal>('teaching_journals', (data) => {
          setTeachingJournals(data);
          safeLocalStorageSet('siakad_teaching_journals', JSON.stringify(data));
        }, [])
      );
    }

    if (isAdmin || isBk || isGuruWali) {
      registerCleanup(
        syncCollection<BimbinganJournal>('bimbingan_journals', (data) => {
          setBimbinganJournals(data);
          safeLocalStorageSet('siakad_bimbingan_journals', JSON.stringify(data));
        }, [])
      );
    }

    if (isAdmin || isBk || isGuruWali || isSiswa || isOrangTua) {
      registerCleanup(
        syncCollection<BimbinganSchedule>('bimbingan_schedules', (data) => {
          setBimbinganSchedules(data);
          safeLocalStorageSet('siakad_bimbingan_schedules', JSON.stringify(data));
        }, [])
      );
    }

    if (isAdmin || isWaliKelas || isBk || isGuruWali || isPelatih || isSiswa || isOrangTua) {
      registerCleanup(
        syncCollection<StudentAchievement>('student_achievements', (data) => {
          setStudentAchievements(data);
          safeLocalStorageSet('siakad_student_achievements', JSON.stringify(data));
        }, INITIAL_STUDENT_ACHIEVEMENTS)
      );
    }

    if (isAdmin || isTendik || isSiswa || isOrangTua) {
      registerCleanup(
        syncCollection<PemberkasanSchedule>('pemberkasan_schedules', (data) => {
          setPemberkasanSchedules(data);
          safeLocalStorageSet('siakad_pemberkasan_schedules', JSON.stringify(data));
        }, INITIAL_PEMBERKASAN_SCHEDULES)
      );
    }

    if (isAdmin || isTendik) {
      registerCleanup(
        syncCollection<NomorSurat>('nomor_surat', (data) => {
          setNomorSuratList(data);
          safeLocalStorageSet('siakad_nomor_surat', JSON.stringify(data));
        }, INITIAL_NOMOR_SURAT)
      );

      registerCleanup(
        syncCollection<InventoryItem>('inventory_items', (data) => {
          setInventoryItems(data);
          safeLocalStorageSet('siakad_inventory_items', JSON.stringify(data));
        }, INITIAL_INVENTORY_ITEMS)
      );

      registerCleanup(
        syncCollection<InventoryLoan>('inventory_loans', (data) => {
          setInventoryLoans(data);
          safeLocalStorageSet('siakad_inventory_loans', JSON.stringify(data));
        }, INITIAL_INVENTORY_LOANS)
      );

      registerCleanup(
        syncCollection<BosBopReport>('bos_bop_reports', (data) => {
          setBosBopReports(data);
          safeLocalStorageSet('siakad_bos_bop_reports', JSON.stringify(data));
        }, INITIAL_BOS_BOP_REPORTS)
      );
    }

    if (isAdmin || isTendik || isSiswa) {
      registerCleanup(
        syncCollection<DigitalBook>('library_books', (data) => {
          setDigitalBooks(data);
          safeLocalStorageSet('siakad_library_books', JSON.stringify(data));
        }, INITIAL_DIGITAL_BOOKS)
      );

      if (isScopedStudentView) {
        registerCleanup(
          loadStudentScopedCollection<LibraryBookLoan>(
            'library_book_loans',
            'siakad_library_book_loans',
            setLibraryBookLoans,
            studentIdentityKeys
          )
        );
      } else if (isAdmin || isTendik) {
        registerCleanup(
          syncCollection<LibraryBookLoan>('library_book_loans', (data) => {
            setLibraryBookLoans(data);
            safeLocalStorageSet('siakad_library_book_loans', JSON.stringify(data));
          }, INITIAL_LIBRARY_BOOK_LOANS)
        );
      }
    }

    if (isAdmin || isGuru || isPiket || isSiswa) {
      registerCleanup(
        syncCollection<EcoWasteCategory>('eco_categories', (data) => {
          setEcoCategories(data);
          safeLocalStorageSet('siakad_eco_categories', JSON.stringify(data));
        }, INITIAL_ECO_CATEGORIES)
      );

      registerCleanup(
        syncCollection<EcoReward>('eco_rewards', (data) => {
          setEcoRewards(data);
          safeLocalStorageSet('siakad_eco_rewards', JSON.stringify(data));
        }, INITIAL_ECO_REWARDS)
      );

      if (isScopedStudentView) {
        registerCleanup(
          loadStudentScopedCollection<EcoWasteDeposit>('eco_deposits', 'siakad_eco_deposits', setEcoDeposits, studentIdentityKeys)
        );
        registerCleanup(
          loadStudentScopedCollection<EcoRedemption>('eco_redemptions', 'siakad_eco_redemptions', setEcoRedemptions, studentIdentityKeys)
        );
      } else {
        registerCleanup(
          syncCollection<EcoWasteDeposit>('eco_deposits', (data) => {
            setEcoDeposits(data);
            safeLocalStorageSet('siakad_eco_deposits', JSON.stringify(data));
          }, INITIAL_ECO_DEPOSITS)
        );

        registerCleanup(
          syncCollection<EcoRedemption>('eco_redemptions', (data) => {
            setEcoRedemptions(data);
            safeLocalStorageSet('siakad_eco_redemptions', JSON.stringify(data));
          }, INITIAL_ECO_REDEMPTIONS)
        );
      }

      registerCleanup(
        syncCollection<EcoConfig>('eco_config', (data) => {
          if (data && data.length > 0) {
            setEcoConfig(data[0]);
            safeLocalStorageSet('siakad_eco_config', JSON.stringify(data[0]));
          }
        }, [INITIAL_ECO_CONFIG])
      );
    }

    if (isAdmin || isGuru || isPiket) {
      registerCleanup(
        syncCollection<StudentPermitLog>('student_permits', (data) => {
          setStudentPermits(data);
          safeLocalStorageSet('siakad_student_permits', JSON.stringify(data));
        }, [])
      );
    }

    if (isAdmin || isPengawas) {
      registerCleanup(
        syncCollection<PkksIndicator>(
          'pkks_indicators',
          (data) => {
            if (data && data.length > 0) {
              setPkksIndicators(data);
            } else {
              setPkksIndicators(INITIAL_PKKS_INDICATORS);
            }
          },
          INITIAL_PKKS_INDICATORS
        )
      );

      registerCleanup(
        syncCollection<PkksEvidenceItem>(
          'pkks_evidences',
          (data) => {
            setPkksEvidences(data || []);
          },
          []
        )
      );

      registerCleanup(
        syncCollection<PkksAssessment>(
          'pkks_assessments',
          (data) => {
            setPkksAssessments(data || []);
          },
          []
        )
      );
    }

    if (isAdmin) {
      registerCleanup(
        syncCollection<AlumniRecord>(
          'alumni',
          (data) => {
            const list = data || [];
            setAlumni(list);
            safeLocalStorageSet('siakad_alumni', JSON.stringify(list));
          },
          []
        )
      );
    }

    // One-time legacy dummy cleanup executed ONLY when Admin logs in (never on student/parent public loads)
    if (isAdmin && typeof window !== 'undefined' && localStorage.getItem('siakad_dummy_purged_v2') !== 'true') {
      safeLocalStorageSet('siakad_dummy_purged_v2', 'true');
      const dummyCleanupMap: Record<string, string[]> = {
        teachers: ['t-sri', 't-budi', 't-endah', 't-tendik', 'T1'],
        students: ['s-ahmad', 's-siti'],
        attendance: ['a-demo-1', 'a-demo-2'],
        violations: ['v-demo-1'],
        counselor_notes: ['cn-demo-1'],
        homeroom_notes: ['hn-demo-1'],
        parent_messages: ['pm-demo-1'],
        exam_schedules: ['es-demo-1'],
        exam_grades: ['eg-demo-1'],
        student_achievements: ['ach-1', 'ach-2', 'ach-3', 'ach-4'],
        pemberkasan_schedules: ['pem-1', 'pem-2'],
        nomor_surat: ['ns-1', 'ns-2'],
        inventory_items: ['inv-1', 'inv-2', 'inv-3'],
        inventory_loans: ['loan-1', 'loan-2'],
        bos_bop_reports: ['bos-1', 'bop-1', 'bos-2'],
        eco_deposits: ['eco-dep-1', 'eco-dep-2', 'eco-dep-3', 'eco-dep-4'],
        elearning_materials: ['mat-01', 'ipa-02', 'bin-03'],
        elearning_progress: ['prog-01', 'prog-02'],
        bimbingan_schedules: ['bs-1']
      };
      Object.entries(dummyCleanupMap).forEach(([col, ids]) => {
        deleteDocumentsBatch(col, ids).catch(() => {});
      });
    }

    if (isScopedStudentView) {
      const handleScopedRealtimeRefresh = (ev: Event) => {
        const col = String((ev as CustomEvent)?.detail?.col || '').trim();
        const refreshFn = scopedRefreshers.get(col);
        if (refreshFn) {
          refreshFn();
        }
      };
      window.addEventListener('siakad_realtime_scoped_refresh', handleScopedRealtimeRefresh);
      registerCleanup(() => {
        window.removeEventListener('siakad_realtime_scoped_refresh', handleScopedRealtimeRefresh);
      });
    }

    return () => {
      cleanups.forEach((fn) => {
        try {
          fn();
        } catch {
          /* ignore */
        }
      });
    };
  }, [activeRole, activeUser?.id]);

  // PKKS Handlers (Supabase persisted)
  const handleSavePkksIndicator = async (ind: PkksIndicator) => {
    setPkksIndicators((prev) => {
      const idx = prev.findIndex((x) => x.id === ind.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = ind;
        return copy;
      }
      return [...prev, ind];
    });
    await saveDocument('pkks_indicators', ind.id, ind);
  };

  const handleDeletePkksIndicator = async (id: string) => {
    setPkksIndicators((prev) => prev.filter((x) => x.id !== id));
    await deleteDocument('pkks_indicators', id);
  };

  const handleResetDefaultPkksIndicators = async () => {
    const existingById = new Map<string, PkksIndicator>();
    pkksIndicators.forEach((ind) => existingById.set(ind.id, ind));
    INITIAL_PKKS_INDICATORS.forEach((base) => {
      existingById.set(base.id, base);
    });
    const merged = Array.from(existingById.values()).sort((a, b) => (a.order || 999) - (b.order || 999));
    setPkksIndicators(merged);
    await saveDocumentsBatch('pkks_indicators', INITIAL_PKKS_INDICATORS);
  };

  const handleSavePkksEvidence = async (ev: PkksEvidenceItem) => {
    setPkksEvidences((prev) => [ev, ...prev.filter((x) => x.id !== ev.id)]);
    await saveDocument('pkks_evidences', ev.id, ev);
  };

  const handleDeletePkksEvidence = async (id: string) => {
    setPkksEvidences((prev) => prev.filter((x) => x.id !== id));
    await deleteDocument('pkks_evidences', id);
  };

  const handleSavePkksAssessment = async (item: PkksAssessment) => {
    setPkksAssessments((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
    await saveDocument('pkks_assessments', item.id, item);
  };

  const handleSavePkksAssessmentsBatch = async (items: PkksAssessment[]) => {
    const map = new Map<string, PkksAssessment>();
    pkksAssessments.forEach((a) => map.set(a.id, a));
    items.forEach((a) => map.set(a.id, a));
    setPkksAssessments(Array.from(map.values()));
    await saveDocumentsBatch('pkks_assessments', items);
  };

  // Alumni Tracking & Grade 9 Graduation Handlers
  const handleSaveAlumni = async (record: AlumniRecord) => {
    setAlumni((prev) => {
      const next = [record, ...prev.filter((x) => x.id !== record.id)];
      safeLocalStorageSet('siakad_alumni', JSON.stringify(next));
      return next;
    });
    await saveDocument('alumni', record.id, record);
    void refreshPublicSchoolStats(true);
  };

  const handleSaveAlumniBatch = async (records: AlumniRecord[]) => {
    if (!records || records.length === 0) return;
    setAlumni((prev) => {
      const map = new Map<string, AlumniRecord>();
      prev.forEach((x) => map.set(x.id, x));
      records.forEach((r) => map.set(r.id, r));
      const next = Array.from(map.values());
      safeLocalStorageSet('siakad_alumni', JSON.stringify(next));
      return next;
    });
    await saveDocumentsBatch('alumni', records);
    void refreshPublicSchoolStats(true);
  };

  const handleDeleteAlumni = async (id: string) => {
    setAlumni((prev) => {
      const next = prev.filter((x) => x.id !== id);
      safeLocalStorageSet('siakad_alumni', JSON.stringify(next));
      return next;
    });
    await deleteDocument('alumni', id);
    void refreshPublicSchoolStats(true);
  };

  const handleGraduateStudentsToAlumni = async (params: {
    studentIds: string[];
    graduationYear: number;
    defaultDestinationType: AlumniDestinationType;
    defaultDestinationLevel: AlumniDestinationLevel;
    defaultDestinationSchool?: string;
    notes?: string;
  }): Promise<number> => {
    const targetIdSet = new Set(params.studentIds || []);
    const selectedStudents = students.filter((s) => targetIdSet.has(s.id));
    if (selectedStudents.length === 0) return 0;

    const gradYear = Number(params.graduationYear) || new Date().getFullYear();
    const nowIso = new Date().toISOString();
    const newAlumniRecords: AlumniRecord[] = selectedStudents.map((s) => ({
      id: `alm-${(s.nisn || s.id).replace(/[^a-zA-Z0-9_-]/g, '')}-${gradYear}`,
      studentId: s.id,
      name: s.name,
      nisn: s.nisn || '-',
      gender: s.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      lastClass: getSchoolClassName(s.classId, classes),
      graduationYear: gradYear,
      phone: s.phone || '',
      parentPhone: s.parentPhone || '',
      destinationType: params.defaultDestinationType,
      destinationLevel: params.defaultDestinationLevel,
      destinationSchool:
        params.defaultDestinationSchool?.trim() ||
        (params.defaultDestinationType === 'Belum Terdata' ? 'Belum Mengisi Sekolah Lanjutan' : '-'),
      statusLulus: 'Lulus',
      notes: params.notes?.trim() || `Dinyatakan Lulus Tahun ${gradYear}`,
      recordedBy: activeUser?.name || 'Administrator',
      updatedAt: nowIso,
    }));

    // 1. Save graduated alumni records cleanly first
    await saveDocumentsBatch('alumni', newAlumniRecords);
    setAlumni((prev) => {
      const map = new Map<string, AlumniRecord>();
      prev.forEach((a) => map.set(a.id, a));
      newAlumniRecords.forEach((a) => map.set(a.id, a));
      const next = Array.from(map.values());
      safeLocalStorageSet('siakad_alumni', JSON.stringify(next));
      return next;
    });

    // 2. Remove graduated students from active students roster so Beranda & SIAS stay synchronized
    const movedStudentIds = selectedStudents.map((s) => s.id);
    movedStudentIds.forEach((sid) => trackDeletedId('students', sid));
    setStudents((prev) => {
      const movedSet = new Set(movedStudentIds);
      const next = prev.filter((s) => !movedSet.has(s.id));
      safeLocalStorageSet('siakad_students', JSON.stringify(next));
      return next;
    });
    await deleteDocumentsBatch('students', movedStudentIds);
    void refreshPublicSchoolStats(true);

    return newAlumniRecords.length;
  };

  // Database preservation: Students and classes are managed strictly by Admin without auto-mutation

  // Update helper that syncs specific table to localStorage and active database
  const syncTable = async (key: string, data: any) => {
    safeLocalStorageSet(key, JSON.stringify(data));
    const collectionName = key.replace('siakad_', '');
    await syncCollectionWithArray(collectionName, data);
  };

  const handleUpdateHeadmasterName = (
    name: string,
    logoLeft?: string,
    logoRight?: string,
    extraFields?: {
      nip?: string;
      govTitle?: string;
      deptTitle?: string;
      sudinTitle?: string;
      schoolTitle?: string;
      addressText?: string;
      contactText?: string;
      docNumber?: string;
      photo?: string;
      headImage?: string;
    }
  ) => {
    setHeadmasterName(name);
    safeLocalStorageSet('siakad_headmaster_name', name);
    
    const finalLogoLeft = logoLeft !== undefined ? logoLeft : (localStorage.getItem('siakad_logo_left') || '');
    const finalLogoRight = logoRight !== undefined ? logoRight : (localStorage.getItem('siakad_logo_right') || '');
    
    if (finalLogoLeft) {
      safeLocalStorageSet('siakad_logo_left', finalLogoLeft);
      if (localStorage.getItem('siakad_cert_logo_autosync') !== 'false') {
        safeLocalStorageSet('siakad_cert_logo_left', finalLogoLeft);
      }
    } else {
      localStorage.removeItem('siakad_logo_left');
    }
    
    if (finalLogoRight) {
      safeLocalStorageSet('siakad_logo_right', finalLogoRight);
      setHeadmasterLogoRight(finalLogoRight);
      setWebHomeContent(prev => ({ ...prev, schoolLogo: finalLogoRight }));
      if (localStorage.getItem('siakad_cert_logo_autosync') !== 'false') {
        safeLocalStorageSet('siakad_cert_logo_right', finalLogoRight);
      }
      window.dispatchEvent(new CustomEvent('siakad_logo_updated', { detail: { logo: finalLogoRight } }));
    } else {
      localStorage.removeItem('siakad_logo_right');
      setHeadmasterLogoRight('');
    }

    const nip = extraFields?.nip !== undefined ? extraFields.nip : (localStorage.getItem('siakad_headmaster_nip') || '196711261991032004');
    const govTitle = extraFields?.govTitle !== undefined ? extraFields.govTitle : (localStorage.getItem('siakad_kop_gov_title') || 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA');
    const deptTitle = extraFields?.deptTitle !== undefined ? extraFields.deptTitle : (localStorage.getItem('siakad_kop_dept_title') || 'DINAS PENDIDIKAN PROVINSI DKI JAKARTA');
    const sudinTitle = extraFields?.sudinTitle !== undefined ? extraFields.sudinTitle : (localStorage.getItem('siakad_kop_sudin_title') || 'SUDIN PENDIDIKAN WILAYAH II KOTA ADMINISTRASI JAKARTA TIMUR');
    const schoolTitle = extraFields?.schoolTitle !== undefined ? extraFields.schoolTitle : (localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA');
    const addressText = extraFields?.addressText !== undefined ? extraFields.addressText : (localStorage.getItem('siakad_kop_address_text') || 'Komplek Kodam Jaya Cililitan II Kramat Jati – Jakarta Timur – Kode Pos : 13510');
    const contactText = extraFields?.contactText !== undefined ? extraFields.contactText : (localStorage.getItem('siakad_kop_contact_text') || 'Telp. (021) 8091734 – Fax (021) 809173 – Email : smpnegeri50@gmail.com, smpn50.jt2@gmail.com');
    const docNumber = extraFields?.docNumber !== undefined ? extraFields.docNumber : (localStorage.getItem('siakad_kop_doc_number') || '');
    const finalPhoto = extraFields?.photo || extraFields?.headImage || (localStorage.getItem('siakad_headmaster_photo') || '');

    safeLocalStorageSet('siakad_headmaster_nip', nip);
    safeLocalStorageSet('siakad_kop_gov_title', govTitle);
    safeLocalStorageSet('siakad_kop_dept_title', deptTitle);
    safeLocalStorageSet('siakad_kop_sudin_title', sudinTitle);
    safeLocalStorageSet('siakad_kop_school_title', schoolTitle);
    safeLocalStorageSet('siakad_kop_address_text', addressText);
    safeLocalStorageSet('siakad_kop_contact_text', contactText);
    safeLocalStorageSet('siakad_kop_doc_number', docNumber);

    if (finalPhoto) {
      safeLocalStorageSet('siakad_headmaster_photo', finalPhoto);
      setWebHomeContent(prev => ({
        ...(prev || {}),
        headImage: finalPhoto,
        headName: name
      }));
      window.dispatchEvent(new CustomEvent('siakad_headmaster_updated', {
        detail: {
          headImage: finalPhoto,
          headName: name
        }
      }));
    }
    
    saveDocument('settings', 'headmaster', { 
      id: 'headmaster',
      name, 
      nip,
      logoLeft: finalLogoLeft, 
      logoRight: finalLogoRight,
      govTitle,
      deptTitle,
      sudinTitle,
      schoolTitle,
      addressText,
      contactText,
      docNumber,
      photo: finalPhoto,
      headImage: finalPhoto
    }).catch(err => console.error("Error saving headmaster info:", err));

    if (finalPhoto || name) {
      saveDocument('web_content', 'home', {
        id: 'home',
        headName: name,
        ...(finalPhoto ? { headImage: finalPhoto } : {})
      }).catch(err => console.error("Error saving web_content home headmaster photo:", err));
    }
  };

  // --- INTEGRATED DATABASE LOGIC METHODS ---

  // Attendance
  const checkAndApplyLatePenalty = (studentId: string, date: string, timestamp?: string, notes?: string) => {
    if (!schoolTimeConfig.isLatePenaltyEnabled || !schoolTimeConfig.schoolStartTime || schoolTimeConfig.latePenaltyPoints <= 0) return;
    
    let timeHHMM = '';
    if (timestamp) {
      const timeMatch = timestamp.match(/(\d{2}:\d{2})/);
      if (timeMatch) timeHHMM = timeMatch[1];
    }
    if (!timeHHMM) {
      const now = new Date();
      timeHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }

    const isLateByNotes = notes?.toLowerCase().includes('terlambat');
    const isLateByTime = timeHHMM > schoolTimeConfig.schoolStartTime;

    if (isLateByNotes || isLateByTime) {
      const existingLate = violations.find(
        (v) => v.studentId === studentId && v.date === date && (v.violationTypeId === 'late_penalty_auto' || v.notes?.toLowerCase().includes('terlambat'))
      );
      if (!existingLate) {
        const lateViolation: Omit<StudentViolation, 'id'> = {
          studentId: studentId,
          violationTypeId: 'late_penalty_auto',
          date: date,
          notes: `Presensi Terlambat (${timeHHMM} WIB, Batas ${schoolTimeConfig.schoolStartTime}). Otomatis masuk rekap poin sanksi keterlambatan.`,
          points: Number(schoolTimeConfig.latePenaltyPoints) || 5,
          recordedBy: 'Sistem Presensi Sekolah (Otomatis)'
        };
        handleAddViolation(lateViolation);
      }
    }
  };

  const handleAddAttendanceBatch = (records: Omit<Attendance, 'id'>[]) => {
    const formattedRecords = records.map((r) => {
      const docId = `att-${r.studentId}-${r.date}`;
      if (r.status === 'Hadir') {
        checkAndApplyLatePenalty(r.studentId, r.date, r.timestamp, r.notes);
      }
      return {
        ...r,
        id: docId,
      };
    });
    setAttendance((prev) => {
      const map = new Map(prev.map((i) => [i.id, i]));
      formattedRecords.forEach((rec) => map.set(rec.id, rec));
      const next = Array.from(map.values());
      safeLocalStorageSet('siakad_attendance', JSON.stringify(next));
      return next;
    });
    saveDocumentsBatch('attendance', formattedRecords)
      .catch((err) => console.error("Error adding attendance batch:", err));
  };

  const handleQuickAttendance = (rec: Omit<Attendance, 'id'>) => {
    const docId = `att-${rec.studentId}-${rec.date}`;
    if (rec.status === 'Hadir') {
      checkAndApplyLatePenalty(rec.studentId, rec.date, rec.timestamp, rec.notes);
    }
    const newRecord = { ...rec, id: docId };
    setAttendance((prev) => {
      const next = [...prev.filter((i) => i.id !== docId), newRecord];
      safeLocalStorageSet('siakad_attendance', JSON.stringify(next));
      return next;
    });
    saveDocument('attendance', docId, newRecord)
      .catch((err) => console.error("Error saving quick attendance:", err));
  };

  // --- CBT STATE HANDLERS ---
  const handleAddExamSchedule = (schedule: Omit<ExamSchedule, 'id'>) => {
    const id = `es-${Date.now()}`;
    const newSchedule = { ...schedule, id };
    setExamSchedules((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newSchedule];
      safeLocalStorageSet('siakad_exam_schedules', JSON.stringify(next));
      return next;
    });
    saveDocument('exam_schedules', id, newSchedule)
      .catch((err) => console.error("Error adding exam schedule:", err));
  };

  const handleDeleteExamSchedule = (id: string) => {
    setExamSchedules((prev) => {
      const next = prev.filter((i) => i.id !== id);
      safeLocalStorageSet('siakad_exam_schedules', JSON.stringify(next));
      return next;
    });
    deleteDocument('exam_schedules', id)
      .catch((err) => console.error("Error deleting exam schedule:", err));
  };

  const handleUpdateExamSchedule = (updatedSchedule: ExamSchedule) => {
    setExamSchedules((prev) => {
      const next = prev.map((item) => (item.id === updatedSchedule.id ? updatedSchedule : item));
      safeLocalStorageSet('siakad_exam_schedules', JSON.stringify(next));
      return next;
    });
    saveDocument('exam_schedules', updatedSchedule.id, updatedSchedule)
      .catch((err) => console.error("Error updating exam schedule:", err));
  };

  const handleAddExamGrade = (grade: Omit<ExamGrade, 'id'>) => {
    const id = `eg-${Date.now()}`;
    const newGrade = { ...grade, id };
    setExamGrades((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newGrade];
      safeLocalStorageSet('siakad_exam_grades', JSON.stringify(next));
      return next;
    });
    saveDocument('exam_grades', id, newGrade)
      .catch((err) => console.error("Error adding exam grade:", err));
  };

  const handleDeleteExamGrade = (id: string) => {
    setExamGrades((prev) => {
      const next = prev.filter((i) => i.id !== id);
      safeLocalStorageSet('siakad_exam_grades', JSON.stringify(next));
      return next;
    });
    deleteDocument('exam_grades', id)
      .catch((err) => console.error("Error deleting exam grade:", err));
  };

  const handleResetCbtResults = async (targets: CbtResetTarget[]) => {
    if (!targets || targets.length === 0) return;

    const submissionIdsToDelete = new Set<string>();
    const gradeIdsToDelete = new Set<string>();
    const studentIdsToClear = new Set<string>();

    const matchesStudent = (recStudentId?: string, recStudentName?: string, t?: CbtResetTarget) => {
      if (!t) return false;
      if (t.studentId && recStudentId && recStudentId === t.studentId) return true;
      if (t.studentName && recStudentName && recStudentName.trim().toLowerCase() === t.studentName.trim().toLowerCase()) return true;
      return false;
    };

    targets.forEach((t) => {
      if (t.studentId) studentIdsToClear.add(t.studentId);
      if (t.linkedSubmissionId) submissionIdsToDelete.add(t.linkedSubmissionId);
      if (t.linkedGradeId) gradeIdsToDelete.add(t.linkedGradeId);
      if (t.source === 'cbt_submission' && t.id) submissionIdsToDelete.add(t.id);
      if (t.source === 'exam_grade' && t.id) gradeIdsToDelete.add(t.id);

      studentSubmissions.forEach((sub) => {
        if (!matchesStudent(sub.studentId, sub.studentName, t)) return;
        const subDate = sub.submittedAt ? sub.submittedAt.split('T')[0] : '';
        const scheduleMatch = t.examScheduleId && sub.examScheduleId && sub.examScheduleId === t.examScheduleId;
        const subjectDateMatch = sub.subject === t.subject && (!t.date || !subDate || subDate === t.date);
        if (scheduleMatch || subjectDateMatch) {
          submissionIdsToDelete.add(sub.id);
        }
      });

      examGrades.forEach((grade) => {
        if (!matchesStudent(grade.studentId, grade.studentName, t)) return;
        if (grade.subject === t.subject && (!t.date || !grade.date || grade.date === t.date)) {
          gradeIdsToDelete.add(grade.id);
        }
      });
    });

    if (submissionIdsToDelete.size > 0) {
      setStudentSubmissions((prev) => {
        const next = prev.filter((item) => !submissionIdsToDelete.has(item.id));
        safeLocalStorageSet('siakad_student_submissions', JSON.stringify(next));
        return next;
      });
    }

    if (gradeIdsToDelete.size > 0) {
      setExamGrades((prev) => {
        const next = prev.filter((item) => !gradeIdsToDelete.has(item.id));
        safeLocalStorageSet('siakad_exam_grades', JSON.stringify(next));
        return next;
      });
    }

    studentIdsToClear.forEach((sid) => {
      try {
        localStorage.removeItem(`siakad_completed_exams_${sid}`);
      } catch {
        // Ignore storage errors
      }
    });

    const deleteTasks: Promise<void>[] = [];
    if (submissionIdsToDelete.size > 0) {
      deleteTasks.push(deleteDocumentsBatch('student_submissions', Array.from(submissionIdsToDelete)));
    }
    if (gradeIdsToDelete.size > 0) {
      deleteTasks.push(deleteDocumentsBatch('exam_grades', Array.from(gradeIdsToDelete)));
    }

    if (deleteTasks.length > 0) {
      await Promise.all(deleteTasks);
    }
  };

  // --- PIKET STATE HANDLERS ---
  const handleAddAbsentTeacher = (record: Omit<AbsentTeacher, 'id'>) => {
    const id = `at-${Date.now()}`;
    const newRecord = { ...record, id };
    setAbsentTeachers((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newRecord];
      localStorage.setItem('siakad_absent_teachers', JSON.stringify(next));
      return next;
    });
    saveDocument('absent_teachers', id, newRecord)
      .catch((err) => console.error("Error adding absent teacher:", err));
  };

  const handleDeleteAbsentTeacher = (id: string) => {
    setAbsentTeachers((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_absent_teachers', JSON.stringify(next));
      return next;
    });
    deleteDocument('absent_teachers', id)
      .catch((err) => console.error("Error deleting absent teacher:", err));
  };

  const handleAddImportantEvent = (record: Omit<ImportantEvent, 'id'>) => {
    const id = `ie-${Date.now()}`;
    const newRecord = { ...record, id };
    setImportantEvents((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newRecord];
      localStorage.setItem('siakad_important_events', JSON.stringify(next));
      return next;
    });
    saveDocument('important_events', id, newRecord)
      .catch((err) => console.error("Error adding important event:", err));
  };

  const handleDeleteImportantEvent = (id: string) => {
    setImportantEvents((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_important_events', JSON.stringify(next));
      return next;
    });
    deleteDocument('important_events', id)
      .catch((err) => console.error("Error deleting important event:", err));
  };

  const handleStudentSelfAttendance = (status: 'Hadir' | 'Sakit' | 'Izin', notes?: string, photoProof?: string) => {
    if (!activeUser) return;
    
    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    
    let finalNotes = notes || 'Check-In Mandiri Siswa';
    let isLate = false;

    if (status === 'Hadir' && schoolTimeConfig.isLatePenaltyEnabled && schoolTimeConfig.schoolStartTime) {
      if (currentHHMM > schoolTimeConfig.schoolStartTime) {
        isLate = true;
        finalNotes += ` [TERLAMBAT - Presensi pukul ${currentHHMM}, Batas ${schoolTimeConfig.schoolStartTime}]`;
      }
    }

    const record: Omit<Attendance, 'id'> = {
      studentId: activeUser.id,
      classId: activeUser.classId,
      date: todayStr,
      status: status,
      notes: finalNotes,
      timestamp: timeStr,
      recordedBy: 'Siswa (Mandiri)',
      photoProof: photoProof,
      isSelfAttendance: true,
      isVerifiedByPiket: false,
      isVerifiedByMapel: false,
      verificationStatus: 'Pending'
    };
    
    handleQuickAttendance(record);

    if (isLate) {
      const existingLate = violations.find(
        (v) => v.studentId === activeUser.id && v.date === todayStr && (v.violationTypeId === 'late_penalty_auto' || v.notes?.includes('Presensi Terlambat'))
      );
      if (!existingLate) {
        const lateViolation: Omit<StudentViolation, 'id'> = {
          studentId: activeUser.id,
          violationTypeId: 'late_penalty_auto',
          date: todayStr,
          notes: `Presensi Terlambat Mandiri pukul ${timeStr} (Lewat batas jam masuk ${schoolTimeConfig.schoolStartTime}). Dikenakan poin sanksi Keterlambatan Sekolah.`,
          points: schoolTimeConfig.latePenaltyPoints || 5,
          recordedBy: 'Sistem Presensi Sekolah (Otomatis)'
        };
        handleAddViolation(lateViolation);
      }
    }
  };

  const handleVerifyAttendance = (attendanceId: string, role: 'piket' | 'mapel', action: 'Verified' | 'Rejected') => {
    const item = attendance.find((a) => a.id === attendanceId);
    if (!item) return;

    const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    const isVerified = action === 'Verified';

    const updated = {
      ...item,
      isVerifiedByPiket: isVerified,
      isVerifiedByMapel: isVerified,
      verifiedByPiketAt: role === 'piket' ? nowStr : (item.verifiedByPiketAt || nowStr),
      verifiedByMapelAt: role === 'mapel' ? nowStr : (item.verifiedByMapelAt || nowStr),
      verificationStatus: (isVerified ? 'Verified' : 'Rejected') as 'Verified' | 'Rejected',
    };

    setAttendance((prev) => {
      const next = prev.map((i) => i.id === attendanceId ? updated : i);
      safeLocalStorageSet('siakad_attendance', JSON.stringify(next));
      return next;
    });

    saveDocument('attendance', attendanceId, updated)
      .catch((err) => console.error("Error verifying attendance:", err));
  };

  // Violations
  const handleAddViolation = (v: Omit<StudentViolation, 'id'>) => {
    const id = `sv-${Date.now()}`;
    const newV: StudentViolation = { ...v, id };
    setViolations((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newV];
      safeLocalStorageSet('siakad_violations', JSON.stringify(next));
      return next;
    });
    saveDocument('violations', id, newV)
      .catch((err) => console.error("Error adding violation:", err));
    window.dispatchEvent(new CustomEvent('siakad_violations_updated', { detail: newV }));
  };

  const handleDeleteViolation = (id: string) => {
    setViolations((prev) => {
      const next = prev.filter((i) => i.id !== id);
      safeLocalStorageSet('siakad_violations', JSON.stringify(next));
      return next;
    });
    if (id) {
      trackDeletedId('violations', id);
      deleteDocument('violations', id)
        .catch((err) => console.error("Error deleting violation:", err));
      window.dispatchEvent(new CustomEvent('siakad_violations_updated', { detail: { id, deleted: true } }));
    }
  };

  // Counselor notes
  const handleAddCounselorNote = (c: Omit<CounselorNote, 'id'>) => {
    const id = `cn-${Date.now()}`;
    const newC = { ...c, id };
    setCounselorNotes((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newC];
      localStorage.setItem('siakad_counselor_notes', JSON.stringify(next));
      return next;
    });
    saveDocument('counselor_notes', id, newC)
      .catch((err) => console.error("Error adding counselor note:", err));
  };

  // Homeroom notes
  const handleAddHomeroomNote = (h: Omit<HomeroomNote, 'id'>) => {
    const id = `hn-${Date.now()}`;
    const newH = { ...h, id };
    setHomeroomNotes((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newH];
      localStorage.setItem('siakad_homeroom_notes', JSON.stringify(next));
      return next;
    });
    saveDocument('homeroom_notes', id, newH)
      .catch((err) => console.error("Error adding homeroom note:", err));
  };

  // Parent Message / Live communication channel
  const handleAddParentMessage = (msg: string) => {
    if (!activeUser || activeRole !== 'orang_tua') return;

    const id = `pm-${Date.now()}`;
    const newMsg: ParentMessage = {
      id,
      studentId: activeUser.id,
      date: new Date().toLocaleDateString('id-ID') + ' ' + new Date().toTimeString().split(' ')[0].substr(0, 5),
      senderName: `${activeUser.parentName} (Orang Tua)`,
      message: msg,
      replies: []
    };

    setParentMessages((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newMsg];
      localStorage.setItem('siakad_parent_messages', JSON.stringify(next));
      return next;
    });

    saveDocument('parent_messages', id, newMsg)
      .catch((err) => console.error("Error adding parent message:", err));
  };

  // Teacher / Advisor replies to parent communication
  const handleReplyToParent = (messageId: string, replyMsg: string) => {
    const m = parentMessages.find((msg) => msg.id === messageId);
    if (!m) return;

    const replies = m.replies ? [...m.replies] : [];
    replies.push({
      senderName: activeUser?.name || 'Sekolah',
      role: activeRole === 'bk' ? 'Guru BK' : 'Wali Kelas',
      message: replyMsg,
      date: new Date().toLocaleDateString('id-ID') + ' ' + new Date().toTimeString().split(' ')[0].substr(0, 5)
    });

    const updatedMessage = { ...m, replies };

    setParentMessages((prev) => {
      const next = prev.map((i) => i.id === messageId ? updatedMessage : i);
      localStorage.setItem('siakad_parent_messages', JSON.stringify(next));
      return next;
    });

    saveDocument('parent_messages', messageId, updatedMessage)
      .catch((err) => console.error("Error replying to parent message:", err));
  };

  // Staff / Guru Wali / Wali Kelas sends direct message to parent
  const handleSendMessageToParent = (studentId: string, message: string, senderTitle?: string) => {
    const id = `pm-${Date.now()}`;
    const newMsg: ParentMessage = {
      id,
      studentId,
      date: new Date().toLocaleDateString('id-ID') + ' ' + new Date().toTimeString().split(' ')[0].substr(0, 5),
      senderName: senderTitle || `${activeUser?.name || 'Guru Wali'} (Guru Wali)`,
      message,
      replies: []
    };

    setParentMessages((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newMsg];
      localStorage.setItem('siakad_parent_messages', JSON.stringify(next));
      return next;
    });

    saveDocument('parent_messages', id, newMsg)
      .catch((err) => console.error("Error adding parent message from staff:", err));
  };

  // Parent signs/acknowledges a note
  const handleAcknowledgeNote = (type: 'homeroom' | 'counselor', noteId: string) => {
    if (type === 'homeroom') {
      const n = homeroomNotes.find((note) => note.id === noteId);
      if (!n) return;
      const updatedNote = { ...n, parentAcknowledge: true };
      setHomeroomNotes((prev) => {
        const next = prev.map((i) => i.id === noteId ? updatedNote : i);
        localStorage.setItem('siakad_homeroom_notes', JSON.stringify(next));
        return next;
      });
      saveDocument('homeroom_notes', noteId, updatedNote)
        .catch((err) => console.error("Error acknowledging homeroom note:", err));
    } else {
      const n = counselorNotes.find((note) => note.id === noteId);
      if (!n) return;
      const updatedNote = { ...n, parentAcknowledge: true };
      setCounselorNotes((prev) => {
        const next = prev.map((i) => i.id === noteId ? updatedNote : i);
        localStorage.setItem('siakad_counselor_notes', JSON.stringify(next));
        return next;
      });
      saveDocument('counselor_notes', noteId, updatedNote)
        .catch((err) => console.error("Error acknowledging counselor note:", err));
    }
  };

  // --- ADMIN DATABASE OPERATIONS ---

  const handleAddStudentsBatch = (newStudents: Student[]) => {
    setStudents((prev) => {
      const existingIds = new Set(newStudents.map((ns) => ns.id));
      const next = [...prev.filter((i) => !existingIds.has(i.id)), ...newStudents];
      localStorage.setItem('siakad_students', JSON.stringify(next));
      return next;
    });
    saveDocumentsBatch('students', newStudents)
      .catch((err) => console.error("Error adding students batch:", err));
  };

  const handleAddTeachersBatch = (newTeachers: Teacher[]) => {
    setTeachers((prev) => {
      const existingIds = new Set(newTeachers.map((nt) => nt.id));
      const next = [...prev.filter((i) => !existingIds.has(i.id)), ...newTeachers];
      localStorage.setItem('siakad_teachers', JSON.stringify(next));
      return next;
    });
    saveDocumentsBatch('teachers', newTeachers)
      .catch((err) => console.error("Error adding teachers batch:", err));
  };

  const handleAddTeachingJournal = (journal: Omit<TeachingJournal, 'id'>) => {
    const id = `tj-${Date.now()}`;
    const newJ = { ...journal, id };
    setTeachingJournals((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newJ];
      localStorage.setItem('siakad_teaching_journals', JSON.stringify(next));
      return next;
    });
    saveDocument('teaching_journals', id, newJ)
      .catch((err) => console.error("Error adding teaching journal:", err));
  };

  const handleAddBimbinganJournal = (journal: Omit<BimbinganJournal, 'id'>) => {
    const id = `bj-${Date.now()}`;
    const newJ = { ...journal, id };
    setBimbinganJournals((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newJ];
      localStorage.setItem('siakad_bimbingan_journals', JSON.stringify(next));
      return next;
    });
    saveDocument('bimbingan_journals', id, newJ)
      .catch((err) => console.error("Error adding bimbingan journal:", err));
  };

  const handleDeleteBimbinganJournal = (id: string) => {
    setBimbinganJournals((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_bimbingan_journals', JSON.stringify(next));
      return next;
    });
    deleteDocument('bimbingan_journals', id)
      .catch((err) => console.error("Error deleting bimbingan journal:", err));
  };

  const handleAddBimbinganSchedule = (sched: Omit<BimbinganSchedule, 'id'>) => {
    const id = `bs-${Date.now()}`;
    const newS = { ...sched, id };
    setBimbinganSchedules((prev) => {
      const next = [...prev.filter((i) => i.id !== id), newS];
      localStorage.setItem('siakad_bimbingan_schedules', JSON.stringify(next));
      return next;
    });
    saveDocument('bimbingan_schedules', id, newS)
      .catch((err) => console.error("Error adding bimbingan schedule:", err));
  };

  const handleDeleteBimbinganSchedule = (id: string) => {
    setBimbinganSchedules((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_bimbingan_schedules', JSON.stringify(next));
      return next;
    });
    deleteDocument('bimbingan_schedules', id)
      .catch((err) => console.error("Error deleting bimbingan schedule:", err));
  };

  const handleAddStudent = (s: Student) => {
    const normalizedStudent: Student = {
      ...s,
      gender: s.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      classId: s.classId || classes[0]?.id || 'Kelas VII-A'
    };
    setStudents((prev) => {
      const next = [...prev.filter((i) => i.id !== normalizedStudent.id && (!normalizedStudent.nisn || i.nisn !== normalizedStudent.nisn)), normalizedStudent];
      safeLocalStorageSet('siakad_students', JSON.stringify(next));
      return next;
    });
    return saveDocument('students', normalizedStudent.id, normalizedStudent)
      .catch((err) => {
        console.error("Error adding student:", err);
        throw err;
      });
  };

  const handleUpdateStudent = (s: Student) => {
    const normalizedStudent: Student = {
      ...s,
      gender: s.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
      classId: s.classId || classes[0]?.id || 'Kelas VII-A'
    };
    setStudents((prev) => {
      const existing = prev.find((i) => i.id === normalizedStudent.id || (i.nisn && normalizedStudent.nisn && i.nisn === normalizedStudent.nisn));
      if (existing && existing.id !== normalizedStudent.id) {
        deleteDocument('students', existing.id).catch(() => {});
      }
      const next = existing
        ? prev.map((i) => (i.id === normalizedStudent.id || (i.nisn && normalizedStudent.nisn && i.nisn === normalizedStudent.nisn)) ? { ...i, ...normalizedStudent } : i)
        : [...prev, normalizedStudent];
      if (activeRole !== 'siswa' && activeRole !== 'orang_tua') {
        safeLocalStorageSet('siakad_students', JSON.stringify(next));
      }
      return next;
    });
    return saveDocument('students', normalizedStudent.id, normalizedStudent)
      .catch((err) => {
        console.error("Error updating student:", err);
        throw err;
      });
  };

  const handleDeleteStudent = async (id: string) => {
    try {
      const targetStudent = students.find((i) => i.id === id);
      const targetNisn = targetStudent?.nisn ? targetStudent.nisn.trim() : '';
      const targetPhone = targetStudent?.phone ? targetStudent.phone.trim() : '';
      const targetParentPhone = targetStudent?.parentPhone ? targetStudent.parentPhone.trim() : '';

      // 1. Immediately update state and localStorage for students
      setStudents((prev) => {
        const next = prev.filter((i) => i.id !== id && (!targetNisn || (i.nisn || '').trim() !== targetNisn));
        safeLocalStorageSet('siakad_students', JSON.stringify(next));
        return next;
      });

      // 2. Track deleted ID in cache
      trackDeletedId('students', id);

      // 3. Delete document from database 'students' collection by document ID (awaited so server stays authoritative)
      await deleteDocument('students', id).catch((err) => console.error("Error deleting student by id:", err));

      // 4. Query database 'students' by NISN to purge any duplicate or alternate-ID documents
      if (targetNisn) {
        try {
          await deleteDocumentsByField('students', 'nisn', targetNisn);
        } catch (e) {
          console.warn("Notice deleting student by NISN:", e);
        }
      }

      // 5. Clean up any lingering pending registrations (both in state and in database)
      if (targetNisn || targetPhone || targetParentPhone) {
        setPendingRegistrations((prev) => {
          const filtered = prev.filter((p) => {
            const pRef = (p.nipOrNisnOrNik || '').trim();
            const pChild = (p.studentNisnOrName || '').trim();
            const pPhone = (p.phone || '').trim();
            const matchNisn = targetNisn && (pRef === targetNisn || pChild === targetNisn);
            const matchPhone = (targetPhone && pPhone === targetPhone) || (targetParentPhone && pPhone === targetParentPhone);
            return !matchNisn && !matchPhone;
          });
          safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(filtered));
          return filtered;
        });

        try {
          if (targetNisn) {
            await deleteDocumentsByField('pending_registrations', 'nipOrNisnOrNik', targetNisn);
            await deleteDocumentsByField('pending_registrations', 'studentNisnOrName', targetNisn);
          }
          if (targetPhone) {
            await deleteDocumentsByField('pending_registrations', 'phone', targetPhone);
          }
          if (targetParentPhone && targetParentPhone !== targetPhone) {
            await deleteDocumentsByField('pending_registrations', 'phone', targetParentPhone);
          }
        } catch (e) {
          console.warn("Notice cleaning pending registrations for deleted student:", e);
        }
      }
    } catch (err) {
      console.error("Error deleting student:", err);
    }
  };

  const handleAddTeacher = (t: Teacher) => {
    setTeachers((prev) => {
      const next = [...prev.filter((i) => i.id !== t.id && (!t.nip || i.nip !== t.nip)), t];
      safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
      return next;
    });
    return saveDocument('teachers', t.id, t)
      .catch((err) => {
        console.error("Error adding teacher:", err);
        throw err;
      });
  };

  const handleUpdateTeacher = (t: Teacher) => {
    setTeachers((prev) => {
      const existing = prev.find((i) => i.id === t.id || (i.nip && t.nip && i.nip === t.nip));
      if (existing && existing.id !== t.id) {
        deleteDocument('teachers', existing.id).catch(() => {});
      }
      const next = existing
        ? prev.map((i) => (i.id === t.id || (i.nip && t.nip && i.nip === t.nip)) ? { ...i, ...t } : i)
        : [...prev, t];
      safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
      return next;
    });
    return saveDocument('teachers', t.id, t)
      .catch((err) => {
        console.error("Error updating teacher:", err);
        throw err;
      });
  };

  const handleSaveProfile = (updatedUser: any) => {
    try {
      setActiveUser(updatedUser);
      safeLocalStorageSet('siakad_active_user', JSON.stringify(updatedUser));
      if (activeRole === 'orang_tua' || activeRole === 'siswa') {
        handleUpdateStudent(updatedUser);
      } else {
        handleUpdateTeacher(updatedUser);
      }
    } catch (err) {
      console.error("Error saving profile:", err);
    }
  };

  // Tendik Handlers
  const handleUpdateStudentKjp = (studentId: string, isKjp: boolean) => {
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    const updated = { ...student, isKjpRecipient: isKjp };
    handleUpdateStudent(updated);
  };

  const handleBulkUpdateStudentKjp = (studentIds: string[], isKjp: boolean) => {
    studentIds.forEach((id) => {
      const student = students.find((s) => s.id === id);
      if (student) {
        handleUpdateStudent({ ...student, isKjpRecipient: isKjp });
      }
    });
  };

  const handleAddPemberkasanSchedule = (item: Omit<PemberkasanSchedule, 'id'>) => {
    const newItem: PemberkasanSchedule = { ...item, id: 'pem-' + Date.now() };
    setPemberkasanSchedules((prev) => {
      const next = [newItem, ...prev];
      localStorage.setItem('siakad_pemberkasan_schedules', JSON.stringify(next));
      return next;
    });
    saveDocument('pemberkasan_schedules', newItem.id, newItem).catch(err => console.error(err));
  };

  const handleDeletePemberkasanSchedule = (id: string) => {
    setPemberkasanSchedules((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_pemberkasan_schedules', JSON.stringify(next));
      return next;
    });
    deleteDocument('pemberkasan_schedules', id).catch(err => console.error(err));
  };

  const handleAddNomorSurat = (item: Omit<NomorSurat, 'id'>) => {
    const newItem: NomorSurat = { ...item, id: 'ns-' + Date.now() };
    setNomorSuratList((prev) => {
      const next = [newItem, ...prev];
      localStorage.setItem('siakad_nomor_surat', JSON.stringify(next));
      return next;
    });
    saveDocument('nomor_surat', newItem.id, newItem).catch(err => console.error(err));
  };

  const handleDeleteNomorSurat = (id: string) => {
    setNomorSuratList((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_nomor_surat', JSON.stringify(next));
      return next;
    });
    deleteDocument('nomor_surat', id).catch(err => console.error(err));
  };

  const handleAddInventoryItem = (item: Omit<InventoryItem, 'id'>) => {
    const newItem: InventoryItem = { ...item, id: 'inv-' + Date.now() };
    setInventoryItems((prev) => {
      const next = [newItem, ...prev];
      localStorage.setItem('siakad_inventory_items', JSON.stringify(next));
      return next;
    });
    saveDocument('inventory_items', newItem.id, newItem).catch(err => console.error(err));
  };

  const handleUpdateInventoryItem = (item: InventoryItem) => {
    setInventoryItems((prev) => {
      const next = prev.map((i) => (i.id === item.id ? item : i));
      localStorage.setItem('siakad_inventory_items', JSON.stringify(next));
      return next;
    });
    saveDocument('inventory_items', item.id, item).catch(err => console.error(err));
  };

  const handleDeleteInventoryItem = (id: string) => {
    setInventoryItems((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_inventory_items', JSON.stringify(next));
      return next;
    });
    deleteDocument('inventory_items', id).catch(err => console.error(err));
  };

  const handleAddInventoryLoan = (item: Omit<InventoryLoan, 'id'>) => {
    const newItem: InventoryLoan = { ...item, id: 'loan-' + Date.now() };
    setInventoryLoans((prev) => {
      const next = [newItem, ...prev];
      localStorage.setItem('siakad_inventory_loans', JSON.stringify(next));
      return next;
    });
    saveDocument('inventory_loans', newItem.id, newItem).catch(err => console.error(err));
  };

  const handleUpdateInventoryLoan = (item: InventoryLoan) => {
    setInventoryLoans((prev) => {
      const next = prev.map((l) => (l.id === item.id ? item : l));
      localStorage.setItem('siakad_inventory_loans', JSON.stringify(next));
      return next;
    });
    saveDocument('inventory_loans', item.id, item).catch(err => console.error(err));
  };

  const handleDeleteInventoryLoan = (id: string) => {
    setInventoryLoans((prev) => {
      const next = prev.filter((l) => l.id !== id);
      localStorage.setItem('siakad_inventory_loans', JSON.stringify(next));
      return next;
    });
    deleteDocument('inventory_loans', id).catch(err => console.error(err));
  };

  const handleAddBosBopReport = (item: Omit<BosBopReport, 'id'>) => {
    const newItem: BosBopReport = { ...item, id: 'bos-' + Date.now() };
    setBosBopReports((prev) => {
      const next = [newItem, ...prev];
      safeLocalStorageSet('siakad_bos_bop_reports', JSON.stringify(next));
      return next;
    });
    saveDocument('bos_bop_reports', newItem.id, newItem).catch(err => console.error(err));
  };

  const handleUpdateBosBopReport = (item: BosBopReport) => {
    setBosBopReports((prev) => {
      const next = prev.map((r) => (r.id === item.id ? item : r));
      safeLocalStorageSet('siakad_bos_bop_reports', JSON.stringify(next));
      return next;
    });
    saveDocument('bos_bop_reports', item.id, item).catch(err => console.error(err));
  };

  const handleDeleteBosBopReport = (id: string) => {
    setBosBopReports((prev) => {
      const next = prev.filter((i) => i.id !== id);
      safeLocalStorageSet('siakad_bos_bop_reports', JSON.stringify(next));
      return next;
    });
    deleteDocument('bos_bop_reports', id).catch(err => console.error(err));
  };

  const handleAddDigitalBook = (book: Omit<DigitalBook, 'id'>) => {
    const newBook: DigitalBook = { ...book, id: 'book-' + Date.now() };
    setDigitalBooks((prev) => {
      const next = [newBook, ...prev];
      safeLocalStorageSet('siakad_library_books', JSON.stringify(next));
      return next;
    });
    saveDocument('library_books', newBook.id, newBook).catch(err => console.error(err));
  };

  const handleUpdateDigitalBook = (book: DigitalBook) => {
    setDigitalBooks((prev) => {
      const next = prev.map((b) => (b.id === book.id ? book : b));
      safeLocalStorageSet('siakad_library_books', JSON.stringify(next));
      return next;
    });
    saveDocument('library_books', book.id, book).catch(err => console.error(err));
  };

  const handleDeleteDigitalBook = (id: string) => {
    setDigitalBooks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      safeLocalStorageSet('siakad_library_books', JSON.stringify(next));
      return next;
    });
    deleteDocument('library_books', id).catch(err => console.error(err));
  };

  const handleAddLibraryBookLoan = (loan: Omit<LibraryBookLoan, 'id'>) => {
    const newLoan: LibraryBookLoan = { ...loan, id: 'bload-' + Date.now() };
    setLibraryBookLoans((prev) => {
      const next = [newLoan, ...prev];
      safeLocalStorageSet('siakad_library_book_loans', JSON.stringify(next));
      return next;
    });
    saveDocument('library_book_loans', newLoan.id, newLoan).catch(err => console.error(err));
  };

  const handleUpdateLibraryBookLoan = (loan: LibraryBookLoan) => {
    setLibraryBookLoans((prev) => {
      const next = prev.map((l) => (l.id === loan.id ? loan : l));
      safeLocalStorageSet('siakad_library_book_loans', JSON.stringify(next));
      return next;
    });
    saveDocument('library_book_loans', loan.id, loan).catch(err => console.error(err));
  };

  const handleDeleteLibraryBookLoan = (id: string) => {
    setLibraryBookLoans((prev) => {
      const next = prev.filter((l) => l.id !== id);
      safeLocalStorageSet('siakad_library_book_loans', JSON.stringify(next));
      return next;
    });
    deleteDocument('library_book_loans', id).catch(err => console.error(err));
  };

  const genUniqueId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const handleRegisterUser = async (regData: Omit<PendingRegistration, 'id' | 'createdAt'>): Promise<void> => {
    // Prevent unauthenticated Privilege Escalation via Termux/curl payloads
    if (regData.role === ('admin' as any)) {
      throw new Error('Pendaftaran mandiri sebagai Administrator ditolak oleh sistem keamanan (Zero-Trust Security).');
    }

    // Sanitize & clamp user inputs to match firestore.rules / firebase-blueprint.json limits
    const sanitizedRegData: Omit<PendingRegistration, 'id' | 'createdAt'> = {
      ...regData,
      name: sanitizeSecurityInput(regData.name || '').slice(0, 150),
      phone: regData.phone ? sanitizeSecurityInput(regData.phone).slice(0, 30) : undefined,
      email: regData.email ? sanitizeSecurityInput(regData.email).slice(0, 100) : undefined,
      nipOrNisnOrNik: regData.nipOrNisnOrNik ? sanitizeSecurityInput(regData.nipOrNisnOrNik).slice(0, 50) : undefined,
      studentNisnOrName: regData.studentNisnOrName ? sanitizeSecurityInput(regData.studentNisnOrName).slice(0, 150) : undefined,
      address: regData.address ? sanitizeSecurityInput(regData.address).slice(0, 300) : undefined,
      classId: regData.classId ? sanitizeSecurityInput(regData.classId).slice(0, 128) : undefined,
      password: regData.password ? regData.password.slice(0, 150) : undefined,
    };

    // Fetch fresh authoritative records from Supabase before validating duplicates so deleted accounts never block re-registration due to stale browser cache
    let liveStudents = students;
    let liveTeachers = teachers;
    let livePending = pendingRegistrations;
    if (getActiveDbBackend() === 'supabase' && isSupabaseConfigured()) {
      try {
        const [srvStudents, srvTeachers, srvPending] = await Promise.all([
          getCollectionDocs<Student>('students'),
          getCollectionDocs<Teacher>('teachers'),
          getCollectionDocs<PendingRegistration>('pending_registrations'),
        ]);
        liveStudents = deduplicateStudents(srvStudents).uniqueStudents;
        liveTeachers = srvTeachers;
        livePending = srvPending.filter(
          (item) => item && item.id && item.id !== 'test-diagnostics' && !(item as any).test && item.role
        );
        clearDeletedIds('students');
        clearDeletedIds('pending_registrations');
        setStudents(liveStudents);
        setTeachers(liveTeachers);
        setPendingRegistrations(livePending);
        safeLocalStorageSet('siakad_students', JSON.stringify(liveStudents));
        safeLocalStorageSet('siakad_teachers', JSON.stringify(liveTeachers));
        safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(livePending));
      } catch (syncErr) {
        console.warn('Notice refreshing server data before registration validation:', syncErr);
      }
    }

    // Check duplicate Phone Number across active students, teachers, and unverified pending registrations
    if (sanitizedRegData.phone && sanitizedRegData.phone.trim()) {
      const inputPhone = sanitizedRegData.phone.trim();
      const phoneExistsStudent = liveStudents.some((s) => (s.phone && s.phone.trim() === inputPhone) || (s.parentPhone && s.parentPhone.trim() === inputPhone));
      const phoneExistsTeacher = liveTeachers.some((t) => (t as any).phone && (t as any).phone.trim() === inputPhone);
      const phoneExistsPending = livePending.some((p) => p.phone && p.phone.trim() === inputPhone && p.status !== 'ditolak');
      if (phoneExistsStudent || phoneExistsTeacher || phoneExistsPending) {
        throw new Error('Nomor Telepon sudah terdaftar. Silakan gunakan nomor telepon lain.');
      }
    }

    // Check duplicate NISN (Only for role 'siswa')
    if (sanitizedRegData.role === 'siswa') {
      const nisnToCheck = sanitizedRegData.nipOrNisnOrNik?.trim();
      if (nisnToCheck) {
        const nisnExistsStudent = liveStudents.some((s) => s.nisn && s.nisn.trim() === nisnToCheck);
        if (nisnExistsStudent) {
          throw new Error(`NISN ${nisnToCheck} sudah terdaftar sebagai Siswa aktif.`);
        }
        const nisnExistsPending = livePending.some((p) => p.role === 'siswa' && p.nipOrNisnOrNik && p.nipOrNisnOrNik.trim() === nisnToCheck && p.status !== 'ditolak');
        if (nisnExistsPending) {
          throw new Error(`NISN ${nisnToCheck} sudah diajukan dan sedang menunggu verifikasi Admin.`);
        }
      }
    }

    // Check duplicate NIP for Guru
    if (sanitizedRegData.role === 'guru') {
      const nipToCheck = sanitizedRegData.nipOrNisnOrNik?.trim();
      if (nipToCheck) {
        const nipExistsTeacher = liveTeachers.some((t) => t.nip && t.nip.trim() === nipToCheck);
        if (nipExistsTeacher) {
          throw new Error(`NIP ${nipToCheck} sudah terdaftar sebagai Tenaga Pendidik aktif.`);
        }
        const nipExistsPending = livePending.some((p) => (p.role === 'guru' || p.role === 'pelatih') && p.nipOrNisnOrNik && p.nipOrNisnOrNik.trim() === nipToCheck && p.status !== 'ditolak');
        if (nipExistsPending) {
          throw new Error(`NIP ${nipToCheck} sudah diajukan dan sedang menunggu verifikasi Admin.`);
        }
      }
    }

    const newReg: PendingRegistration = {
      ...sanitizedRegData,
      id: genUniqueId('reg'),
      createdAt: new Date().toLocaleDateString('id-ID'),
      status: 'menunggu'
    };

    try {
      // Save to Firestore FIRST before confirming success or keeping in pendingRegistrations
      await saveDocument('pending_registrations', newReg.id, newReg);
      setPendingRegistrations((prev) => {
        const next = [newReg, ...prev.filter((i) => i.id !== newReg.id)];
        safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(next));
        return next;
      });
      window.dispatchEvent(new CustomEvent('siakad_registration_created', { detail: newReg }));
    } catch (err) {
      console.error("Error saving pending registration:", err);
      throw err;
    }
  };

  const handleRefreshRegistrations = async (): Promise<number> => {
    try {
      clearDeletedIds('pending_registrations');
      const allDocs = await getCollectionDocs<PendingRegistration>('pending_registrations');
      const items = allDocs.filter((data) => data && data.role && (data.name || data.nipOrNisnOrNik || data.phone));
      items.sort((a, b) => (b.id || '').localeCompare(a.id || ''));
      setPendingRegistrations(items);
      safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(items));
      return items.length;
    } catch (e) {
      console.warn("Error refreshing pending registrations:", e);
      throw e;
    }
  };

  const handleApproveRegistration = async (id: string): Promise<void> => {
    const reg = pendingRegistrations.find((r) => r.id === id);
    if (!reg) {
      throw new Error('Data pendaftaran tidak ditemukan atau sudah diproses.');
    }

    if (reg.role === 'guru') {
      const newTeacher: Teacher = {
        id: genUniqueId('teacher'),
        name: (reg.name || 'Guru Baru').trim().slice(0, 150),
        nip: (reg.nipOrNisnOrNik || '').trim().slice(0, 50),
        email: (reg.email || '').trim().slice(0, 100),
        role: 'guru',
        roles: ['guru'],
        password: (reg.password || 'guru123').slice(0, 150)
      };
      await saveDocument('teachers', newTeacher.id, newTeacher);
      setTeachers((prev) => {
        const next = [...prev.filter((i) => i.id !== newTeacher.id && (!newTeacher.nip || i.nip !== newTeacher.nip)), newTeacher];
        safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
        return next;
      });
    } else if (reg.role === 'pelatih') {
      const newTeacher: Teacher = {
        id: genUniqueId('teacher'),
        name: (reg.name || 'Pelatih Baru').trim().slice(0, 150),
        nip: (reg.nipOrNisnOrNik || reg.phone || '').trim().slice(0, 50),
        email: (reg.email || '').trim().slice(0, 100),
        role: 'pelatih',
        roles: ['pelatih'],
        password: (reg.password || 'pelatih123').slice(0, 150),
        ekskulId: (reg.studentNisnOrName || '').trim().slice(0, 150)
      };
      await saveDocument('teachers', newTeacher.id, newTeacher);
      setTeachers((prev) => {
        const next = [...prev.filter((i) => i.id !== newTeacher.id && (!newTeacher.nip || i.nip !== newTeacher.nip)), newTeacher];
        safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
        return next;
      });
    } else if (reg.role === 'siswa') {
      const { classId: resolvedClassId, createdClass } = normalizeClassId(reg.classId || '', classes);
      if (createdClass && !classes.some((c) => c.id === createdClass.id)) {
        await saveDocument('classes', createdClass.id, createdClass);
        setClasses((prev) => {
          const next = [...prev.filter((i) => i.id !== createdClass.id), createdClass];
          safeLocalStorageSet('siakad_classes', JSON.stringify(next));
          return next;
        });
      }
      const newStudent: Student = {
        id: genUniqueId('student'),
        name: (reg.name || 'Siswa Baru').trim().slice(0, 150),
        nisn: (reg.nipOrNisnOrNik || '').trim().slice(0, 30),
        classId: (resolvedClassId || classes[0]?.id || 'Kelas VII-A').slice(0, 128),
        gender: reg.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
        address: (reg.address || '').trim().slice(0, 300),
        phone: (reg.phone || '').trim().slice(0, 30),
        parentName: '',
        parentNik: '',
        parentPhone: '',
        parentEmail: '',
        avatarUrl: '',
        password: (reg.password || 'siswa123').slice(0, 150)
      };
      await saveDocument('students', newStudent.id, newStudent);
      setStudents((prev) => {
        const next = [...prev.filter((i) => i.id !== newStudent.id && (!newStudent.nisn || i.nisn !== newStudent.nisn)), newStudent];
        safeLocalStorageSet('siakad_students', JSON.stringify(next));
        return next;
      });
    } else if (reg.role === 'orang_tua') {
      const rawRef = (reg.studentNisnOrName || '').trim();
      const matchKey = rawRef.toLowerCase();
      const matchedStudent = students.find((s) =>
        (s.nisn && s.nisn.trim() === rawRef) ||
        s.name.toLowerCase().trim() === matchKey ||
        s.id === rawRef
      );

      if (!matchedStudent) {
        throw new Error(
          `Akun siswa dengan NISN/Nama "${rawRef || '-'}" belum aktif di Data Siswa. Silakan setujui pendaftaran Siswa tersebut terlebih dahulu, atau gunakan tombol "Setujui Semua Pendaftar" agar diproses berurutan.`
        );
      }

      const updatedStudent: Student = {
        ...matchedStudent,
        classId: (matchedStudent.classId || classes[0]?.id || 'Kelas VII-A').slice(0, 128),
        gender: matchedStudent.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
        parentName: (reg.name || '').trim().slice(0, 150),
        parentNik: (reg.nipOrNisnOrNik || '').trim().slice(0, 50),
        parentPhone: (reg.phone || '').trim().slice(0, 30),
        parentEmail: (reg.email || '').trim().slice(0, 100),
        parentPassword: (reg.password || 'ortu123').slice(0, 150)
      };
      await saveDocument('students', updatedStudent.id, updatedStudent);
      setStudents((prev) => {
        const next = prev.map((i) => (i.id === updatedStudent.id ? { ...i, ...updatedStudent } : i));
        safeLocalStorageSet('siakad_students', JSON.stringify(next));
        return next;
      });
    }

    // Only delete from pending_registrations AFTER target collection write succeeds
    trackDeletedId('pending_registrations', id);
    await deleteDocument('pending_registrations', id);
    setPendingRegistrations((prev) => {
      const next = prev.filter((r) => r.id !== id);
      safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(next));
      return next;
    });
  };

  const handleRejectRegistration = async (id: string): Promise<void> => {
    if (!id) return;
    trackDeletedId('pending_registrations', id);
    await deleteDocument('pending_registrations', id);
    setPendingRegistrations((prev) => {
      const next = prev.filter((r) => r.id !== id);
      safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(next));
      return next;
    });
  };

  const handleClearAllPendingRegistrations = async () => {
    const serverDocs = await getCollectionDocs<PendingRegistration>('pending_registrations');
    const serverIds = serverDocs.map((d) => d.id).filter(Boolean);
    const localIds = pendingRegistrations.map((r) => r.id).filter(Boolean);
    const allIds = Array.from(new Set([...serverIds, ...localIds]));

    if (allIds.length > 0) {
      allIds.forEach((id) => trackDeletedId('pending_registrations', id));
      await deleteDocumentsBatch('pending_registrations', allIds);
    }
    setPendingRegistrations([]);
    safeLocalStorageSet('siakad_pending_registrations', '[]');
    safeLocalStorageSet('siakad_col_initialized_pending_registrations', 'true');
  };

  const handleApproveAllRegistrations = async (): Promise<{ approvedCount: number; skippedParents: number }> => {
    if (pendingRegistrations.length === 0) {
      return { approvedCount: 0, skippedParents: 0 };
    }

    const queue = [...pendingRegistrations];
    const classesToAdd: SchoolClass[] = [];
    const teachersToAdd: Teacher[] = [];
    const studentsToAdd: Student[] = [];
    const parentsToUpdateMap = new Map<string, Student>();
    const approvedRegIds: string[] = [];
    const batchStamp = Date.now();
    let skippedParents = 0;

    // Step 1: Process non-parent registrations (guru, pelatih, siswa) first
    queue.forEach((reg, index) => {
      if (reg.role === 'orang_tua') return;
      const suffix = `${batchStamp}-${index}-${Math.random().toString(36).slice(2, 5)}`;

      if (reg.role === 'guru') {
        teachersToAdd.push({
          id: 'teacher-' + suffix,
          name: (reg.name || 'Guru Baru').trim().slice(0, 150),
          nip: (reg.nipOrNisnOrNik || '').trim().slice(0, 50),
          email: (reg.email || '').trim().slice(0, 100),
          role: 'guru',
          roles: ['guru'],
          password: (reg.password || 'guru123').slice(0, 150)
        });
        approvedRegIds.push(reg.id);
      } else if (reg.role === 'pelatih') {
        teachersToAdd.push({
          id: 'teacher-' + suffix,
          name: (reg.name || 'Pelatih Baru').trim().slice(0, 150),
          nip: (reg.nipOrNisnOrNik || reg.phone || '').trim().slice(0, 50),
          email: (reg.email || '').trim().slice(0, 100),
          role: 'pelatih',
          roles: ['pelatih'],
          password: (reg.password || 'pelatih123').slice(0, 150),
          ekskulId: (reg.studentNisnOrName || '').trim().slice(0, 150)
        });
        approvedRegIds.push(reg.id);
      } else if (reg.role === 'siswa') {
        const knownClasses = [...classes, ...classesToAdd];
        const { classId: resolvedClassId, createdClass } = normalizeClassId(reg.classId || '', knownClasses);
        if (createdClass && !knownClasses.some((c) => c.id === createdClass.id)) {
          classesToAdd.push(createdClass);
        }
        studentsToAdd.push({
          id: 'student-' + suffix,
          name: (reg.name || 'Siswa Baru').trim().slice(0, 150),
          nisn: (reg.nipOrNisnOrNik || '').trim().slice(0, 30),
          classId: (resolvedClassId || classes[0]?.id || 'Kelas VII-A').slice(0, 128),
          gender: reg.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
          address: (reg.address || '').trim().slice(0, 300),
          phone: (reg.phone || '').trim().slice(0, 30),
          parentName: '',
          parentNik: '',
          parentPhone: '',
          parentEmail: '',
          avatarUrl: '',
          password: (reg.password || 'siswa123').slice(0, 150)
        });
        approvedRegIds.push(reg.id);
      }
    });

    // Step 2: Process orang_tua registrations against BOTH existing students AND newly approved students in this batch
    queue.forEach((reg) => {
      if (reg.role !== 'orang_tua') return;
      const rawRef = (reg.studentNisnOrName || '').trim();
      const matchKey = rawRef.toLowerCase();

      const matchInNew = studentsToAdd.find((s) =>
        (s.nisn && s.nisn.trim() === rawRef) ||
        s.name.toLowerCase().trim() === matchKey ||
        s.id === rawRef
      );

      if (matchInNew) {
        matchInNew.parentName = (reg.name || '').trim().slice(0, 150);
        matchInNew.parentNik = (reg.nipOrNisnOrNik || '').trim().slice(0, 50);
        matchInNew.parentPhone = (reg.phone || '').trim().slice(0, 30);
        matchInNew.parentEmail = (reg.email || '').trim().slice(0, 100);
        matchInNew.parentPassword = (reg.password || 'ortu123').slice(0, 150);
        approvedRegIds.push(reg.id);
        return;
      }

      const matchExisting = students.find((s) =>
        (s.nisn && s.nisn.trim() === rawRef) ||
        s.name.toLowerCase().trim() === matchKey ||
        s.id === rawRef
      );

      if (matchExisting) {
        parentsToUpdateMap.set(matchExisting.id, {
          ...matchExisting,
          classId: (matchExisting.classId || classes[0]?.id || 'Kelas VII-A').slice(0, 128),
          gender: matchExisting.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki',
          parentName: (reg.name || '').trim().slice(0, 150),
          parentNik: (reg.nipOrNisnOrNik || '').trim().slice(0, 50),
          parentPhone: (reg.phone || '').trim().slice(0, 30),
          parentEmail: (reg.email || '').trim().slice(0, 100),
          parentPassword: (reg.password || 'ortu123').slice(0, 150)
        });
        approvedRegIds.push(reg.id);
      } else {
        // Keep unmatched orang_tua in pending queue rather than deleting them silently!
        skippedParents += 1;
      }
    });

    // Step 3: Persist to Firestore FIRST; if any write fails, throw so pending_registrations is NOT deleted
    if (classesToAdd.length > 0) {
      await saveDocumentsBatch('classes', classesToAdd);
    }
    if (teachersToAdd.length > 0) {
      await saveDocumentsBatch('teachers', teachersToAdd);
    }
    const mergedStudentsToSave = [...studentsToAdd, ...Array.from(parentsToUpdateMap.values())];
    if (mergedStudentsToSave.length > 0) {
      await saveDocumentsBatch('students', mergedStudentsToSave);
    }

    // Step 4: Update local React states atomically
    if (classesToAdd.length > 0) {
      setClasses((prev) => {
        const addedIds = new Set(classesToAdd.map((c) => c.id));
        const next = [...prev.filter((c) => !addedIds.has(c.id)), ...classesToAdd];
        safeLocalStorageSet('siakad_classes', JSON.stringify(next));
        return next;
      });
    }
    if (teachersToAdd.length > 0) {
      setTeachers((prev) => {
        const addedIds = new Set(teachersToAdd.map((t) => t.id));
        const next = [...prev.filter((t) => !addedIds.has(t.id)), ...teachersToAdd];
        safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
        return next;
      });
    }
    if (mergedStudentsToSave.length > 0) {
      setStudents((prev) => {
        const savedMap = new Map(mergedStudentsToSave.map((s) => [s.id, s]));
        const updatedPrev = prev.map((s) => (savedMap.has(s.id) ? { ...s, ...savedMap.get(s.id)! } : s));
        const existingIdSet = new Set(prev.map((s) => s.id));
        const newlyAdded = mergedStudentsToSave.filter((s) => !existingIdSet.has(s.id));
        const next = [...updatedPrev, ...newlyAdded];
        safeLocalStorageSet('siakad_students', JSON.stringify(next));
        return next;
      });
    }

    // Step 5: Delete ONLY successfully processed pending_registrations
    if (approvedRegIds.length > 0) {
      const approvedSet = new Set(approvedRegIds);
      approvedRegIds.forEach((id) => trackDeletedId('pending_registrations', id));
      await deleteDocumentsBatch('pending_registrations', approvedRegIds);
      setPendingRegistrations((prev) => {
        const next = prev.filter((r) => !approvedSet.has(r.id));
        safeLocalStorageSet('siakad_pending_registrations', JSON.stringify(next));
        return next;
      });
    }

    return { approvedCount: approvedRegIds.length, skippedParents };
  };

  const handleDeleteTeacher = (id: string) => {
    setTeachers((prev) => {
      const next = prev.filter((i) => i.id !== id);
      safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
      return next;
    });
    deleteDocument('teachers', id)
      .catch((err) => console.error("Error deleting teacher:", err));
  };

  const handleAddClass = (c: SchoolClass) => {
    setClasses((prev) => {
      const next = [...prev.filter((i) => i.id !== c.id), c];
      safeLocalStorageSet('siakad_classes', JSON.stringify(next));
      return next;
    });
    saveDocument('classes', c.id, c)
      .catch((err) => console.error("Error adding class:", err));
  };

  const handleUpdateClass = (updatedClass: SchoolClass) => {
    const sanitizedClass: SchoolClass = {
      ...updatedClass,
      homeroomTeacherId: updatedClass.homeroomTeacherId || ''
    };
    setClasses((prev) => {
      const exists = prev.some((i) => i.id === sanitizedClass.id);
      const next = exists
        ? prev.map((i) => i.id === sanitizedClass.id ? { ...i, ...sanitizedClass } : i)
        : [...prev, sanitizedClass];
      safeLocalStorageSet('siakad_classes', JSON.stringify(next));
      return next;
    });
    saveDocument('classes', sanitizedClass.id, sanitizedClass)
      .catch((err) => console.error("Error updating class:", err));
  };

  const handleDeleteClass = (id: string) => {
    setClasses((prev) => {
      const next = prev.filter((i) => i.id !== id);
      safeLocalStorageSet('siakad_classes', JSON.stringify(next));
      return next;
    });
    deleteDocument('classes', id)
      .catch((err) => console.error("Error deleting class:", err));
  };

  const handleAddViolationType = (vt: ViolationType) => {
    setViolationTypes((prev) => {
      const next = [...prev.filter((i) => i.id !== vt.id), vt];
      localStorage.setItem('siakad_violation_types', JSON.stringify(next));
      return next;
    });
    saveDocument('violation_types', vt.id, vt)
      .catch((err) => console.error("Error adding violation type:", err));
  };

  const handleDeleteViolationType = (id: string) => {
    setViolationTypes((prev) => {
      const next = prev.filter((i) => i.id !== id);
      localStorage.setItem('siakad_violation_types', JSON.stringify(next));
      return next;
    });
    deleteDocument('violation_types', id)
      .catch((err) => console.error("Error deleting violation type:", err));
  };

  const handleAddStudentAchievement = (ach: Omit<StudentAchievement, 'id'>) => {
    const newAch: StudentAchievement = {
      ...ach,
      id: 'ach-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4)
    };
    setStudentAchievements((prev) => {
      const next = [newAch, ...prev];
      localStorage.setItem('siakad_student_achievements', JSON.stringify(next));
      return next;
    });
    saveDocument('student_achievements', newAch.id, newAch)
      .catch((err) => console.error("Error saving student achievement:", err));
  };

  const handleDeleteStudentAchievement = (id: string) => {
    setStudentAchievements((prev) => {
      const next = prev.filter((a) => a.id !== id);
      localStorage.setItem('siakad_student_achievements', JSON.stringify(next));
      return next;
    });
    deleteDocument('student_achievements', id)
      .catch((err) => console.error("Error deleting student achievement:", err));
  };

  // ECo-Tiket & Bank Sampah Handlers
  const handleAddEcoDeposit = async (dep: Omit<EcoWasteDeposit, 'id'>) => {
    const id = `dep-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const newDep: EcoWasteDeposit = { ...dep, id };
    untrackDeletedId('eco_deposits', id);
    setEcoDeposits(prev => {
      const updated = [newDep, ...prev];
      safeLocalStorageSet('siakad_eco_deposits', JSON.stringify(updated));
      return updated;
    });
    try {
      await saveDocument('eco_deposits', id, newDep);
    } catch (err) {
      console.error("Error saving eco deposit:", err);
    }
  };

  const handleUpdateEcoDepositStatus = async (id: string, status: 'Diverifikasi' | 'Menunggu' | 'Ditolak', approvedBy: string = 'Admin') => {
    let updatedTarget: EcoWasteDeposit | null = null;
    setEcoDeposits(prev => {
      const updated = prev.map(d => {
        if (d.id === id) {
          updatedTarget = { ...d, status, recordedBy: `${d.recordedBy || 'Siswa'} (Diverifikasi: ${approvedBy})` };
          return updatedTarget;
        }
        return d;
      });
      safeLocalStorageSet('siakad_eco_deposits', JSON.stringify(updated));
      return updated;
    });
    const fallbackTarget = updatedTarget || ecoDeposits.find(d => d.id === id);
    if (fallbackTarget) {
      const updatedDoc = { ...fallbackTarget, status, recordedBy: updatedTarget ? updatedTarget.recordedBy : `${fallbackTarget.recordedBy || 'Siswa'} (Diverifikasi: ${approvedBy})` };
      try {
        await saveDocument('eco_deposits', id, updatedDoc);
      } catch (err) {
        console.error("Error updating eco deposit status:", err);
      }
    }
  };

  const handleDeleteEcoDeposit = async (id: string) => {
    trackDeletedId('eco_deposits', id);
    setEcoDeposits(prev => {
      const updated = prev.filter(d => d.id !== id);
      safeLocalStorageSet('siakad_eco_deposits', JSON.stringify(updated));
      return updated;
    });
    try {
      await deleteDocument('eco_deposits', id);
    } catch (err) {
      console.error("Error deleting eco deposit:", err);
    }
  };

  const handleRedeemEcoReward = async (red: Omit<EcoRedemption, 'id'>) => {
    const id = `red-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const newRed: EcoRedemption = { ...red, id };
    untrackDeletedId('eco_redemptions', id);
    setEcoRedemptions(prev => {
      const updated = [newRed, ...prev];
      safeLocalStorageSet('siakad_eco_redemptions', JSON.stringify(updated));
      return updated;
    });
    if (red.rewardId) {
      setEcoRewards(prev => {
        const updated = prev.map(rew => rew.id === red.rewardId ? { ...rew, stock: Math.max(0, rew.stock - 1) } : rew);
        safeLocalStorageSet('siakad_eco_rewards', JSON.stringify(updated));
        return updated;
      });
      const targetRew = ecoRewards.find(r => r.id === red.rewardId);
      if (targetRew) {
        saveDocument('eco_rewards', red.rewardId, { ...targetRew, stock: Math.max(0, targetRew.stock - 1) }).catch(() => {});
      }
    }
    try {
      await saveDocument('eco_redemptions', id, newRed);
    } catch (err) {
      console.error("Error saving eco redemption:", err);
    }
  };

  const handleRedeemEcoViolations = async (pointsToRedeem: number, ecoPointsSpent: number) => {
    if (!activeUser?.id) return;
    const id = `red-v-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const newRed: EcoRedemption = {
      id,
      studentId: activeUser.id,
      studentName: activeUser.name,
      classId: activeUser.classId || '',
      type: 'tebus_pelanggaran',
      pointsSpent: ecoPointsSpent,
      violationPointsReduced: pointsToRedeem,
      date: new Date().toISOString().split('T')[0],
      status: 'Selesai',
      notes: `Penebusan ${pointsToRedeem} poin pelanggaran kedisiplinan menggunakan ${ecoPointsSpent} ECo-Points.`,
      approvedBy: 'Sistem Bank Sampah & Kedisiplinan'
    };
    untrackDeletedId('eco_redemptions', id);
    setEcoRedemptions(prev => {
      const updated = [newRed, ...prev];
      safeLocalStorageSet('siakad_eco_redemptions', JSON.stringify(updated));
      return updated;
    });
    saveDocument('eco_redemptions', id, newRed).catch(() => {});

    // Reduce points on existing student violation records
    let remainingToDeduct = pointsToRedeem;
    const studentVList = violations.filter(v => v.studentId === activeUser.id || (activeUser.nisn && v.studentId === activeUser.nisn));
    const updatedViolations = [...violations];

    for (const v of studentVList) {
      if (remainingToDeduct <= 0) break;
      const vIdx = updatedViolations.findIndex(item => item.id === v.id);
      if (vIdx === -1) continue;

      if (v.points <= remainingToDeduct) {
        remainingToDeduct -= v.points;
        updatedViolations.splice(vIdx, 1);
        trackDeletedId('violations', v.id);
        deleteDocument('violations', v.id).catch(() => {});
      } else {
        const newPts = v.points - remainingToDeduct;
        remainingToDeduct = 0;
        const modified = { ...v, points: newPts, notes: `${v.notes || ''} [Tebus Poin: -${pointsToRedeem} poin]` };
        updatedViolations[vIdx] = modified;
        saveDocument('violations', v.id, modified).catch(() => {});
      }
    }
    setViolations(updatedViolations);
    safeLocalStorageSet('siakad_violations', JSON.stringify(updatedViolations));
    window.dispatchEvent(new CustomEvent('siakad_violations_updated', { detail: { redeemed: true } }));
  };

  const handleAddEcoCategory = async (cat: Omit<EcoWasteCategory, 'id'>) => {
    const id = `eco-cat-${Date.now()}`;
    const newCat = { ...cat, id };
    untrackDeletedId('eco_categories', id);
    setEcoCategories(prev => {
      const updated = [...prev, newCat];
      safeLocalStorageSet('siakad_eco_categories', JSON.stringify(updated));
      return updated;
    });
    try {
      await saveDocument('eco_categories', id, newCat);
    } catch (err) {
      console.error("Error adding eco category:", err);
    }
  };

  const handleUpdateEcoCategory = async (cat: EcoWasteCategory) => {
    setEcoCategories(prev => {
      const updated = prev.map(c => c.id === cat.id ? cat : c);
      safeLocalStorageSet('siakad_eco_categories', JSON.stringify(updated));
      return updated;
    });
    try {
      await saveDocument('eco_categories', cat.id, cat);
    } catch (err) {
      console.error("Error updating eco category:", err);
    }
  };

  const handleDeleteEcoCategory = async (id: string) => {
    trackDeletedId('eco_categories', id);
    setEcoCategories(prev => {
      const updated = prev.filter(c => c.id !== id);
      safeLocalStorageSet('siakad_eco_categories', JSON.stringify(updated));
      return updated;
    });
    try {
      await deleteDocument('eco_categories', id);
    } catch (err) {
      console.error("Error deleting eco category:", err);
    }
  };

  const handleAddEcoReward = async (reward: Omit<EcoReward, 'id'>) => {
    const id = `eco-rew-${Date.now()}`;
    const newRew = { ...reward, id };
    untrackDeletedId('eco_rewards', id);
    setEcoRewards(prev => {
      const updated = [...prev, newRew];
      safeLocalStorageSet('siakad_eco_rewards', JSON.stringify(updated));
      return updated;
    });
    try {
      await saveDocument('eco_rewards', id, newRew);
    } catch (err) {
      console.error("Error adding eco reward:", err);
    }
  };

  const handleUpdateEcoReward = async (reward: EcoReward) => {
    setEcoRewards(prev => {
      const updated = prev.map(r => r.id === reward.id ? reward : r);
      safeLocalStorageSet('siakad_eco_rewards', JSON.stringify(updated));
      return updated;
    });
    try {
      await saveDocument('eco_rewards', reward.id, reward);
    } catch (err) {
      console.error("Error updating eco reward:", err);
    }
  };

  const handleDeleteEcoReward = async (id: string) => {
    trackDeletedId('eco_rewards', id);
    setEcoRewards(prev => {
      const updated = prev.filter(r => r.id !== id);
      safeLocalStorageSet('siakad_eco_rewards', JSON.stringify(updated));
      return updated;
    });
    try {
      await deleteDocument('eco_rewards', id);
    } catch (err) {
      console.error("Error deleting eco reward:", err);
    }
  };

  const handleUpdateEcoRedemptionStatus = async (id: string, status: 'Selesai' | 'Menunggu' | 'Ditolak', notes?: string) => {
    let updatedTarget: EcoRedemption | null = null;
    setEcoRedemptions(prev => {
      const updated = prev.map(r => {
        if (r.id === id) {
          updatedTarget = { ...r, status, notes: notes || r.notes };
          return updatedTarget;
        }
        return r;
      });
      safeLocalStorageSet('siakad_eco_redemptions', JSON.stringify(updated));
      return updated;
    });
    const target = updatedTarget || ecoRedemptions.find(r => r.id === id);
    if (target) {
      try {
        await saveDocument('eco_redemptions', id, { ...target, status, notes: notes || target.notes });
      } catch (err) {
        console.error("Error updating eco redemption:", err);
      }
    }
  };

  const handleDeleteEcoRedemption = async (id: string) => {
    trackDeletedId('eco_redemptions', id);
    setEcoRedemptions(prev => {
      const updated = prev.filter(r => r.id !== id);
      safeLocalStorageSet('siakad_eco_redemptions', JSON.stringify(updated));
      return updated;
    });
    try {
      await deleteDocument('eco_redemptions', id);
    } catch (err) {
      console.error("Error deleting eco redemption:", err);
    }
  };

  const handleUpdateEcoConfig = async (cfg: EcoConfig) => {
    setEcoConfig(cfg);
    safeLocalStorageSet('siakad_eco_config', JSON.stringify(cfg));
    saveDocument('eco_config', cfg.id || 'global_eco_config', cfg).catch(() => {});
  };

  // Student Permits Handlers (Toilet, Keluar Kelas, Pulang Cepat)
  const handleAddStudentPermit = async (permit: Omit<StudentPermitLog, 'id'>) => {
    const id = 'prm-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
    const newPermit: StudentPermitLog = {
      ...permit,
      id,
      createdAt: new Date().toISOString()
    };
    setStudentPermits(prev => {
      const next = [newPermit, ...prev];
      safeLocalStorageSet('siakad_student_permits', JSON.stringify(next));
      return next;
    });
    try {
      await saveDocument('student_permits', id, newPermit);
    } catch (err) {
      console.error('Error saving student permit:', err);
    }
  };

  const handleReturnStudentPermit = async (permitId: string, timeIn?: string, notes?: string) => {
    const returnTime = timeIn || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
    let updatedPermit: StudentPermitLog | null = null;
    setStudentPermits(prev => {
      const next = prev.map(p => {
        if (p.id === permitId) {
          let duration = 0;
          try {
            const [outH, outM] = p.timeOut.split(':').map(Number);
            const [inH, inM] = returnTime.split(':').map(Number);
            if (!isNaN(outH) && !isNaN(outM) && !isNaN(inH) && !isNaN(inM)) {
              duration = Math.max(1, (inH * 60 + inM) - (outH * 60 + outM));
            }
          } catch {
            duration = 5;
          }
          updatedPermit = {
            ...p,
            timeIn: returnTime,
            durationMinutes: duration,
            status: 'kembali' as const,
            notes: notes !== undefined ? notes : p.notes
          };
          return updatedPermit;
        }
        return p;
      });
      safeLocalStorageSet('siakad_student_permits', JSON.stringify(next));
      return next;
    });

    if (updatedPermit) {
      try {
        await saveDocument('student_permits', permitId, updatedPermit);
      } catch (err) {
        console.error('Error updating returned student permit:', err);
      }
    }
  };

  const handleDeleteStudentPermit = async (permitId: string) => {
    setStudentPermits(prev => {
      const next = prev.filter(p => p.id !== permitId);
      safeLocalStorageSet('siakad_student_permits', JSON.stringify(next));
      return next;
    });
    try {
      await deleteDocument('student_permits', permitId);
    } catch (err) {
      console.error('Error deleting student permit:', err);
    }
  };

  // Database Reset to fresh seed
  const handleResetDatabase = async () => {
    const collections = [
      'students', 'teachers', 'classes', 'violation_types', 'violations',
      'attendance', 'counselor_notes', 'homeroom_notes', 'parent_messages',
      'exam_schedules', 'exam_grades', 'student_submissions', 'question_banks',
      'absent_teachers', 'important_events', 'teaching_journals',
      'bimbingan_journals', 'bimbingan_schedules', 'pending_registrations',
      'student_achievements', 'elearning_materials', 'elearning_progress',
      'pemberkasan_schedules', 'nomor_surat', 'inventory_items', 'inventory_loans',
      'bos_bop_reports', 'eco_deposits', 'eco_redemptions', 'student_permits', 'alumni',
      'library_books', 'library_book_loans'
    ];
    await clearAllCollections(collections);

    const preservedAdmin =
      activeUser && (activeRole === 'admin' || activeUser.roles?.includes('admin'))
        ? [activeUser]
        : [DEFAULT_ADMIN_ACCOUNT];

    safeLocalStorageSet('siakad_students', JSON.stringify([]));
    safeLocalStorageSet('siakad_classes', JSON.stringify([]));
    safeLocalStorageSet('siakad_violations', JSON.stringify([]));
    safeLocalStorageSet('siakad_attendance', JSON.stringify([]));
    safeLocalStorageSet('siakad_counselor_notes', JSON.stringify([]));
    safeLocalStorageSet('siakad_homeroom_notes', JSON.stringify([]));
    safeLocalStorageSet('siakad_parent_messages', JSON.stringify([]));
    safeLocalStorageSet('siakad_exam_schedules', JSON.stringify([]));
    safeLocalStorageSet('siakad_exam_grades', JSON.stringify([]));
    safeLocalStorageSet('siakad_absent_teachers', JSON.stringify([]));
    safeLocalStorageSet('siakad_important_events', JSON.stringify([]));
    safeLocalStorageSet('siakad_student_achievements', JSON.stringify([]));
    safeLocalStorageSet('siakad_teaching_journals', JSON.stringify([]));
    safeLocalStorageSet('siakad_bimbingan_journals', JSON.stringify([]));
    safeLocalStorageSet('siakad_bimbingan_schedules', JSON.stringify([]));
    safeLocalStorageSet('siakad_pending_registrations', JSON.stringify([]));
    safeLocalStorageSet('siakad_alumni', JSON.stringify([]));
    safeLocalStorageSet('siakad_library_books', JSON.stringify([]));
    safeLocalStorageSet('siakad_library_book_loans', JSON.stringify([]));

    await syncTable('siakad_violation_types', INITIAL_VIOLATION_TYPES);
    await syncTable('siakad_teachers', preservedAdmin);
    handleUpdateHeadmasterName('Dra. Hj. Endah Purwani, M.M.');
  };

  // Database Clear (Kosongkan) - clears everything except Admin account
  const handleClearDatabase = async () => {
    const adminTeachers = teachers.filter(t => t.roles?.includes('admin') || t.role === 'admin');
    const finalAdminTeachers = adminTeachers.length > 0
      ? adminTeachers
      : (activeUser && (activeUser.role === 'admin' || activeUser.roles?.includes('admin'))
          ? [activeUser]
          : [DEFAULT_ADMIN_ACCOUNT]);

    const collections = [
      'students', 'teachers', 'classes', 'violation_types', 'violations',
      'attendance', 'counselor_notes', 'homeroom_notes', 'parent_messages',
      'exam_schedules', 'exam_grades', 'student_submissions', 'question_banks',
      'absent_teachers', 'important_events', 'teaching_journals',
      'bimbingan_journals', 'bimbingan_schedules', 'pending_registrations',
      'student_achievements', 'elearning_materials', 'elearning_progress',
      'pemberkasan_schedules', 'nomor_surat', 'inventory_items', 'inventory_loans',
      'bos_bop_reports', 'eco_deposits', 'eco_redemptions', 'student_permits', 'alumni',
      'library_books', 'library_book_loans'
    ];
    await clearAllCollections(collections);

    safeLocalStorageSet('siakad_students', JSON.stringify([]));
    safeLocalStorageSet('siakad_classes', JSON.stringify([]));
    safeLocalStorageSet('siakad_violations', JSON.stringify([]));
    safeLocalStorageSet('siakad_attendance', JSON.stringify([]));
    safeLocalStorageSet('siakad_counselor_notes', JSON.stringify([]));
    safeLocalStorageSet('siakad_homeroom_notes', JSON.stringify([]));
    safeLocalStorageSet('siakad_parent_messages', JSON.stringify([]));
    safeLocalStorageSet('siakad_exam_schedules', JSON.stringify([]));
    safeLocalStorageSet('siakad_exam_grades', JSON.stringify([]));
    safeLocalStorageSet('siakad_absent_teachers', JSON.stringify([]));
    safeLocalStorageSet('siakad_important_events', JSON.stringify([]));
    safeLocalStorageSet('siakad_teaching_journals', JSON.stringify([]));
    safeLocalStorageSet('siakad_bimbingan_journals', JSON.stringify([]));
    safeLocalStorageSet('siakad_bimbingan_schedules', JSON.stringify([]));
    safeLocalStorageSet('siakad_pending_registrations', JSON.stringify([]));
    safeLocalStorageSet('siakad_student_achievements', JSON.stringify([]));
    safeLocalStorageSet('siakad_alumni', JSON.stringify([]));
    safeLocalStorageSet('siakad_library_books', JSON.stringify([]));
    safeLocalStorageSet('siakad_library_book_loans', JSON.stringify([]));

    await syncTable('siakad_teachers', finalAdminTeachers);
    handleUpdateHeadmasterName('Dra. Hj. Endah Purwani, M.M.');

    if (activeUser && (activeUser.role === 'admin' || activeUser.roles?.includes('admin'))) {
      const freshAdmin = finalAdminTeachers.find(t => t.id === activeUser.id) || finalAdminTeachers[0];
      setActiveUser(freshAdmin);
      setActiveRole('admin');
    } else {
      handleLogout();
    }
  };

  // Logout
  const handleLogout = () => {
    setActiveRole(null);
    setActiveUser(null);
    setAdminTabOverride(null);
    safeLocalStorageSet('siakad_page_mode', 'landing');
  };

  // Instant Login Handler from selection
  const handleInstantLogin = (role: UserRole, userObj: any) => {
    setActiveRole(role);
    setActiveUser(userObj);
    setAdminTabOverride(null);
  };

  // List of login card templates for landing page
  const roleCardConfigs = [
    { role: 'admin', title: 'Administrator', desc: 'Kelola siswa, pendidik, kelas, bobot aturan pelanggaran, jadwal ujian CBT, & rekap sistem.', icon: Shield, color: 'hover:border-purple-400 bg-purple-50/50' },
    { role: 'guru', title: 'Guru / Pendidik', desc: 'Akses semua dashboard peran Anda: Guru Mapel, Wali Kelas, Guru BK, Guru Wali, & Guru Piket.', icon: BookOpen, color: 'hover:border-teal-400 bg-teal-50/50' },
    { role: 'pengawas', title: 'Pengawas Sekolah', desc: 'Tinjau dokumen bukti dukung EKKS, berikan evaluasi kinerja kepala sekolah, serta catatan umpan balik.', icon: ClipboardCheck, color: 'hover:border-sky-400 bg-sky-50/50' },
    { role: 'pelatih', title: 'Pelatih Ekskul', desc: 'Rekap kehadiran ekskul, buat jurnal kegiatan, unggah dokumentasi, dan input prestasi siswa.', icon: Award, color: 'hover:border-indigo-400 bg-indigo-50/50' },
    { role: 'siswa', title: 'Siswa', desc: 'Akses rapor presensi harian, jumlah poin kedisiplinan, catatan wali kelas & bimbingan BK.', icon: User, color: 'hover:border-amber-400 bg-amber-50/50' },
    { role: 'orang_tua', title: 'Orang Tua / Wali', desc: 'Pantau kepatuhan & kedisiplinan anak, setujui catatan sekolah, & kirim pesan koordinasi.', icon: Users, color: 'hover:border-orange-400 bg-orange-50/50' },
  ];

  if (isLoading) {
    const activeLogo = webHomeContent?.schoolLogo || '/logo.png';
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center gap-4 p-4">
        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-blue-500/20 animate-ping p-6" />
          <div className="w-24 h-24 bg-white rounded-2xl shadow-xl border border-slate-200/90 relative z-10 flex items-center justify-center overflow-hidden p-1.5 animate-bounce">
            {activeLogo ? (
              <img src={activeLogo} alt="Logo SMPN 50 Jakarta" className="w-full h-full object-contain" />
            ) : (
              <School className="w-12 h-12 text-blue-600" />
            )}
          </div>
        </div>
        <div className="text-center space-y-1.5">
          <h2 className="text-base font-black text-slate-800 tracking-tight uppercase">SMP NEGERI 50 JAKARTA</h2>
          <p className="text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-pulse" />
            <span>Memuat Portal Administrasi Terintegrasi...</span>
          </p>
        </div>
      </div>
    );
  }

  // Dynamic statistics calculations for Infographics (synced with SIAS database)
  const totalStudents = effectiveSchoolStats.totalStudents;
  const totalTeachers = effectiveSchoolStats.totalTeachers || teachers.length;
  const totalClasses = effectiveSchoolStats.totalClasses || classes.length;

  // Present rate
  const totalAttendanceRecords = attendance.length;
  const presentAttendanceRecords = attendance.filter(a => a.status === 'Hadir').length;
  const attendanceRate = totalAttendanceRecords > 0 
    ? parseFloat(((presentAttendanceRecords / totalAttendanceRecords) * 100).toFixed(1))
    : 96.4;

  // BK Cases solved
  const totalBKNotes = counselorNotes.length;
  const resolvedBKNotes = counselorNotes.filter(n => {
    const notesStr = n.notes ? n.notes.toLowerCase() : '';
    return notesStr.includes('selesai') || notesStr.includes('bina') || notesStr.includes('bimbingan') || notesStr.includes('baik') || (n as any).acknowledgedByParent;
  }).length;
  const bkResolutionRate = totalBKNotes > 0
    ? parseFloat(((resolvedBKNotes / totalBKNotes) * 100).toFixed(1))
    : 87.5;

  const disciplineRate = 98.2;

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-slate-50/80 text-slate-800 font-sans antialiased">
      <AnimatePresence mode="wait">
        {pageMode === 'landing' ? (
          /* PUBLIC SCHOOL WEBSITE LAYOUT (index.html) */
          <motion.div
            key="public-site"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 antialiased"
          >
            {/* Header / Navigation Bar */}
            <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 shadow-xs px-3 sm:px-6 md:px-8 2xl:px-12 py-2.5 sm:py-3.5">
              <div className="w-full max-w-7xl 2xl:max-w-[1720px] mx-auto flex flex-col md:flex-row items-center justify-between gap-2.5 md:gap-4">
                
                {/* Logo / Brand */}
                <button 
                  onClick={() => setPublicTab('beranda')}
                  className="flex items-center gap-2.5 sm:gap-3 hover:opacity-90 transition-opacity text-left cursor-pointer bg-transparent border-0 p-0"
                >
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white shadow-xs border border-slate-200/90 dark:border-slate-700 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={webHomeContent?.schoolLogo || '/logo.png'}
                      alt="Logo SMPN 50 Jakarta"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.src.endsWith('/logo.png')) {
                          target.src = '/logo.png';
                        }
                      }}
                    />
                  </div>
                  <div className="flex flex-col justify-center text-left">
                    <h1 className="text-xs md:text-sm font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none uppercase">SMP NEGERI 50 JAKARTA</h1>
                    <div className="mt-1">
                      <span className="text-[9px] bg-amber-400 text-slate-950 font-black px-1.5 py-0.5 rounded-md uppercase tracking-wider block w-max shadow-xs">
                        {webHomeContent?.headerMotto || 'Berpacu dalam Prestasi'}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Navigation Menu */}
                <nav className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 md:gap-2 w-full md:w-auto">
                  {[
                    { id: 'beranda', label: 'Beranda' },
                    { id: 'akademik', label: 'Kurikulum' },
                    { id: 'kesiswaan', label: 'Kesiswaan' },
                    { id: 'sarpras', label: 'Sarpras' },
                    { id: 'berita', label: 'Berita' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setPublicTab(tab.id as any)}
                      className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                        publicTab === tab.id 
                          ? 'bg-blue-900 text-white shadow-sm' 
                          : 'text-slate-600 dark:text-slate-300 hover:text-blue-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  
                  {/* Distinct button for Portal Login -> Navigates to login.html or returns to active dashboard */}
                  {activeRole && activeUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPageMode('portal');
                        safeLocalStorageSet('siakad_page_mode', 'portal');
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600 shadow-sm hover:scale-102 active:scale-98"
                      title="Kembali ke Dashboard Akun SIAS Anda"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Kembali ke Dashboard</span>
                    </button>
                  ) : (
                    <a
                      href="/login.html"
                      onClick={navigateToLoginPortal}
                      className="px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-400 shadow-sm hover:scale-102 active:scale-98"
                      title="Masuk ke Portal Sistem Integrasi Administrasi Siswa"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Portal SIAS</span>
                    </a>
                  )}

                  {/* Dark Mode Toggle Button */}
                  <button
                    onClick={() => setIsDarkMode(!isDarkMode)}
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 text-slate-600 dark:text-amber-400 transition-all cursor-pointer flex items-center justify-center shrink-0"
                    title={isDarkMode ? "Ganti ke Mode Terang (Light Mode)" : "Ganti ke Mode Gelap (Dark Mode)"}
                    aria-label="Toggle Dark Mode"
                  >
                    {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
                  </button>
                </nav>

              </div>
            </header>

            {/* Main Content Area */}
            <main className="w-full max-w-7xl 2xl:max-w-[1720px] mx-auto px-4 sm:px-6 md:px-8 2xl:px-12 py-6 md:py-8 flex-grow">
              <AnimatePresence mode="wait">
                <motion.div
                  key={publicTab}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                >
                  {publicTab === 'beranda' && (
                    <WebHome 
                      onNavigateToTab={(tab) => {
                        if (tab === 'portal') {
                          navigateToLoginPortal();
                        } else {
                          setPublicTab(tab as any);
                        }
                      }} 
                      totalStudents={effectiveSchoolStats.totalStudents} 
                      totalTeachers={effectiveSchoolStats.totalTeachers || teachers.length} 
                      studentStats={effectiveSchoolStats}
                      teachers={teachers}
                      syncedWebContent={webHomeContent}
                    />
                  )}
                  {publicTab === 'akademik' && <WebAkademik />}
                  {publicTab === 'kesiswaan' && <WebKesiswaan />}
                  {publicTab === 'sarpras' && <WebSarpras />}
                  {publicTab === 'berita' && <WebBerita />}
                  
                  {publicTab === 'portal' && (
                    <div className="text-center py-16 space-y-4 bg-white rounded-3xl border border-slate-100 shadow-sm p-8 max-w-xl mx-auto">
                      <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                        <School className="w-7 h-7" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-800">Menuju ke Portal Masuk SIAS</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Halaman login dan portal sistem administrasi terpadu SMPN 50 Jakarta berada di halaman login.html.
                      </p>
                      <a
                        href="/login.html"
                        onClick={navigateToLoginPortal}
                        className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition-all shadow-md cursor-pointer"
                      >
                        <User className="w-4 h-4" />
                        <span>Masuk Portal SIAS Sekarang &rarr;</span>
                      </a>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Public Footer */}
            <footer className="border-t border-slate-200/80 bg-white py-8 px-4 sm:px-6 md:px-8 2xl:px-12 mt-12 text-xs font-semibold text-slate-400 leading-normal">
              <div className="w-full max-w-7xl 2xl:max-w-[1720px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="text-center md:text-left space-y-1">
                  <p className="text-slate-700 font-bold text-sm">SMP Negeri 50 Jakarta</p>
                  <p>© 2026. Hak Cipta Dilindungi Undang-Undang.</p>
                </div>

                {/* Social Media Links */}
                <div className="flex items-center justify-center gap-3.5">
                  <a
                    href={webHomeContent?.instagram || "https://instagram.com/smpn50jakarta"}
                    target="_blank"
                    rel="noreferrer"
                    className="w-9 h-9 rounded-full bg-pink-50 text-pink-600 hover:bg-pink-100/80 flex items-center justify-center transition-all duration-200 border border-pink-100 hover:scale-110"
                    title="Instagram Resmi"
                  >
                    <Instagram className="w-4 h-4" />
                  </a>
                  <a
                    href={webHomeContent?.whatsapp?.startsWith('http') ? webHomeContent.whatsapp : `https://wa.me/${webHomeContent?.whatsapp?.replace(/[^0-9]/g, '') || '6281234567890'}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 hover:bg-emerald-100/80 flex items-center justify-center transition-all duration-200 border border-emerald-100 hover:scale-110"
                    title="WhatsApp Kontak"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                  <a
                    href={`mailto:${webHomeContent?.email || "smpn50jakarta@gmail.com"}`}
                    className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100/80 flex items-center justify-center transition-all duration-200 border border-blue-100 hover:scale-110"
                    title="Email Resmi"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                </div>

                <div className="flex flex-col md:items-end text-center md:text-right gap-1 font-bold text-slate-500">
                  <div className="flex items-center justify-center md:justify-end gap-2">
                    <span>NPSN: 20103599</span>
                    <span>&bull;</span>
                    <span>Jakarta Timur, Indonesia</span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">Basis Data Terintegrasi Terpadu SIAS</p>
                </div>
              </div>
            </footer>
          </motion.div>
        ) : !activeRole ? (
          /* PORTAL LOGIN SCREEN (login.html) */
          <motion.div
            key="portal-login-site"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 antialiased"
          >
            {/* Dedicated Top Navigation for Login Portal */}
            <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 shadow-xs px-3 sm:px-6 md:px-8 2xl:px-12 py-2.5 sm:py-3.5">
              <div className="w-full max-w-7xl 2xl:max-w-[1720px] mx-auto flex items-center justify-between gap-2 sm:gap-4">
                <a
                  href="/index.html"
                  onClick={(e) => navigateToLandingPage(e, 'beranda')}
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-slate-100 hover:bg-blue-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-blue-900 text-[11px] sm:text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-2xs min-w-0"
                  title="Kembali ke Halaman Beranda Utama Sekolah"
                >
                  <ChevronLeft className="w-4 h-4 text-blue-900 dark:text-blue-400 shrink-0" />
                  <span className="truncate">Kembali ke Beranda Sekolah</span>
                </a>

                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div className="hidden sm:flex items-center gap-2 text-right">
                    <span className="text-[10px] bg-blue-100 text-blue-800 font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                      PORTAL MASUK SIAS
                    </span>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase">SMPN 50 JAKARTA</span>
                  </div>

                  {/* Dark Mode Toggle Button */}
                  <button
                    onClick={() => setIsDarkMode(!isDarkMode)}
                    className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 text-slate-600 dark:text-amber-400 transition-all cursor-pointer flex items-center justify-center shrink-0"
                    title={isDarkMode ? "Ganti ke Mode Terang (Light Mode)" : "Ganti ke Mode Gelap (Dark Mode)"}
                    aria-label="Toggle Dark Mode"
                  >
                    {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
                  </button>
                </div>
              </div>
            </header>

            {/* Main Content Area for Login Portal */}
            <main className="w-full max-w-7xl 2xl:max-w-[1720px] mx-auto px-4 sm:px-6 md:px-8 2xl:px-12 py-6 md:py-8 flex-grow">
              <div className="space-y-8">
                      {/* School Hero Brand Header styled for SMPN 50 Jakarta */}
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className="bg-gradient-to-r from-blue-700 via-indigo-800 to-indigo-900 rounded-3xl p-6 md:p-8 text-white shadow-xl shadow-indigo-100 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden"
                      >
                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.08),transparent_50%)]" />
                        <div className="flex items-center gap-4 md:gap-5 relative z-10">
                          <div className="w-14 h-14 md:w-16 md:h-16 bg-white rounded-2xl flex items-center justify-center border border-white/40 shadow-md shrink-0 overflow-hidden">
                            <img
                              src={webHomeContent?.schoolLogo || '/logo.png'}
                              alt="Logo SMPN 50 Jakarta"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                const target = e.currentTarget;
                                if (!target.src.endsWith('/logo.png')) {
                                  target.src = '/logo.png';
                                }
                              }}
                            />
                          </div>
                          <div className="space-y-1.5 text-left">
                            <h1 className="text-xl md:text-2xl lg:text-3xl font-black tracking-tight leading-none">SMP NEGERI 50 JAKARTA</h1>
                            <div>
                              <span className="text-[10px] bg-amber-400 text-slate-950 font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider inline-block shadow-xs border border-amber-300">
                                {webHomeContent?.headerMotto || 'Berpacu dalam Prestasi'}
                              </span>
                            </div>
                            <p className="text-xs text-indigo-100/95 max-w-xl font-medium">
                              Mewujudkan Prestasi yang Unggul, Disiplin, dan Berkarakter. Selamat datang di Portal Basis Data Terpadu Sekolah.
                            </p>
                          </div>
                        </div>
                        <div className="hidden lg:flex flex-col items-end text-right text-xs text-indigo-200/90 font-mono relative z-10 border-l border-white/10 pl-6 space-y-1">
                          <p>Status Sinkronisasi: <span className="text-emerald-400 font-bold">Aktif &bull; Realtime</span></p>
                          <p>NPSN: <span className="text-white font-bold">20103599</span></p>
                          <p>Wilayah: <span className="text-white font-bold">Jakarta Timur</span></p>
                        </div>
                      </motion.div>

                      {/* SECTION 1: INFOGRAFIS UTAMA & INDIKATOR KINERJA SEKOLAH */}
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: 0.08, ease: 'easeOut' }}
                        className="space-y-4"
                      >
                        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2 text-left">
                          <TrendingUp className="w-4 h-4 text-indigo-600" />
                          <span>Info Grafis &amp; Statistik Real-time Sekolah</span>
                        </h2>

                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                          {/* 1. SISWA */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between space-y-2 hover:shadow-md transition-all text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Siswa Aktif</span>
                              <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                                <User className="w-4 h-4" />
                              </div>
                            </div>
                            <div>
                              <h3 className="text-2xl font-black text-slate-800">{totalStudents}</h3>
                              <p className="text-[10px] text-slate-400 mt-0.5">Siswa Terdaftar</p>
                            </div>
                          </div>

                          {/* 2. GURU */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between space-y-2 hover:shadow-md transition-all text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Guru &amp; Staff</span>
                              <div className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
                                <BookOpen className="w-4 h-4" />
                              </div>
                            </div>
                            <div>
                              <h3 className="text-2xl font-black text-slate-800">{totalTeachers}</h3>
                              <p className="text-[10px] text-slate-400 mt-0.5">Pendidik Kompeten</p>
                            </div>
                          </div>

                          {/* 3. KELAS */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between space-y-2 hover:shadow-md transition-all text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Rombel Kelas</span>
                              <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                                <GraduationCap className="w-4 h-4" />
                              </div>
                            </div>
                            <div>
                              <h3 className="text-2xl font-black text-slate-800">{totalClasses}</h3>
                              <p className="text-[10px] text-slate-400 mt-0.5">Ruang Belajar</p>
                            </div>
                          </div>

                          {/* 4. KEHADIRAN */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between space-y-2 hover:shadow-md transition-all text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Presensi Harian</span>
                              <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                                <CheckCircle2 className="w-4 h-4" />
                              </div>
                            </div>
                            <div>
                              <h3 className="text-2xl font-black text-emerald-600">{attendanceRate}%</h3>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-1">
                                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${attendanceRate}%` }} />
                              </div>
                            </div>
                          </div>

                          {/* 5. BK RESOLUTION */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between space-y-2 hover:shadow-md transition-all text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Pembinaan BK</span>
                              <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
                                <HeartHandshake className="w-4 h-4" />
                              </div>
                            </div>
                            <div>
                              <h3 className="text-2xl font-black text-rose-600">{bkResolutionRate}%</h3>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-1">
                                <div className="bg-rose-500 h-full rounded-full" style={{ width: `${bkResolutionRate}%` }} />
                              </div>
                            </div>
                          </div>

                          {/* 6. KEDISIPLINAN */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between space-y-2 hover:shadow-md transition-all text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Disiplin Siswa</span>
                              <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                                <Shield className="w-4 h-4" />
                              </div>
                            </div>
                            <div>
                              <h3 className="text-2xl font-black text-amber-600">{disciplineRate}%</h3>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mt-1">
                                <div className="bg-amber-500 h-full rounded-full" style={{ width: `${disciplineRate}%` }} />
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>

                      {/* SECTION 2: PERAN AKSES UTAMA */}
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, delay: 0.14, ease: 'easeOut' }}
                        className="space-y-4"
                      >
                        <div className="text-center md:text-left space-y-1">
                          <h2 className="text-lg font-bold text-slate-800 flex items-center justify-center md:justify-start gap-2">
                            <Users className="w-5 h-5 text-indigo-600" />
                            <span>Pilih Peran Untuk Masuk ke Portal</span>
                          </h2>
                          <p className="text-xs text-slate-500">
                            Silakan pilih akun / peran Anda untuk memunculkan formulir masuk secara aman.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {roleCardConfigs.map((config) => {
                            const Icon = config.icon;
                            return (
                              <button
                                key={config.title}
                                type="button"
                                onClick={() => {
                                  setLoginRole(config.role as any);
                                  setSelectedCardTitle(config.title);
                                  setLoginCode('');
                                  setLoginPassword('');
                                  setLoginError('');
                                  setIsLoginModalOpen(true);
                                }}
                                className="bg-white border border-slate-200/80 p-5 rounded-2xl text-left hover:border-indigo-500 hover:ring-2 hover:ring-indigo-100 transition-all flex flex-col justify-between h-[150px] shadow-xs cursor-pointer group hover:shadow-md w-full"
                              >
                                <div className="flex justify-between items-start w-full">
                                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                                    <Icon className="w-5 h-5" />
                                  </div>
                                  <span className="text-[10px] font-bold text-indigo-500 group-hover:translate-x-1 transition-transform flex items-center gap-0.5">
                                    Masuk &rarr;
                                  </span>
                                </div>
                                <div className="space-y-1">
                                  <h3 className="font-bold text-slate-800 text-sm leading-tight">{config.title}</h3>
                                  <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">{config.desc}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Registration Banner */}
                        <div className="bg-gradient-to-r from-slate-50 to-indigo-50/30 border border-slate-200/60 p-4.5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 mt-1">
                          <div className="flex items-center gap-3.5 text-left">
                            <div className="w-10 h-10 bg-indigo-100 text-indigo-700 rounded-xl flex items-center justify-center shrink-0 shadow-xs">
                              <UserPlus className="w-5 h-5 text-indigo-600" />
                            </div>
                            <div className="space-y-0.5 text-left">
                              <h4 className="text-xs font-bold text-slate-800">Belum Memiliki Akun SIAS?</h4>
                              <p className="text-[10px] text-slate-400 font-medium max-w-lg leading-relaxed">Daftarkan diri Anda secara mandiri sebagai Guru, Siswa, atau Orang Tua. Akun baru akan diaktifkan setelah divalidasi oleh Administrator.</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsRegisterModalOpen(true)}
                            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm shadow-indigo-100 cursor-pointer w-full sm:w-auto hover:scale-[1.02] active:scale-[0.98]"
                          >
                            Ajukan Pendaftaran Akun
                          </button>
                        </div>
                      </motion.div>

                      {/* SECTION 3: LOGIN FORM MODAL (POP UP FLOW) */}
                      <AnimatePresence>
                        {isLoginModalOpen && (
                          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                            {/* Glassmorphic overlay */}
                            <motion.div
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              onClick={() => setIsLoginModalOpen(false)}
                              className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
                            />

                            {/* Modal container */}
                            <motion.div
                              initial={{ scale: 0.95, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.95, opacity: 0 }}
                              className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl relative z-10 border border-slate-100"
                            >
                              {/* Header */}
                              <div className="bg-indigo-900 text-white p-5 relative">
                                <button
                                  type="button"
                                  onClick={() => setIsLoginModalOpen(false)}
                                  className="absolute right-4 top-4 text-white/75 hover:text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-colors cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                                <div className="space-y-1 text-left">
                                  <span className="text-[9px] bg-amber-400 text-slate-950 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">Keamanan Terenkripsi</span>
                                  <h3 className="text-lg font-black">{selectedCardTitle}</h3>
                                  <p className="text-xs text-indigo-200">Silakan lengkapi kredensial Anda di bawah ini.</p>
                                </div>
                              </div>

                              {/* Body */}
                              <div className="p-6 space-y-4">
                                {lockoutSeconds > 0 ? (
                                  <div className="bg-rose-50 text-rose-800 border-2 border-rose-300 p-4 rounded-xl text-xs font-semibold flex items-start gap-3 shadow-sm">
                                    <Shield className="w-5 h-5 text-rose-600 shrink-0 mt-0.5 animate-pulse" />
                                    <div className="space-y-1">
                                      <p className="font-bold text-rose-900">SISTEM TERKUNCI (ANTI-BRUTE FORCE)</p>
                                      <p>Terdeteksi aktivitas login berulang yang mencurigakan. Akses dibatasi sementara demi keamanan data sekolah.</p>
                                      <p className="text-[11px] font-mono text-rose-700 font-bold mt-1">Coba lagi dalam: {lockoutSeconds} detik</p>
                                    </div>
                                  </div>
                                ) : loginError ? (
                                  <div className="bg-rose-50 text-rose-800 border border-rose-200 p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 bg-rose-600 rounded-full animate-ping shrink-0" />
                                    <span>{loginError}</span>
                                  </div>
                                ) : null}

                                <form
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    if (isSubmittingLogin) return;
                                    setLoginError('');

                                    // Rate limit check
                                    const rateStatus = checkLoginRateLimit();
                                    if (rateStatus.isLocked) {
                                      setLockoutSeconds(rateStatus.remainingSeconds);
                                      setLoginError(`Sistem Terkunci Demi Keamanan! Coba lagi dalam ${rateStatus.remainingSeconds} detik.`);
                                      return;
                                    }

                                    const trimmedCode = sanitizeSecurityInput(loginCode);
                                    const trimmedPassword = sanitizeSecurityInput(loginPassword);

                                    if (!trimmedCode) {
                                      setLoginError('Silakan masukkan Kode Pengenal / ID Anda.');
                                      return;
                                    }
                                    if (!trimmedPassword) {
                                      setLoginError('Silakan masukkan Kata Sandi Anda.');
                                      return;
                                    }

                                    setIsSubmittingLogin(true);
                                    try {
                                      if (loginRole === 'admin' || loginRole === 'guru' || loginRole === 'wali_kelas' || loginRole === 'bk' || loginRole === 'piket' || loginRole === 'guru_wali' || loginRole === 'pengawas') {
                                        const match = teachers.find((t) => {
                                          const tNip = String(t.nip || '').trim();
                                          const isIdMatch = tNip === trimmedCode || (t.role === 'admin' && trimmedCode === 'admin');
                                          if (!isIdMatch) return false;

                                          const hasCustomPassword = Boolean(t.password && t.password.trim() !== '');
                                          if (hasCustomPassword) {
                                            return trimmedPassword === t.password!.trim();
                                          }

                                          const isDefaultAdmin = t.role === 'admin' && (trimmedPassword === 'admin123' || trimmedPassword === tNip);
                                          const isDefaultTeacher = t.role !== 'admin' && (trimmedPassword === 'guru123' || trimmedPassword === tNip);
                                          return isDefaultAdmin || isDefaultTeacher;
                                        });

                                        if (match) {
                                          const userRoles = match.roles && match.roles.length > 0 ? match.roles : [match.role];
                                          if (loginRole === 'pengawas' && !userRoles.includes('pengawas')) {
                                            setLoginError('Akun ini belum memiliki hak akses sebagai Pengawas Sekolah. Silakan hubungi Admin untuk mengaktifkan akses Pengawas.');
                                            return;
                                          }
                                          resetLoginRateLimit();
                                          setAdminTabOverride(null);
                                          let resolvedRole: UserRole = match.role || userRoles[0] || 'guru';
                                          if (loginRole === 'guru') {
                                            const teacherRole = userRoles.find(r => ['guru', 'wali_kelas', 'bk', 'piket', 'guru_wali'].includes(r));
                                            resolvedRole = (teacherRole || 'guru') as UserRole;
                                          } else {
                                            const canAccessSelected = userRoles.includes(loginRole as any);
                                            if (canAccessSelected) {
                                              resolvedRole = loginRole;
                                            }
                                          }
                                          setActiveRole(resolvedRole);
                                          setActiveUser(match);
                                          safeLocalStorageSet('siakad_active_role', resolvedRole);
                                          safeLocalStorageSet('siakad_active_user', JSON.stringify(match));
                                          setLoginCode('');
                                          setLoginPassword('');
                                          setIsLoginModalOpen(false);
                                        } else {
                                          const hasRequestedAdminInDb = teachers.some(
                                            (t) => t.nip === DEFAULT_ADMIN_ACCOUNT.nip || t.id === DEFAULT_ADMIN_ACCOUNT.id
                                          );
                                          if (
                                            !hasRequestedAdminInDb &&
                                            trimmedCode === DEFAULT_ADMIN_ACCOUNT.nip &&
                                            trimmedPassword === DEFAULT_ADMIN_ACCOUNT.password
                                          ) {
                                            resetLoginRateLimit();
                                            const targetRole =
                                              loginRole === 'admin' || (DEFAULT_ADMIN_ACCOUNT.roles || []).includes(loginRole as any)
                                                ? loginRole
                                                : 'admin';
                                            setTeachers((prev) => {
                                              const next = [...prev, DEFAULT_ADMIN_ACCOUNT];
                                              safeLocalStorageSet('siakad_teachers', JSON.stringify(next));
                                              return next;
                                            });
                                            saveDocument('teachers', DEFAULT_ADMIN_ACCOUNT.id, DEFAULT_ADMIN_ACCOUNT).catch(() => {});
                                            setActiveRole(targetRole);
                                            setActiveUser(DEFAULT_ADMIN_ACCOUNT);
                                            setLoginCode('');
                                            setLoginPassword('');
                                            setIsLoginModalOpen(false);
                                          } else if (
                                            teachers.length === 0 &&
                                            (trimmedCode === 'admin' || trimmedCode === '199504242023211018') &&
                                            trimmedPassword === 'sobari123'
                                          ) {
                                            resetLoginRateLimit();
                                            const sobariAdmin = {
                                              id: 't-sobari',
                                              name: 'Sobari, S.Pd.',
                                              nip: '199504242023211018',
                                              email: 'sobari@sekolah.sch.id',
                                              role: 'admin' as const,
                                              roles: ['admin' as const],
                                              password: 'sobari123'
                                            };
                                            setActiveRole('admin');
                                            setActiveUser(sobariAdmin);
                                            setLoginCode('');
                                            setLoginPassword('');
                                            setIsLoginModalOpen(false);
                                          } else {
                                            const fail = recordFailedLogin(trimmedCode);
                                            if (fail.isNowLocked) {
                                              setLockoutSeconds(fail.remainingSeconds);
                                              setLoginError(`Sistem Terkunci Demi Keamanan! Terdeteksi aktivitas berulang. Coba lagi dalam ${fail.remainingSeconds} detik.`);
                                            } else {
                                              setLoginError(`Kode Pengenal / NIP atau Kata Sandi salah. (Sisa kesempatan: ${fail.attemptsLeft}x).`);
                                            }
                                          }
                                        }
                                      } else if (loginRole === 'siswa') {
                                        let candidateStudents = students.filter((s) => String(s.nisn || '').trim() === trimmedCode);
                                        if (candidateStudents.length === 0) {
                                          candidateStudents = await queryDocumentsByField<Student>('students', 'nisn', trimmedCode).catch(() => []);
                                        }
                                        const match = candidateStudents.find((s) => String(s.nisn || '').trim() === trimmedCode && (
                                          (s.password && s.password.trim() !== '')
                                            ? trimmedPassword === s.password.trim()
                                            : (trimmedPassword === 'siswa123' || trimmedPassword === s.nisn)
                                        ));
                                        if (match) {
                                          resetLoginRateLimit();
                                          setActiveRole('siswa');
                                          setActiveUser(match);
                                          setLoginCode('');
                                          setLoginPassword('');
                                          setIsLoginModalOpen(false);
                                        } else {
                                          const fail = recordFailedLogin(trimmedCode);
                                          if (fail.isNowLocked) {
                                            setLockoutSeconds(fail.remainingSeconds);
                                            setLoginError(`Sistem Terkunci Demi Keamanan! Coba lagi dalam ${fail.remainingSeconds} detik.`);
                                          } else {
                                            setLoginError(`NISN atau Kata Sandi salah. (Sisa kesempatan: ${fail.attemptsLeft}x).`);
                                          }
                                        }
                                      } else if (loginRole === 'orang_tua') {
                                        let candidateStudents = students.filter((s) => String(s.parentPhone || '').trim() === trimmedCode);
                                        if (candidateStudents.length === 0) {
                                          candidateStudents = await queryDocumentsByField<Student>('students', 'parentPhone', trimmedCode).catch(() => []);
                                        }
                                        const match = candidateStudents.find((s) => String(s.parentPhone || '').trim() === trimmedCode && (
                                          (s.parentPassword && s.parentPassword.trim() !== '')
                                            ? trimmedPassword === s.parentPassword.trim()
                                            : (trimmedPassword === 'ortu123' || trimmedPassword === s.parentPhone)
                                        ));
                                        if (match) {
                                          resetLoginRateLimit();
                                          setActiveRole('orang_tua');
                                          setActiveUser(match);
                                          setLoginCode('');
                                          setLoginPassword('');
                                          setIsLoginModalOpen(false);
                                        } else {
                                          const fail = recordFailedLogin(trimmedCode);
                                          if (fail.isNowLocked) {
                                            setLockoutSeconds(fail.remainingSeconds);
                                            setLoginError(`Sistem Terkunci Demi Keamanan! Coba lagi dalam ${fail.remainingSeconds} detik.`);
                                          } else {
                                            setLoginError(`Nomor HP Orang Tua atau Kata Sandi salah. (Sisa kesempatan: ${fail.attemptsLeft}x).`);
                                          }
                                        }
                                      } else if (loginRole === 'pelatih') {
                                        const match = teachers.find((t) => (t.role === 'pelatih' || t.roles?.includes('pelatih')) && t.nip === trimmedCode && (
                                          (t.password && t.password.trim() !== '')
                                            ? trimmedPassword === t.password.trim()
                                            : (trimmedPassword === 'pelatih123' || trimmedPassword === t.nip)
                                        ));
                                        if (match) {
                                          resetLoginRateLimit();
                                          setActiveRole('pelatih');
                                          setActiveUser(match);
                                          setLoginCode('');
                                          setLoginPassword('');
                                          setIsLoginModalOpen(false);
                                        } else {
                                          const fail = recordFailedLogin(trimmedCode);
                                          if (fail.isNowLocked) {
                                            setLockoutSeconds(fail.remainingSeconds);
                                            setLoginError(`Sistem Terkunci Demi Keamanan! Coba lagi dalam ${fail.remainingSeconds} detik.`);
                                          } else {
                                            setLoginError(`Nomor HP Pelatih atau Kata Sandi salah. (Sisa kesempatan: ${fail.attemptsLeft}x).`);
                                          }
                                        }
                                      }
                                    } finally {
                                      setIsSubmittingLogin(false);
                                    }
                                  }}
                                  className="space-y-4 text-xs text-left"
                                >
                                  <div className="space-y-1.5">
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                                      {loginRole === 'siswa' ? 'NISN SISWA (10 DIGIT)' : loginRole === 'orang_tua' ? 'NOMOR HP ORANG TUA' : loginRole === 'pelatih' ? 'NOMOR HP PELATIH' : loginRole === 'pengawas' ? 'NIP / ID PENGAWAS' : 'NIP / ID PEGAWAI'}
                                    </label>
                                    <input
                                      type="text"
                                      value={loginCode}
                                      disabled={lockoutSeconds > 0 || isSubmittingLogin}
                                      onChange={(e) => setLoginCode(e.target.value)}
                                      placeholder={
                                        loginRole === 'siswa' ? 'Masukkan 10 digit NISN' : loginRole === 'orang_tua' ? 'Masukkan Nomor HP Orang Tua' : loginRole === 'pelatih' ? 'Masukkan Nomor HP Pelatih' : loginRole === 'pengawas' ? 'Masukkan NIP / ID Pengawas' : 'Masukkan NIP Pegawai'
                                      }
                                      className="w-full text-sm bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-600/25 focus:border-indigo-600 focus:bg-white transition-all font-mono disabled:opacity-50 disabled:bg-slate-100"
                                    />
                                  </div>

                                  <div className="space-y-1.5">
                                    <div className="flex justify-between items-center">
                                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                                        Kata Sandi (Password)
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="text-[10px] text-indigo-600 font-bold hover:underline cursor-pointer flex items-center gap-1"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>{showPassword ? 'Sembunyikan' : 'Lihat'}</span>
                                      </button>
                                    </div>
                                    <input
                                      type={showPassword ? 'text' : 'password'}
                                      value={loginPassword}
                                      disabled={lockoutSeconds > 0 || isSubmittingLogin}
                                      onChange={(e) => setLoginPassword(e.target.value)}
                                      placeholder="••••••••"
                                      className="w-full text-sm bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-600/25 focus:border-indigo-600 focus:bg-white transition-all font-mono disabled:opacity-50 disabled:bg-slate-100"
                                    />
                                  </div>

                                  <button
                                    type="submit"
                                    disabled={lockoutSeconds > 0 || isSubmittingLogin}
                                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-indigo-100 cursor-pointer mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {isSubmittingLogin ? (
                                      <>
                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                        <span>Memverifikasi Akun...</span>
                                      </>
                                    ) : (
                                      <>
                                        <span>Masuk Sekarang</span>
                                        <ArrowRight className="w-4 h-4" />
                                      </>
                                    )}
                                  </button>

                                  {/* Google Official Login Option for Staff/Admin */}
                                  <div className="relative my-3">
                                    <div className="absolute inset-0 flex items-center">
                                      <span className="w-full border-t border-slate-200" />
                                    </div>
                                    <div className="relative flex justify-center text-[10px] uppercase font-bold text-slate-400">
                                      <span className="bg-white px-2">Atau Autentikasi Resmi</span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={lockoutSeconds > 0 || isGoogleSigningIn}
                                    onClick={handleGoogleSignIn}
                                    className="w-full py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold border border-slate-200 rounded-xl text-xs flex items-center justify-center gap-2.5 transition-all shadow-xs cursor-pointer hover:border-slate-300 disabled:opacity-50"
                                  >
                                    {isGoogleSigningIn ? (
                                      <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                                    ) : (
                                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                                      </svg>
                                    )}
                                    <span>Masuk dengan Akun Google Resmi</span>
                                  </button>

                                  <div className="border-t border-slate-100 pt-4 text-center mt-2">
                                    <p className="text-[11px] text-slate-400 font-medium">Belum terdaftar di sistem SIAS?</p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsLoginModalOpen(false);
                                        setIsRegisterModalOpen(true);
                                      }}
                                      className="mt-1 text-xs text-indigo-600 font-bold hover:text-indigo-800 hover:underline cursor-pointer flex items-center justify-center gap-1.5 w-full py-1.5 bg-indigo-50/50 rounded-xl transition-all border border-indigo-100/40"
                                    >
                                      <span>Ajukan Pendaftaran Akun Baru</span>
                                    </button>
                                  </div>
                                </form>
                              </div>
                            </motion.div>
                          </div>
                        )}
                      </AnimatePresence>
                    </div>
                  </main>

            {/* Public Footer */}
            <footer className="border-t border-slate-200/80 bg-white py-8 px-4 sm:px-6 md:px-8 2xl:px-12 mt-12 text-xs font-semibold text-slate-400 leading-normal">
              <div className="w-full max-w-7xl 2xl:max-w-[1720px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="text-center md:text-left space-y-1">
                  <p className="text-slate-700 font-bold text-sm">SMP Negeri 50 Jakarta</p>
                  <p>© 2026. Hak Cipta Dilindungi Undang-Undang.</p>
                </div>

                {/* Social Media Links */}
                <div className="flex items-center justify-center gap-3.5">
                  <a
                    href={webHomeContent?.instagram || "https://instagram.com/smpn50jakarta"}
                    target="_blank"
                    rel="noreferrer"
                    className="w-9 h-9 rounded-full bg-pink-50 text-pink-600 hover:bg-pink-100/80 flex items-center justify-center transition-all duration-200 border border-pink-100 hover:scale-110"
                    title="Instagram Resmi"
                  >
                    <Instagram className="w-4 h-4" />
                  </a>
                  <a
                    href={webHomeContent?.whatsapp?.startsWith('http') ? webHomeContent.whatsapp : `https://wa.me/${webHomeContent?.whatsapp?.replace(/[^0-9]/g, '') || '6281234567890'}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 hover:bg-emerald-100/80 flex items-center justify-center transition-all duration-200 border border-emerald-100 hover:scale-110"
                    title="WhatsApp Kontak"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                  <a
                    href={`mailto:${webHomeContent?.email || "smpn50jakarta@gmail.com"}`}
                    className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100/80 flex items-center justify-center transition-all duration-200 border border-blue-100 hover:scale-110"
                    title="Email Resmi"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                </div>

                <div className="flex flex-col md:items-end text-center md:text-right gap-1 font-bold text-slate-500">
                  <div className="flex items-center justify-center md:justify-end gap-2">
                    <span>NPSN: 20103599</span>
                    <span>&bull;</span>
                    <span>Jakarta Timur, Indonesia</span>
                  </div>
                  <p className="text-[10px] text-slate-400 font-medium">Basis Data Terintegrasi Terpadu SIAS</p>
                </div>
              </div>
            </footer>
          </motion.div>
        ) : activeRole === 'pelatih' ? (
          <CoachPanel
            activeUser={activeUser}
            students={students}
            classes={classes}
            onLogout={handleLogout}
            studentAchievements={studentAchievements}
            onAddStudentAchievement={handleAddStudentAchievement}
            onDeleteStudentAchievement={handleDeleteStudentAchievement}
          />
        ) : (
          /* PORTAL APP MAIN LAYOUT */
          <motion.div
            key="portal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="min-h-dvh bg-slate-50/70 flex font-sans text-slate-900 overflow-hidden relative"
          >
            {/* REALTIME SYNC ERROR BANNER */}
            <AnimatePresence>
              {hasSyncError && (
                <motion.div
                  initial={{ opacity: 0, y: -50 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -50 }}
                  className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-11/12 max-w-xl bg-rose-50 border-2 border-rose-400 text-rose-900 px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-rose-100 text-rose-600 rounded-lg shrink-0">
                      <AlertCircle className="w-5 h-5 animate-bounce" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs">
                        {getActiveDbBackend() === 'supabase'
                          ? 'Gangguan Koneksi Database Supabase'
                          : isQuotaExceeded
                          ? 'Kuota Harian Database Firebase Habis (Quota Exceeded)'
                          : 'Realtime Sync Error'}
                      </h4>
                      <p className="text-[10px] text-rose-600 mt-0.5 leading-snug">
                        {getActiveDbBackend() === 'supabase'
                          ? (quotaErrorDetail || 'Koneksi ke server Supabase PostgreSQL terganggu. Periksa koneksi internet atau konfigurasi env Supabase Anda.')
                          : isQuotaExceeded
                          ? quotaErrorDetail
                          : 'Koneksi database Firebase terganggu atau tidak ter-update. Mengaktifkan mode cache offline.'}
                      </p>
                      {getActiveDbBackend() !== 'supabase' && isQuotaExceeded && (
                        <a
                          href={FIRESTORE_UPGRADE_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block mt-1 text-[10px] font-bold text-indigo-700 underline"
                        >
                          Buka Konsol Firebase (Upgrade ke Blaze / Cek Kuota) &rarr;
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => checkFirebaseConnection()}
                      disabled={isCheckingConnection}
                      className="p-1.5 hover:bg-rose-100 text-rose-700 hover:text-rose-900 rounded-lg transition-colors flex items-center justify-center border border-rose-200 cursor-pointer"
                      title="Mencoba Menghubungkan Kembali"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isCheckingConnection ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      onClick={() => setHasSyncError(false)}
                      className="p-1.5 hover:bg-rose-100 text-rose-700 hover:text-rose-900 rounded-lg transition-colors flex items-center justify-center border border-rose-200 cursor-pointer"
                      title="Tutup Pemberitahuan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {/* Mobile Sidebar Backdrop */}
            {isMobileMenuOpen && (
              <div
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-40 md:hidden transition-all"
                onClick={() => setIsMobileMenuOpen(false)}
              />
            )}

            {/* Sidebar Navigation */}
            <aside 
              onClick={() => setIsMobileMenuOpen(false)}
              className={`
              w-64 max-w-[85vw] lg:w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col shrink-0 h-dvh transition-all duration-300
              ${isMobileMenuOpen ? 'fixed left-0 top-0 bottom-0 z-50 flex shadow-2xl' : 'hidden md:sticky md:top-0'}
              ${isSidebarVisible ? 'md:flex' : 'md:hidden'}
            `}>
              {/* Sidebar Header */}
              <div className="p-6 flex items-center justify-between border-b border-slate-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeRole && activeUser) {
                      setIsReturnToWebModalOpen(true);
                    } else {
                      setPageMode('landing');
                      setPublicTab('beranda');
                    }
                  }}
                  className="flex items-center gap-3 text-left group cursor-pointer p-1.5 -m-1.5 rounded-xl hover:bg-slate-50 transition-all border border-transparent hover:border-slate-200"
                  title="Klik Logo Sekolah untuk Melihat Tampilan Web Sekolah"
                >
                  <div className="w-9 h-9 bg-white border border-slate-200 group-hover:border-indigo-400 rounded-xl flex items-center justify-center text-slate-800 font-bold shadow-xs shrink-0 overflow-hidden transition-all group-hover:scale-105">
                    <img
                      src={webHomeContent?.schoolLogo || '/logo.png'}
                      alt="Logo SMPN 50 Jakarta"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.src.endsWith('/logo.png')) {
                          target.src = '/logo.png';
                        }
                      }}
                    />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-bold text-sm tracking-tight text-slate-800 group-hover:text-indigo-600 transition-colors leading-tight">SMPN 50 JAKARTA</span>
                    <span className="text-[9px] text-slate-400 font-bold tracking-wider uppercase group-hover:text-indigo-500">Lihat Web Sekolah &rarr;</span>
                  </div>
                </button>
                {/* Close Button on Mobile only */}
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 md:hidden cursor-pointer"
                  title="Tutup Menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Sidebar Middle Content: Current Session & Role Switcher */}
              <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-5 overflow-y-auto overscroll-contain">
                <div>
                  <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">Peran Aktif</h3>
                  <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-4 space-y-3 shadow-sm">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Nama Pengguna:</p>
                      <p className="text-sm font-bold text-slate-800 truncate mt-0.5">{activeUser?.name || 'User'}</p>
                      
                      {activeUser?.roles && activeUser.roles.length > 1 ? (
                        <div className="mt-3 space-y-2">
                          <p className="text-[9px] font-bold text-indigo-500 uppercase tracking-wider">Akses Multi-Portal:</p>
                          <div className="flex flex-col gap-1.5">
                            {activeUser.roles.map((r: any) => {
                              const isActive = activeRole === r && adminTabOverride === null;
                              return (
                                <button
                                  key={r}
                                  onClick={() => {
                                    setActiveRole(r);
                                    setAdminTabOverride(null);
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-all flex items-center justify-between cursor-pointer border ${
                                    isActive
                                      ? 'bg-indigo-600 text-white font-bold border-indigo-600 shadow-sm shadow-indigo-100'
                                      : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  <span className="capitalize">
                                    {r === 'guru_wali' ? 'Guru Wali (Bimbingan)' :
                                     r === 'wali_kelas' ? 'Wali Kelas' :
                                     r === 'bk' ? 'Guru BK' :
                                     r === 'piket' ? 'Guru Piket' :
                                     r === 'pengawas' ? 'Pengawas Sekolah' :
                                     r === 'guru' ? 'Guru Mapel' : r.replace('_', ' ')}
                                  </span>
                                  {isActive && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-col gap-2">
                          <RoleBadge role={activeRole} size="sm" />
                          {adminTabOverride !== null && (
                            <button
                              onClick={() => setAdminTabOverride(null)}
                              className="w-full text-center py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-bold transition-all cursor-pointer"
                            >
                              &larr; Kembali ke Dashboard
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Dynamic Menu based on Active Role */}
                {activeRole === 'admin' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Menu Administrasi</h3>
                      <span className="text-[9px] font-bold text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-full border border-purple-100">16 Menu</span>
                    </div>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      <button
                        onClick={() => setAdminTabOverride('ringkasan')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'ringkasan' || adminTabOverride === null
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <TrendingUp className="w-4 h-4 shrink-0" />
                        <span className="truncate">Statistik &amp; Ringkasan</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('siswa')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'siswa'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Users className="w-4 h-4 shrink-0" />
                        <span className="truncate">Data Siswa</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('guru')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'guru'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Shield className="w-4 h-4 shrink-0" />
                        <span className="truncate">Data Guru</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('pelatih')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'pelatih'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Award className="w-4 h-4 shrink-0 text-amber-500" />
                        <span className="truncate">Data Pelatih &amp; Ekskul</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('orang-tua')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'orang-tua'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Users className="w-4 h-4 shrink-0 text-orange-500" />
                        <span className="truncate">Data Orang Tua</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('alumni')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'alumni'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <GraduationCap className={`w-4 h-4 shrink-0 ${adminTabOverride === 'alumni' ? 'text-white' : 'text-indigo-500'}`} />
                        <span className="truncate">Kelola Alumni</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('database-settings')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'database-settings'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Database className="w-4 h-4 shrink-0" />
                        <span className="truncate">Kelas &amp; Database</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('setting-cbt')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'setting-cbt'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <FileCheck className="w-4 h-4 shrink-0 text-indigo-500" />
                        <span className="truncate">Computare Base Test (CBT)</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('validasi-akun')}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'validasi-akun'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserCheck className="w-4 h-4 shrink-0" />
                          <span className="truncate">Validasi Akun</span>
                        </div>
                        {pendingRegistrations.length > 0 && (
                          <span className="bg-rose-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0">
                            {pendingRegistrations.length}
                          </span>
                        )}
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('kelola-web')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'kelola-web'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Globe className="w-4 h-4 shrink-0 text-emerald-500" />
                        <span className="truncate">Konten Web</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('prestasi')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'prestasi'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Award className="w-4 h-4 shrink-0 text-amber-500" />
                        <span className="truncate">Prestasi Siswa</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('setting-sertifikat')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'setting-sertifikat'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0 text-yellow-500" />
                        <span className="truncate">Sertifikat Digital</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('setting-kartu-pelajar')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'setting-kartu-pelajar'
                            ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <CreditCard className="w-4 h-4 shrink-0 text-indigo-500" />
                        <span className="truncate">Kartu Pelajar</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('eco-tiket')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'eco-tiket'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <Leaf className="w-4 h-4 shrink-0 text-emerald-500" />
                        <span className="truncate">ECo-Tiket &amp; Sampah</span>
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('izin-siswa')}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'izin-siswa'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-md shadow-amber-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DoorOpen className="w-4 h-4 shrink-0 text-amber-500" />
                          <span className="truncate">Izin Siswa &amp; Toilet</span>
                        </div>
                        {studentPermits.filter(p => p.status === 'keluar').length > 0 && (
                          <span className="bg-amber-500 text-slate-950 text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 animate-pulse">
                            {studentPermits.filter(p => p.status === 'keluar').length} Luar
                          </span>
                        )}
                      </button>

                      <button
                        onClick={() => setAdminTabOverride('kelola-pkks')}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                          adminTabOverride === 'kelola-pkks'
                            ? 'bg-sky-600 text-white border-sky-600 shadow-md shadow-sky-100'
                            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                        }`}
                      >
                        <ClipboardCheck className={`w-4 h-4 shrink-0 ${adminTabOverride === 'kelola-pkks' ? 'text-white' : 'text-sky-600'}`} />
                        <span className="truncate">Kelola EKKS</span>
                      </button>
                    </div>
                  </div>
                )}

                {activeRole === 'siswa' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu Siswa</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'profil', label: 'Profil Siswa', icon: User },
                        { id: 'elearning', label: 'E-Learning', icon: BookOpen },
                        { id: 'perpus-digital', label: 'Perpus Digital', icon: Library },
                        { id: 'eco-tiket', label: 'ECo-Tiket', icon: Leaf },
                        { id: 'absensi', label: 'Presensi', icon: Calendar },
                        { id: 'cbt-ujian', label: 'Ujian CBT', icon: FileCheck },
                        { id: 'pelanggaran', label: 'Pelanggaran', icon: AlertTriangle },
                        { id: 'catatan', label: 'Catatan Guru', icon: FileText }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setSiswaTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            siswaTab === tab.id
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'orang_tua' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu Orang Tua</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'profil', label: 'Profil Siswa', icon: User },
                        { id: 'absensi', label: 'Presensi', icon: Calendar },
                        { id: 'pelanggaran', label: 'Pelanggaran', icon: AlertTriangle },
                        { id: 'catatan', label: 'Catatan Siswa', icon: FileText },
                        { id: 'komunikasi', label: 'Kontak Sekolah', icon: MessageSquare }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setOrangTuaTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            orangTuaTab === tab.id
                              ? 'bg-orange-600 text-white border-orange-600 shadow-md shadow-orange-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'guru' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu Guru</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'presensi', label: 'Presensi Kelas', icon: UserCheck },
                        { id: 'izin-siswa', label: 'Izin Siswa & Toilet', icon: DoorOpen, badgeCount: studentPermits.filter(p => p.status === 'keluar').length },
                        { id: 'eco-tiket', label: 'ECo-Tiket & Sampah', icon: Leaf },
                        { id: 'elearning', label: 'E-Learning', icon: BookOpen },
                        { id: 'pelanggaran', label: 'Pelanggaran', icon: AlertTriangle },
                        { id: 'riwayat', label: 'Riwayat Siswa', icon: Search },
                        { id: 'verifikasi-mandiri', label: 'Verifikasi Presensi', icon: Check },
                        { id: 'jurnal-harian', label: 'Jurnal Mengajar', icon: Save },
                        { id: 'jadwal-ujian', label: 'Jadwal Ujian', icon: Calendar },
                        { id: 'bank-soal', label: 'Bank Soal', icon: Database },
                        { id: 'guru-wali-view', label: 'Pendampingan', icon: GraduationCap }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setGuruTab(tab.id as any)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            guruTab === tab.id
                              ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <tab.icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{tab.label}</span>
                          </div>
                          {tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                            <span className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 animate-pulse">
                              {tab.badgeCount}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'wali_kelas' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu Wali Kelas</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'beranda', label: 'Beranda Kelas', icon: GraduationCap },
                        { id: 'catatan', label: 'Jurnal Binaan', icon: FileText },
                        { id: 'ekskul', label: 'Ekstrakurikuler', icon: Award },
                        { id: 'prestasi', label: 'Prestasi Kelas', icon: Award },
                        { id: 'pesan', label: 'Pesan Ortu', icon: MessageSquare }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setWaliKelasTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            waliKelasTab === tab.id
                              ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'bk' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu BK</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'beranda', label: 'Konseling', icon: HeartHandshake },
                        { id: 'bimbingan', label: 'Bimbingan Siswa', icon: Search },
                        { id: 'jurnal', label: 'Jurnal Bimbingan', icon: FileText },
                        { id: 'jadwal', label: 'Jadwal Bimbingan', icon: Calendar },
                        { id: 'pesan', label: 'Pesan Ortu', icon: MessageSquare }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setBkTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            bkTab === tab.id
                              ? 'bg-rose-600 text-white border-rose-600 shadow-md shadow-rose-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'piket' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu Piket</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'izin-siswa', label: 'Izin Siswa & Toilet', icon: DoorOpen, badgeCount: studentPermits.filter(p => p.status === 'keluar').length },
                        { id: 'eco-tiket', label: 'ECo-Tiket & Sampah', icon: Leaf, badgeCount: ecoDeposits.filter(d => d.status === 'Menunggu').length },
                        { id: 'pintu-depan', label: 'Gerbang Sekolah', icon: School },
                        { id: 'absensi-piket', label: 'Presensi Siswa', icon: Calendar },
                        { id: 'guru-absen', label: 'Pendidik Izin', icon: Users },
                        { id: 'kejadian-piket', label: 'Jurnal Kejadian', icon: FileText },
                        { id: 'verifikasi-mandiri', label: 'Verifikasi Presensi', icon: Check }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setPiketTab(tab.id as any)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            piketTab === tab.id
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <tab.icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{tab.label}</span>
                          </div>
                          {tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                            <span className="bg-amber-400 text-slate-950 text-[9px] font-black px-1.5 py-0.5 rounded-full shrink-0 animate-pulse">
                              {tab.badgeCount}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'guru_wali' && (
                  <div className="space-y-2">
                    <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Menu Guru Wali</h3>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'beranda', label: 'Beranda Wali', icon: GraduationCap },
                        { id: 'bimbingan', label: 'Rekap Presensi', icon: FileText },
                        { id: 'bimbingan-bk', label: 'Bimbingan Siswa', icon: HeartHandshake },
                        { id: 'bakat-minat', label: 'Bakat & Minat', icon: Award },
                        { id: 'pesan', label: 'Pesan Ortu', icon: MessageSquare }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setGuruWaliTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            guruWaliTab === tab.id
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'tendik' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Menu Tendik (Tata Usaha)</h3>
                      <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-full border border-blue-100">8 Menu</span>
                    </div>
                    <div className="max-h-[calc(100vh-280px)] overflow-y-auto pr-1 space-y-1.5 scrollbar-thin">
                      {[
                        { id: 'ringkasan', label: 'Ringkasan TU', icon: TrendingUp },
                        { id: 'perpus-digital', label: 'Perpus Digital', icon: Library },
                        { id: 'kjp', label: 'Penerima KJP', icon: CreditCard },
                        { id: 'pemberkasan', label: 'Pemberkasan', icon: FileCheck },
                        { id: 'nomor-surat', label: 'Nomor Surat', icon: FileText },
                        { id: 'inventaris', label: 'Inventaris', icon: Package },
                        { id: 'peminjaman-barang', label: 'Peminjaman', icon: ClipboardList },
                        { id: 'bos-bop', label: 'Laporan BOS/BOP', icon: DollarSign }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setTendikTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            tendikTab === tab.id
                              ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeRole === 'pengawas' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Menu Pengawas (EKKS)</h3>
                      <span className="text-[9px] font-bold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded-full border border-sky-200">3 Menu</span>
                    </div>
                    <div className="space-y-1.5">
                      {[
                        { id: 'penilaian', label: 'Penilaian & Bukti Dukung', icon: ClipboardCheck },
                        { id: 'umpan-balik', label: 'Umpan Balik Triwulan', icon: MessageSquareText },
                        { id: 'grafik', label: 'Grafik Capaian TW', icon: BarChart2 }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setPengawasTab(tab.id as any)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                            pengawasTab === tab.id
                              ? 'bg-sky-600 text-white border-sky-600 shadow-md shadow-sky-100'
                              : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900 cursor-pointer'
                          }`}
                        >
                          <tab.icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="px-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Status Sinkronisasi</h3>
                  <div className={`px-3 py-2.5 border rounded-xl text-xs space-y-1.5 transition-all ${
                    dbStatus === 'online'
                      ? 'bg-emerald-50/40 border-emerald-100/50 text-emerald-900'
                      : dbStatus === 'high_latency'
                      ? 'bg-amber-50/40 border-amber-100/50 text-amber-900'
                      : 'bg-rose-50/40 border-rose-100/50 text-rose-900'
                  }`}>
                    <p className="font-bold flex items-center gap-1.5">
                      {dbStatus === 'online' && (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="text-emerald-800">SIAS Sinkron-Aktif</span>
                        </>
                      )}
                      {dbStatus === 'high_latency' && (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 animate-pulse" />
                          <span className="text-amber-800">Latency Tinggi ({dbLatency}ms)</span>
                        </>
                      )}
                      {dbStatus === 'offline' && (
                        <>
                          <WifiOff className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span className="text-rose-800">Sesi Offline (Cache)</span>
                        </>
                      )}
                    </p>
                    <p className={`text-[10px] leading-relaxed ${
                      dbStatus === 'online' ? 'text-emerald-600/90' : dbStatus === 'high_latency' ? 'text-amber-600/90' : 'text-rose-600/90'
                    }`}>
                      {dbStatus === 'online' && 'Perubahan database ter-update real-time di seluruh sesi peran.'}
                      {dbStatus === 'high_latency' && 'Koneksi lambat. Beberapa sinkronisasi mungkin membutuhkan waktu.'}
                      {dbStatus === 'offline' && 'Koneksi terputus. Data disimpan di lokal & otomatis sinkron saat online.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Sidebar Footer Operations */}
              <div className="p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 transition-colors shadow-sm cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Logout</span>
                </button>
              </div>
            </aside>

            {/* Main Content Pane */}
            <main className="flex-1 min-w-0 flex flex-col h-dvh overflow-y-auto overflow-x-hidden">
              {/* Top Mobile/Header Nav */}
              <header className="h-14 sm:h-16 md:h-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-6 md:px-8 2xl:px-12 flex items-center justify-between shrink-0 sticky top-0 z-30 shadow-xs gap-2 sm:gap-3 w-full max-w-full">
                {/* Mobile Drawer Toggle Button (Guaranteed fixed slot on small screens, never overlapped) */}
                <button
                  type="button"
                  onClick={() => {
                    setIsSidebarVisible(true);
                    setIsMobileMenuOpen(!isMobileMenuOpen);
                  }}
                  className="md:hidden relative z-10 flex w-9 h-9 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700 shadow-xs bg-slate-50 dark:bg-slate-800"
                  title="Menu Navigasi"
                  aria-label="Menu Navigasi"
                >
                  {isMobileMenuOpen ? <X className="w-4 h-4 text-slate-500 dark:text-slate-300" /> : <Menu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
                </button>

                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 overflow-hidden">
                  {/* Desktop Hide/Unhide Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setIsSidebarVisible(!isSidebarVisible)}
                    className="hidden md:flex p-2 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700 shadow-xs bg-slate-50 dark:bg-slate-800 hover:text-indigo-600 transition-all gap-1.5"
                    title={isSidebarVisible ? "Sembunyikan Menu (Hide)" : "Tampilkan Menu (Unhide)"}
                  >
                    {isSidebarVisible ? (
                      <>
                        <ChevronLeft className="w-4 h-4 text-slate-500" />
                        <span className="text-[10px] font-bold tracking-tight uppercase text-slate-500 hover:text-indigo-600">Sembunyikan Menu</span>
                      </>
                    ) : (
                      <>
                        <Menu className="w-4 h-4 text-indigo-600 animate-pulse" />
                        <span className="text-[10px] font-bold text-indigo-600 tracking-tight uppercase">Tampilkan Menu</span>
                      </>
                    )}
                  </button>

                  {/* Divider */}
                  <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 hidden md:block shrink-0" />

                  <div className="min-w-0 flex-1">
                    <h1 className="text-xs sm:text-base md:text-lg font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-tight truncate">
                      {activeRole === 'admin' && (
                        adminTabOverride === 'siswa' ? 'Data Siswa & Rombel' :
                        adminTabOverride === 'guru' ? 'Data Guru & Tenaga Kependidikan' :
                        adminTabOverride === 'pelatih' ? 'Data Pelatih & Ekskul' :
                        adminTabOverride === 'orang-tua' ? 'Data Orang Tua Murid' :
                        adminTabOverride === 'alumni' ? 'Kelola Data Alumni & Tracking Lulusan' :
                        adminTabOverride === 'database-settings' ? 'Kelas & Pengaturan Database' :
                        adminTabOverride === 'setting-cbt' ? 'Computare Base Test (CBT)' :
                        adminTabOverride === 'validasi-akun' ? 'Validasi Akun Baru' :
                        adminTabOverride === 'kelola-web' ? 'Kelola Konten Website' :
                        adminTabOverride === 'prestasi' ? 'Prestasi Siswa' :
                        adminTabOverride === 'setting-sertifikat' ? 'Pengaturan Sertifikat Digital' :
                        adminTabOverride === 'setting-kartu-pelajar' ? 'Pengaturan Kartu Pelajar' :
                        adminTabOverride === 'eco-tiket' ? 'ECo-Tiket & Sampah' :
                        adminTabOverride === 'izin-siswa' ? 'Izin Siswa & Toilet' :
                        adminTabOverride === 'kelola-pkks' ? 'Kelola EKKS (Evaluasi Kinerja Kepala Sekolah)' :
                        'Panel Kontrol Administrator'
                      )}
                      {activeRole === 'pengawas' && (
                        pengawasTab === 'umpan-balik' ? 'Umpan Balik & Rekomendasi EKKS' :
                        pengawasTab === 'grafik' ? 'Grafik Capaian EKKS Per Triwulan' :
                        'Dashboard Pengawas Sekolah (EKKS)'
                      )}
                      {activeRole === 'guru' && (
                        guruTab === 'izin-siswa' ? 'Izin Siswa & Toilet' :
                        guruTab === 'eco-tiket' ? 'ECo-Tiket & Bank Sampah' :
                        guruTab === 'presensi' ? 'Presensi Kelas Siswa' :
                        guruTab === 'elearning' ? 'E-Learning & Bahan Ajar' :
                        guruTab === 'pelanggaran' ? 'Catatan Pelanggaran Siswa' :
                        guruTab === 'riwayat' ? 'Riwayat Siswa & Bimbingan' :
                        guruTab === 'verifikasi-mandiri' ? 'Verifikasi Presensi Mandiri' :
                        guruTab === 'jurnal-harian' ? 'Jurnal Mengajar Guru' :
                        guruTab === 'jadwal-ujian' ? 'Jadwal Ujian Sekolah' :
                        guruTab === 'bank-soal' ? 'Bank Soal Ujian' :
                        guruTab === 'guru-wali-view' ? 'Pendampingan Siswa Binaan' :
                        'Portal Pengajaran & Absensi'
                      )}
                      {activeRole === 'wali_kelas' && (
                        waliKelasTab === 'beranda' ? 'Dashboard Wali Kelas' :
                        waliKelasTab === 'catatan' ? 'Jurnal Binaan Siswa' :
                        waliKelasTab === 'ekskul' ? 'Ekstrakurikuler Siswa' :
                        waliKelasTab === 'prestasi' ? 'Prestasi Kelas' :
                        waliKelasTab === 'pesan' ? 'Pesan & Komunikasi Ortu' :
                        'Dashboard Manajemen Kelas'
                      )}
                      {activeRole === 'bk' && (
                        bkTab === 'beranda' ? 'Konseling Siswa' :
                        bkTab === 'bimbingan' ? 'Bimbingan Siswa' :
                        bkTab === 'jurnal' ? 'Jurnal Bimbingan Konseling' :
                        bkTab === 'jadwal' ? 'Jadwal Bimbingan' :
                        bkTab === 'pesan' ? 'Pesan Orang Tua' :
                        'Portal Bimbingan Konseling'
                      )}
                      {activeRole === 'piket' && (
                        piketTab === 'izin-siswa' ? 'Izin Siswa & Toilet' :
                        piketTab === 'eco-tiket' ? 'ECo-Tiket & Bank Sampah' :
                        piketTab === 'pintu-depan' ? 'Piket Gerbang Sekolah' :
                        piketTab === 'absensi-piket' ? 'Presensi Siswa Piket' :
                        piketTab === 'guru-absen' ? 'Pendidik Izin & Pengganti' :
                        piketTab === 'kejadian-piket' ? 'Jurnal Kejadian Hari Ini' :
                        piketTab === 'verifikasi-mandiri' ? 'Verifikasi Presensi Siswa' :
                        'Piket Gerbang & Kehadiran'
                      )}
                      {activeRole === 'siswa' && (siswaTab === 'perpus-digital' ? 'Perpus Digital Sekolah' : 'Dashboard Perkembangan Siswa')}
                      {activeRole === 'tendik' && (tendikTab === 'perpus-digital' ? 'Perpus Digital & Peminjaman Buku' : 'Portal Administrasi Tendik')}
                      {activeRole === 'orang_tua' && 'Portal Wali Orang Tua'}
                      {activeRole === 'guru_wali' && 'Portal Pendampingan Guru Wali'}
                    </h1>
                    <p className="text-[11px] text-slate-400 mt-0.5 hidden md:block truncate">
                      SMPN 50 JAKARTA &bull; {
                        activeRole === 'admin' ? (
                          adminTabOverride === 'kelola-pkks' ? 'Pengaturan Indikator Kepmendikdasmen No. 63/2026 & Unggah Bukti Dukung EKKS' :
                          adminTabOverride === 'izin-siswa' ? 'Pusat Monitoring Izin Keluar, Toilet & Track Record Siswa' :
                          adminTabOverride === 'eco-tiket' ? 'Pusat Setor Sampah, Tabungan & Poin Lingkungan' :
                          adminTabOverride === 'setting-kartu-pelajar' ? 'Pusat Desain & Cetak Massal QR Kartu Pelajar' :
                          adminTabOverride === 'setting-sertifikat' ? 'Pusat Validasi & Desain E-Sertifikat' :
                          adminTabOverride === 'kelola-web' ? 'Manajemen Publikasi, Berita & Profil Sekolah' :
                          adminTabOverride === 'prestasi' ? 'Daftar Portofolio Prestasi Akademik & Non-Akademik' :
                          adminTabOverride === 'validasi-akun' ? 'Persetujuan Pendaftaran Akun Guru & Siswa Baru' :
                          adminTabOverride === 'setting-cbt' ? 'Jadwal Sesi Ujian Komputer Berbasis Web' :
                          adminTabOverride === 'database-settings' ? 'Struktur Rombel, Mata Pelajaran & Backup Data' :
                          adminTabOverride === 'guru' ? 'Master Data Tenaga Pendidik & Akses SIAS' :
                          adminTabOverride === 'siswa' ? 'Master Data Siswa & Distribusi Kelas' :
                          adminTabOverride === 'alumni' ? 'Pelulusan Siswa Kelas 9 & Tracking Keterserapan Sekolah Negeri / Swasta' :
                          'Basis data sinkron terpadu'
                        ) : activeRole === 'pengawas' ? (
                          'Evaluasi Kinerja Kepala Sekolah, Tinjauan Bukti Dukung & Umpan Balik Triwulan'
                        ) : activeRole === 'guru' ? (
                          guruTab === 'izin-siswa' ? 'Pusat Monitoring Izin Keluar, Toilet & Track Record Siswa di Kelas' :
                          guruTab === 'eco-tiket' ? 'Pusat Setor Sampah, Tabungan & Poin Lingkungan Siswa' :
                          'Portal administrasi guru mata pelajaran terpadu'
                        ) : activeRole === 'piket' ? (
                          piketTab === 'izin-siswa' ? 'Pusat Monitoring Izin Keluar, Toilet & Track Record Siswa' :
                          piketTab === 'eco-tiket' ? 'Pusat Setor Sampah, Tabungan & Poin Lingkungan Sekolah' :
                          'Basis data piket harian sekolah terpadu'
                        ) : activeRole === 'siswa' && siswaTab === 'perpus-digital' ? (
                          'Katalog Buku Digital Berbasis Kategori & Pantau Buku Pinjaman Perpustakaan Sekolah'
                        ) : activeRole === 'tendik' && tendikTab === 'perpus-digital' ? (
                          'Pengelolaan Katalog Buku Digital & Administrasi Peminjaman Buku Perpustakaan Sekolah'
                        ) :
                        'Basis data sinkron terpadu'
                      }
                    </p>
                  </div>
                </div>

                 <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                  {/* Dark Mode Quick Toggle */}
                  <button
                    type="button"
                    onClick={() => setIsDarkMode(!isDarkMode)}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-amber-400 transition-all cursor-pointer shadow-xs flex items-center justify-center shrink-0"
                    title={isDarkMode ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap"}
                    aria-label={isDarkMode ? "Ganti ke Mode Terang" : "Ganti ke Mode Gelap"}
                  >
                    {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600 dark:text-slate-300" />}
                  </button>

                  {/* Connection Monitor Widget */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsMonitorOpen(!isMonitorOpen)}
                      className={`flex items-center justify-center gap-1.5 sm:gap-2 w-8 h-8 sm:w-auto sm:h-9 sm:px-3 rounded-full text-xs font-bold transition-all shadow-xs border cursor-pointer shrink-0 ${
                        dbStatus === 'online'
                          ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                          : dbStatus === 'high_latency'
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 animate-pulse'
                          : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                      }`}
                      title={`Klik untuk melihat status koneksi database ${getActiveDbBackend() === 'supabase' ? 'Supabase Pro' : 'Firebase'}`}
                      aria-label="Status Koneksi Database"
                    >
                      <span className="relative flex h-2 w-2 shrink-0">
                        <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          dbStatus === 'online' ? 'bg-emerald-400' : dbStatus === 'high_latency' ? 'bg-amber-400' : 'bg-rose-400'
                        }`}></span>
                        <span className={`relative inline-flex rounded-full h-2 w-2 ${
                          dbStatus === 'online' ? 'bg-emerald-500' : dbStatus === 'high_latency' ? 'bg-amber-500' : 'bg-rose-500'
                        }`}></span>
                      </span>
                      <span className="hidden sm:inline font-bold whitespace-nowrap">
                        {dbStatus === 'online' && 'Connected'}
                        {dbStatus === 'high_latency' && 'Latency Tinggi'}
                        {dbStatus === 'offline' && 'Offline'}
                      </span>
                      {dbLatency > 0 && dbStatus !== 'offline' && (
                        <span className="hidden sm:inline font-mono text-[10px] text-slate-500 px-1.5 py-0.5 bg-white/60 border border-slate-100 rounded-md whitespace-nowrap">
                          {dbLatency}ms
                        </span>
                      )}
                    </button>

                    {/* Connection Monitor Dropdown Menu */}
                    <AnimatePresence>
                      {isMonitorOpen && (
                        <>
                          {/* Overlay click closer */}
                          <div className="fixed inset-0 z-45" onClick={() => setIsMonitorOpen(false)} />
                          <motion.div
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 w-auto sm:w-72 max-w-[340px] mx-auto sm:mx-0 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-4 z-50 space-y-3.5"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2.5">
                              <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                                <Activity className="w-4 h-4 text-indigo-500 shrink-0 animate-pulse" />
                                <span>{getActiveDbBackend() === 'supabase' ? 'Supabase Pro Monitor' : 'Firebase Monitor'}</span>
                              </h3>
                              <span className="text-[10px] font-bold text-slate-400 uppercase">Realtime Sync</span>
                            </div>

                            <div className="space-y-2 text-xs">
                              <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900 p-2 rounded-xl">
                                <span className="text-slate-500 dark:text-slate-400 font-medium">Status Database:</span>
                                <span className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                                  dbStatus === 'online'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : dbStatus === 'high_latency'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}>
                                  {dbStatus === 'online' && 'Online'}
                                  {dbStatus === 'high_latency' && 'Latency Tinggi'}
                                  {dbStatus === 'offline' && 'Offline'}
                                </span>
                              </div>

                              <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900 p-2 rounded-xl">
                                <span className="text-slate-500 dark:text-slate-400 font-medium">Latency Respon:</span>
                                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                                  {dbStatus === 'offline' ? 'N/A' : `${dbLatency} ms`}
                                </span>
                              </div>

                              <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900 p-2 rounded-xl">
                                <span className="text-slate-500 dark:text-slate-400 font-medium">Terakhir Sinkron:</span>
                                <span className="font-mono text-slate-600 dark:text-slate-300 font-semibold">
                                  {Math.round((Date.now() - lastSyncTime) / 1000)} detik lalu
                                </span>
                              </div>
                            </div>

                            <button
                              onClick={() => {
                                checkFirebaseConnection();
                                setIsMonitorOpen(false);
                              }}
                              disabled={isCheckingConnection}
                              className="w-full flex items-center justify-center gap-2 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-100 transition-colors cursor-pointer disabled:bg-indigo-400"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingConnection ? 'animate-spin' : ''}`} />
                              <span>Uji Koneksi Ulang</span>
                            </button>

                            {/* DIAGNOSTIC WIDGET */}
                            <div className="border-t border-slate-100 dark:border-slate-700 pt-3.5 space-y-2 text-left">
                              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                <Activity className="w-3 h-3 text-indigo-500 shrink-0" />
                                <span>Deteksi Gangguan (Diagnostics)</span>
                              </h4>
                              {diagnosticResult && (
                                <div className="p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-700 rounded-xl text-[10px] font-mono leading-relaxed text-slate-600 dark:text-slate-300 max-h-24 overflow-y-auto break-all">
                                  {diagnosticResult}
                                </div>
                              )}
                              <button
                                onClick={runDbDiagnostics}
                                disabled={isRunningDiagnostic}
                                className="w-full flex items-center justify-center gap-2 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-60"
                              >
                                <Activity className={`w-3 h-3 ${isRunningDiagnostic ? 'animate-pulse text-indigo-500' : ''}`} />
                                <span>{isRunningDiagnostic ? 'Mendiagnosa...' : 'Jalankan Diagnosa Mandiri'}</span>
                              </button>
                            </div>
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Contextual Unified Download Menu in Top Border Bar (Always Visible) */}
                  <UnifiedDownloadMenu
                    actions={downloadActions}
                    roleLabel={activeRole || 'Portal'}
                    variant="navbar"
                  />

                  {/* Unified Single Top-Right Profile Button & Mobile Logout */}
                  <div className="flex items-center gap-1 sm:gap-2 border-l border-slate-200/80 dark:border-slate-700 pl-1.5 sm:pl-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsProfileModalOpen(true)}
                      className="flex items-center gap-2 rounded-xl px-1.5 sm:px-2 py-1 text-slate-600 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all group cursor-pointer max-w-[190px] xl:max-w-[240px]"
                      title="Edit Profil & Kata Sandi"
                      aria-label="Edit Profil & Kata Sandi"
                    >
                      <div className="text-right hidden sm:block min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                          {activeUser?.name || 'User'}
                        </p>
                        <p className="text-[10px] text-slate-400 capitalize mt-0.5 truncate">{activeRole?.replace('_', ' ')}</p>
                      </div>
                      {activeRole === 'siswa' ? (
                        <img
                          src={resolveStudentAvatarUrl(activeUser?.avatarUrl, activeUser?.gender)}
                          alt={activeUser?.name || 'Siswa'}
                          className="w-8 h-8 rounded-xl border border-indigo-200 dark:border-indigo-700 object-cover object-top shrink-0"
                        />
                      ) : (
                        <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 shrink-0" />
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-8 h-8 flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-all md:hidden cursor-pointer shrink-0"
                      title="Logout"
                      aria-label="Logout"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              </header>

              {/* Dynamic Panel Container */}
              <div className="w-full max-w-[1920px] 2xl:max-w-[2160px] mx-auto p-3 sm:p-5 md:p-8 2xl:px-12 2xl:py-8 flex-1">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={(adminTabOverride !== null ? 'admin-panel' : activeRole || 'portal') + '-' + (activeUser?.id || 'guest')}
                    initial={{ opacity: 0, y: 14, scale: 0.992 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {adminTabOverride !== null ? (
                      <AdminPanel
                        activeTabOverride={adminTabOverride}
                        onTabChange={(tab) => setAdminTabOverride(tab)}
                        students={sortedStudents}
                        teachers={sortedTeachers}
                        classes={sortedClasses}
                        violationTypes={sortedViolationTypes}
                        violations={violations}
                        attendance={attendance}
                        onQuickAttendance={handleQuickAttendance}
                        schoolTimeConfig={schoolTimeConfig}
                        onUpdateSchoolTimeConfig={handleUpdateSchoolTimeConfig}
                        studentAchievements={studentAchievements}
                        onAddStudentAchievement={handleAddStudentAchievement}
                        onDeleteStudentAchievement={handleDeleteStudentAchievement}
                        onAddStudent={handleAddStudent}
                        onUpdateStudent={handleUpdateStudent}
                        onDeleteStudent={handleDeleteStudent}
                        onAddTeacher={handleAddTeacher}
                        onUpdateTeacher={handleUpdateTeacher}
                        onDeleteTeacher={handleDeleteTeacher}
                        onAddClass={handleAddClass}
                        onUpdateClass={handleUpdateClass}
                        onDeleteClass={handleDeleteClass}
                        onAddViolationType={handleAddViolationType}
                        onDeleteViolationType={handleDeleteViolationType}
                        onResetDatabase={handleResetDatabase}
                        onClearDatabase={handleClearDatabase}
                        examSchedules={examSchedules}
                        examGrades={examGrades}
                        studentSubmissions={studentSubmissions}
                        onAddExamSchedule={handleAddExamSchedule}
                        onUpdateExamSchedule={handleUpdateExamSchedule}
                        onDeleteExamSchedule={handleDeleteExamSchedule}
                        onResetCbtResults={handleResetCbtResults}
                        onAddStudentsBatch={handleAddStudentsBatch}
                        onAddTeachersBatch={handleAddTeachersBatch}
                        teachingJournals={teachingJournals}
                        headmasterName={headmasterName}
                        headmasterLogoRight={headmasterLogoRight}
                        onUpdateHeadmasterName={handleUpdateHeadmasterName}
                        pendingRegistrations={pendingRegistrations}
                        onApproveRegistration={handleApproveRegistration}
                        onRejectRegistration={handleRejectRegistration}
                        onApproveAllRegistrations={handleApproveAllRegistrations}
                        onClearAllPendingRegistrations={handleClearAllPendingRegistrations}
                        onRefreshRegistrations={handleRefreshRegistrations}
                        dbStatus={dbStatus}
                        dbLatency={dbLatency}
                        lastSyncTime={lastSyncTime}
                        isQuotaExceeded={isQuotaExceeded}
                        quotaErrorDetail={quotaErrorDetail}
                        onReconnectDb={checkFirebaseConnection}
                        cbtBypassPin={cbtBypassPin}
                        onUpdateCbtBypassPin={handleUpdateCbtBypassPin}
                        webHomeContent={webHomeContent}
                        onUpdateSocialLinks={handleUpdateSocialLinks}
                        ecoCategories={ecoCategories}
                        ecoDeposits={ecoDeposits}
                        ecoRewards={ecoRewards}
                        ecoRedemptions={ecoRedemptions}
                        ecoConfig={ecoConfig}
                        onAddEcoDeposit={handleAddEcoDeposit}
                        onUpdateEcoDepositStatus={handleUpdateEcoDepositStatus}
                        onDeleteEcoDeposit={handleDeleteEcoDeposit}
                        onAddEcoCategory={handleAddEcoCategory}
                        onUpdateEcoCategory={handleUpdateEcoCategory}
                        onDeleteEcoCategory={handleDeleteEcoCategory}
                        onAddEcoReward={handleAddEcoReward}
                        onUpdateEcoReward={handleUpdateEcoReward}
                        onDeleteEcoReward={handleDeleteEcoReward}
                        onUpdateEcoRedemptionStatus={handleUpdateEcoRedemptionStatus}
                        onDeleteEcoRedemption={handleDeleteEcoRedemption}
                        onUpdateEcoConfig={handleUpdateEcoConfig}
                        permits={studentPermits}
                        onAddPermit={handleAddStudentPermit}
                        onReturnPermit={handleReturnStudentPermit}
                        onDeletePermit={handleDeleteStudentPermit}
                        onAddViolation={handleAddViolation}
                        onDeleteViolation={handleDeleteViolation}
                        adminName={activeUser?.name || 'Administrator'}
                        pkksIndicators={pkksIndicators}
                        pkksEvidences={pkksEvidences}
                        pkksAssessments={pkksAssessments}
                        onSavePkksIndicator={handleSavePkksIndicator}
                        onDeletePkksIndicator={handleDeletePkksIndicator}
                        onResetDefaultPkksIndicators={handleResetDefaultPkksIndicators}
                        onSavePkksEvidence={handleSavePkksEvidence}
                        onDeletePkksEvidence={handleDeletePkksEvidence}
                        alumni={alumni}
                        onSaveAlumni={handleSaveAlumni}
                        onSaveAlumniBatch={handleSaveAlumniBatch}
                        onDeleteAlumni={handleDeleteAlumni}
                        onGraduateStudentsToAlumni={handleGraduateStudentsToAlumni}
                      />
                    ) : (
                      <>
                        {activeRole === 'siswa' && activeUser && (
                          <SiswaPanel
                            activeTabOverride={siswaTab}
                            onTabChange={setSiswaTab}
                            student={activeUser}
                            classes={sortedClasses}
                            teachers={sortedTeachers}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            counselorNotes={counselorNotes}
                            homeroomNotes={homeroomNotes}
                            onAddSelfAttendance={handleStudentSelfAttendance}
                            examSchedules={examSchedules}
                            examGrades={examGrades}
                            studentSubmissions={studentSubmissions}
                            bimbinganSchedules={bimbinganSchedules}
                            pemberkasanSchedules={pemberkasanSchedules}
                            studentAchievements={studentAchievements}
                            cbtBypassPin={cbtBypassPin}
                            headmasterName={headmasterName}
                            schoolName={localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA'}
                            schoolLogo={headmasterLogoRight || localStorage.getItem('siakad_card_custom_logo') || localStorage.getItem('siakad_logo_right') || ''}
                            onUpdateStudent={handleUpdateStudent}
                            elearningMaterials={elearningMaterials}
                            elearningProgress={elearningProgress}
                            onUpdateProgress={handleUpdateELearningProgress}
                            digitalBooks={digitalBooks}
                            libraryBookLoans={libraryBookLoans}
                            allStudents={sortedStudents}
                            ecoCategories={ecoCategories}
                            ecoDeposits={ecoDeposits}
                            ecoRewards={ecoRewards}
                            ecoRedemptions={ecoRedemptions}
                            ecoConfig={ecoConfig}
                            onAddEcoDeposit={handleAddEcoDeposit}
                            onRedeemEcoReward={handleRedeemEcoReward}
                            onRedeemEcoViolations={handleRedeemEcoViolations}
                          />
                        )}

                        {activeRole === 'orang_tua' && activeUser && (
                          <OrangTuaPanel
                            activeTabOverride={orangTuaTab}
                            onTabChange={setOrangTuaTab}
                            student={activeUser}
                            classes={sortedClasses}
                            teachers={sortedTeachers}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            counselorNotes={counselorNotes}
                            homeroomNotes={homeroomNotes}
                            parentMessages={parentMessages}
                            onAddParentMessage={handleAddParentMessage}
                            onAcknowledgeNote={handleAcknowledgeNote}
                            bimbinganSchedules={bimbinganSchedules}
                            pemberkasanSchedules={pemberkasanSchedules}
                            studentAchievements={studentAchievements}
                            headmasterName={headmasterName}
                          />
                        )}

                        {activeRole === 'guru' && activeUser && (
                          <GuruPanel
                            activeTabOverride={guruTab}
                            onTabChange={setGuruTab}
                            teacher={activeUser}
                            teachers={sortedTeachers}
                            students={sortedStudents}
                            classes={sortedClasses}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            onAddAttendanceBatch={handleAddAttendanceBatch}
                            onAddViolation={handleAddViolation}
                            onVerifyAttendance={handleVerifyAttendance}
                            teachingJournals={teachingJournals}
                            onAddTeachingJournal={handleAddTeachingJournal}
                            onDeleteTeachingJournal={(id) => {
                              deleteDocument('teaching_journals', id)
                                .catch((err) => console.error("Error deleting teaching journal:", err));
                            }}
                            examSchedules={examSchedules}
                            studentSubmissions={studentSubmissions}
                            examGrades={examGrades}
                            onAddExamSchedule={handleAddExamSchedule}
                            onUpdateExamSchedule={handleUpdateExamSchedule}
                            onDeleteExamSchedule={handleDeleteExamSchedule}
                            onResetCbtResults={handleResetCbtResults}
                            cbtBypassPin={cbtBypassPin}
                            onUpdateCbtBypassPin={handleUpdateCbtBypassPin}
                            onSwitchRole={setActiveRole}
                            headmasterName={headmasterName}
                            elearningMaterials={elearningMaterials}
                            elearningProgress={elearningProgress}
                            onAddMaterial={handleAddELearningMaterial}
                            onDeleteMaterial={handleDeleteELearningMaterial}
                            onUpdateProgress={handleUpdateELearningProgress}
                            permits={studentPermits}
                            onAddPermit={handleAddStudentPermit}
                            onReturnPermit={handleReturnStudentPermit}
                            onDeletePermit={handleDeleteStudentPermit}
                            ecoCategories={ecoCategories}
                            ecoDeposits={ecoDeposits}
                            ecoRewards={ecoRewards}
                            ecoRedemptions={ecoRedemptions}
                            ecoConfig={ecoConfig}
                            onAddEcoDeposit={handleAddEcoDeposit}
                            onUpdateEcoDepositStatus={handleUpdateEcoDepositStatus}
                            onDeleteEcoDeposit={handleDeleteEcoDeposit}
                            onAddEcoCategory={handleAddEcoCategory}
                            onUpdateEcoCategory={handleUpdateEcoCategory}
                            onDeleteEcoCategory={handleDeleteEcoCategory}
                            onAddEcoReward={handleAddEcoReward}
                            onUpdateEcoReward={handleUpdateEcoReward}
                            onDeleteEcoReward={handleDeleteEcoReward}
                            onUpdateEcoRedemptionStatus={handleUpdateEcoRedemptionStatus}
                            onDeleteEcoRedemption={handleDeleteEcoRedemption}
                            onUpdateEcoConfig={handleUpdateEcoConfig}
                            schoolName={localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA'}
                          />
                        )}

                        {activeRole === 'wali_kelas' && activeUser && (
                          <WaliKelasPanel
                            activeTabOverride={waliKelasTab}
                            onTabChange={setWaliKelasTab}
                            teacher={activeUser}
                            students={sortedStudents}
                            classes={sortedClasses}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            homeroomNotes={homeroomNotes}
                            parentMessages={parentMessages}
                            studentAchievements={studentAchievements}
                            onAddHomeroomNote={handleAddHomeroomNote}
                            onReplyToParent={handleReplyToParent}
                          />
                        )}

                        {activeRole === 'bk' && activeUser && (
                          <BKPanel
                            activeTabOverride={bkTab}
                            onTabChange={setBkTab}
                            teacher={activeUser}
                            students={sortedStudents}
                            classes={sortedClasses}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            counselorNotes={counselorNotes}
                            parentMessages={parentMessages}
                            studentAchievements={studentAchievements}
                            onAddCounselorNote={handleAddCounselorNote}
                            onReplyToParent={handleReplyToParent}
                            bimbinganJournals={bimbinganJournals}
                            bimbinganSchedules={bimbinganSchedules}
                            onAddBimbinganJournal={handleAddBimbinganJournal}
                            onDeleteBimbinganJournal={handleDeleteBimbinganJournal}
                            onAddBimbinganSchedule={handleAddBimbinganSchedule}
                            onDeleteBimbinganSchedule={handleDeleteBimbinganSchedule}
                            headmasterName={headmasterName}
                          />
                        )}

                        {activeRole === 'guru_wali' && activeUser && (
                          <GuruWaliPanel
                            activeTabOverride={guruWaliTab}
                            onTabChange={setGuruWaliTab}
                            teacher={activeUser}
                            students={sortedStudents}
                            classes={sortedClasses}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            counselorNotes={counselorNotes}
                            parentMessages={parentMessages}
                            studentAchievements={studentAchievements}
                            onAddCounselorNote={handleAddCounselorNote}
                            onReplyToParent={handleReplyToParent}
                            onUpdateStudent={handleUpdateStudent}
                            bimbinganJournals={bimbinganJournals}
                            bimbinganSchedules={bimbinganSchedules}
                            onAddBimbinganJournal={handleAddBimbinganJournal}
                            onDeleteBimbinganJournal={handleDeleteBimbinganJournal}
                            onAddBimbinganSchedule={handleAddBimbinganSchedule}
                            onDeleteBimbinganSchedule={handleDeleteBimbinganSchedule}
                            onSendMessageToParent={handleSendMessageToParent}
                            headmasterName={headmasterName}
                          />
                        )}

                        {activeRole === 'piket' && activeUser && (
                          <PiketPanel
                            activeTabOverride={piketTab}
                            onTabChange={setPiketTab}
                            teacher={activeUser}
                            teachers={sortedTeachers}
                            students={sortedStudents}
                            classes={sortedClasses}
                            attendance={attendance}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            onAddViolation={handleAddViolation}
                            onQuickAttendance={handleQuickAttendance}
                            absentTeachers={absentTeachers}
                            importantEvents={importantEvents}
                            onAddAbsentTeacher={handleAddAbsentTeacher}
                            onDeleteAbsentTeacher={handleDeleteAbsentTeacher}
                            onAddImportantEvent={handleAddImportantEvent}
                            onDeleteImportantEvent={handleDeleteImportantEvent}
                            onVerifyAttendance={handleVerifyAttendance}
                            headmasterName={headmasterName}
                            permits={studentPermits}
                            onAddPermit={handleAddStudentPermit}
                            onReturnPermit={handleReturnStudentPermit}
                            onDeletePermit={handleDeleteStudentPermit}
                            ecoCategories={ecoCategories}
                            ecoDeposits={ecoDeposits}
                            ecoRewards={ecoRewards}
                            ecoRedemptions={ecoRedemptions}
                            ecoConfig={ecoConfig}
                            onAddEcoDeposit={handleAddEcoDeposit}
                            onUpdateEcoDepositStatus={handleUpdateEcoDepositStatus}
                            onDeleteEcoDeposit={handleDeleteEcoDeposit}
                            onAddEcoCategory={handleAddEcoCategory}
                            onUpdateEcoCategory={handleUpdateEcoCategory}
                            onDeleteEcoCategory={handleDeleteEcoCategory}
                            onAddEcoReward={handleAddEcoReward}
                            onUpdateEcoReward={handleUpdateEcoReward}
                            onDeleteEcoReward={handleDeleteEcoReward}
                            onUpdateEcoRedemptionStatus={handleUpdateEcoRedemptionStatus}
                            onDeleteEcoRedemption={handleDeleteEcoRedemption}
                            onUpdateEcoConfig={handleUpdateEcoConfig}
                            schoolName={localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA'}
                          />
                        )}

                        {activeRole === 'admin' && (
                          <AdminPanel
                            students={sortedStudents}
                            teachers={sortedTeachers}
                            classes={sortedClasses}
                            violationTypes={sortedViolationTypes}
                            violations={violations}
                            attendance={attendance}
                            onQuickAttendance={handleQuickAttendance}
                            schoolTimeConfig={schoolTimeConfig}
                            onUpdateSchoolTimeConfig={handleUpdateSchoolTimeConfig}
                            studentAchievements={studentAchievements}
                            onAddStudentAchievement={handleAddStudentAchievement}
                            onDeleteStudentAchievement={handleDeleteStudentAchievement}
                            onAddStudent={handleAddStudent}
                            onUpdateStudent={handleUpdateStudent}
                            onDeleteStudent={handleDeleteStudent}
                            onAddTeacher={handleAddTeacher}
                            onUpdateTeacher={handleUpdateTeacher}
                            onDeleteTeacher={handleDeleteTeacher}
                            onAddClass={handleAddClass}
                            onUpdateClass={handleUpdateClass}
                            onDeleteClass={handleDeleteClass}
                            onAddViolationType={handleAddViolationType}
                            onDeleteViolationType={handleDeleteViolationType}
                            onResetDatabase={handleResetDatabase}
                            onClearDatabase={handleClearDatabase}
                            examSchedules={examSchedules}
                            examGrades={examGrades}
                            studentSubmissions={studentSubmissions}
                            onAddExamSchedule={handleAddExamSchedule}
                            onUpdateExamSchedule={handleUpdateExamSchedule}
                            onDeleteExamSchedule={handleDeleteExamSchedule}
                            onResetCbtResults={handleResetCbtResults}
                            onAddStudentsBatch={handleAddStudentsBatch}
                            onAddTeachersBatch={handleAddTeachersBatch}
                            teachingJournals={teachingJournals}
                            headmasterName={headmasterName}
                            headmasterLogoRight={headmasterLogoRight}
                            onUpdateHeadmasterName={handleUpdateHeadmasterName}
                            pendingRegistrations={pendingRegistrations}
                            onApproveRegistration={handleApproveRegistration}
                            onRejectRegistration={handleRejectRegistration}
                            onApproveAllRegistrations={handleApproveAllRegistrations}
                            onClearAllPendingRegistrations={handleClearAllPendingRegistrations}
                            onRefreshRegistrations={handleRefreshRegistrations}
                            dbStatus={dbStatus}
                            dbLatency={dbLatency}
                            lastSyncTime={lastSyncTime}
                            isQuotaExceeded={isQuotaExceeded}
                            quotaErrorDetail={quotaErrorDetail}
                            onReconnectDb={checkFirebaseConnection}
                            cbtBypassPin={cbtBypassPin}
                            onUpdateCbtBypassPin={handleUpdateCbtBypassPin}
                            webHomeContent={webHomeContent}
                            onUpdateSocialLinks={handleUpdateSocialLinks}
                            ecoCategories={ecoCategories}
                            ecoDeposits={ecoDeposits}
                            ecoRewards={ecoRewards}
                            ecoRedemptions={ecoRedemptions}
                            ecoConfig={ecoConfig}
                            onAddEcoDeposit={handleAddEcoDeposit}
                            onUpdateEcoDepositStatus={handleUpdateEcoDepositStatus}
                            onDeleteEcoDeposit={handleDeleteEcoDeposit}
                            onAddEcoCategory={handleAddEcoCategory}
                            onUpdateEcoCategory={handleUpdateEcoCategory}
                            onDeleteEcoCategory={handleDeleteEcoCategory}
                            onAddEcoReward={handleAddEcoReward}
                            onUpdateEcoReward={handleUpdateEcoReward}
                            onDeleteEcoReward={handleDeleteEcoReward}
                            onUpdateEcoRedemptionStatus={handleUpdateEcoRedemptionStatus}
                            onDeleteEcoRedemption={handleDeleteEcoRedemption}
                            onUpdateEcoConfig={handleUpdateEcoConfig}
                            permits={studentPermits}
                            onAddPermit={handleAddStudentPermit}
                            onReturnPermit={handleReturnStudentPermit}
                            onDeletePermit={handleDeleteStudentPermit}
                            onAddViolation={handleAddViolation}
                            onDeleteViolation={handleDeleteViolation}
                            adminName={activeUser?.name || 'Administrator'}
                            pkksIndicators={pkksIndicators}
                            pkksEvidences={pkksEvidences}
                            pkksAssessments={pkksAssessments}
                            onSavePkksIndicator={handleSavePkksIndicator}
                            onDeletePkksIndicator={handleDeletePkksIndicator}
                            onResetDefaultPkksIndicators={handleResetDefaultPkksIndicators}
                            onSavePkksEvidence={handleSavePkksEvidence}
                            onDeletePkksEvidence={handleDeletePkksEvidence}
                            alumni={alumni}
                            onSaveAlumni={handleSaveAlumni}
                            onSaveAlumniBatch={handleSaveAlumniBatch}
                            onDeleteAlumni={handleDeleteAlumni}
                            onGraduateStudentsToAlumni={handleGraduateStudentsToAlumni}
                            onSwitchRole={(role, userObj) => {
                              setActiveRole(role as UserRole);
                              if (userObj) {
                                setActiveUser(userObj);
                                localStorage.setItem('siakad_active_user', JSON.stringify(userObj));
                              }
                              localStorage.setItem('siakad_active_role', role);
                            }}
                          />
                        )}

                        {activeRole === 'tendik' && activeUser && (
                          <TendikPanel
                            teacher={activeUser}
                            students={sortedStudents}
                            classes={sortedClasses}
                            pemberkasanSchedules={pemberkasanSchedules}
                            nomorSuratList={nomorSuratList}
                            inventoryItems={inventoryItems}
                            inventoryLoans={inventoryLoans}
                            bosBopReports={bosBopReports}
                            onUpdateStudentKjp={handleUpdateStudentKjp}
                            onBulkUpdateStudentKjp={handleBulkUpdateStudentKjp}
                            onAddPemberkasanSchedule={handleAddPemberkasanSchedule}
                            onDeletePemberkasanSchedule={handleDeletePemberkasanSchedule}
                            onAddNomorSurat={handleAddNomorSurat}
                            onDeleteNomorSurat={handleDeleteNomorSurat}
                            onAddInventoryItem={handleAddInventoryItem}
                            onUpdateInventoryItem={handleUpdateInventoryItem}
                            onDeleteInventoryItem={handleDeleteInventoryItem}
                            onAddInventoryLoan={handleAddInventoryLoan}
                            onUpdateInventoryLoan={handleUpdateInventoryLoan}
                            onDeleteInventoryLoan={handleDeleteInventoryLoan}
                            onAddBosBopReport={handleAddBosBopReport}
                            onUpdateBosBopReport={handleUpdateBosBopReport}
                            onDeleteBosBopReport={handleDeleteBosBopReport}
                            digitalBooks={digitalBooks}
                            libraryBookLoans={libraryBookLoans}
                            onAddDigitalBook={handleAddDigitalBook}
                            onUpdateDigitalBook={handleUpdateDigitalBook}
                            onDeleteDigitalBook={handleDeleteDigitalBook}
                            onAddLibraryBookLoan={handleAddLibraryBookLoan}
                            onUpdateLibraryBookLoan={handleUpdateLibraryBookLoan}
                            onDeleteLibraryBookLoan={handleDeleteLibraryBookLoan}
                            headmasterName={headmasterName}
                            activeTab={tendikTab}
                            onTabChange={setTendikTab}
                          />
                        )}

                        {activeRole === 'pengawas' && activeUser && (
                          <PengawasPanel
                            activeTabOverride={pengawasTab}
                            onTabChange={setPengawasTab}
                            teacher={activeUser}
                            headmasterName={headmasterName}
                            indicators={pkksIndicators}
                            evidences={pkksEvidences}
                            assessments={pkksAssessments}
                            onSaveAssessment={handleSavePkksAssessment}
                            onSaveAssessmentsBatch={handleSavePkksAssessmentsBatch}
                          />
                        )}
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* School Footer */}
              <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-400 space-y-1 shrink-0 mt-auto">
                <p>&copy; 2026 Sistem Administrasi Siswa Terintegrasi (SIAS). Hak Cipta Dilindungi Undang-Undang.</p>
                <p className="flex items-center justify-center gap-1">
                  <Database className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Basis Data Sekolah Sinkron-Aktif Terintegrasi Lokal</span>
                </p>
              </footer>
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      {activeUser && activeRole && (
        <ProfileEditModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
          activeUser={activeUser}
          activeRole={activeRole}
          classes={sortedClasses}
          onSave={handleSaveProfile}
        />
      )}

      <RegisterModal
        isOpen={isRegisterModalOpen}
        onClose={() => setIsRegisterModalOpen(false)}
        onRegister={handleRegisterUser}
        classes={sortedClasses}
        students={sortedStudents}
        teachers={sortedTeachers}
        pendingRegistrations={pendingRegistrations}
      />

      {/* Confirmation Modal when user clicks School Logo from active SIAS session */}
      <ReturnToWebConfirmModal
        isOpen={isReturnToWebModalOpen}
        onClose={() => setIsReturnToWebModalOpen(false)}
        activeUser={activeUser}
        activeRole={activeRole}
        schoolLogo={webHomeContent?.schoolLogo || localStorage.getItem('siakad_logo_right') || ''}
        onLogoutAndGoToWeb={() => {
          handleLogout();
          setPageMode('landing');
          setPublicTab('beranda');
          setIsReturnToWebModalOpen(false);
        }}
        onStayInDashboard={() => setIsReturnToWebModalOpen(false)}
        onViewWebKeepLogin={() => {
          setPageMode('landing');
          setPublicTab('beranda');
          setIsReturnToWebModalOpen(false);
        }}
      />

      {/* Global Scroll Navigator for long content across all roles and public website */}
      <ScrollNavigator
        activeRole={activeRole || undefined}
        activeTab={
          pageMode === 'landing' ? publicTab :
          !activeRole ? 'portal' :
          activeRole === 'admin' ? (adminTabOverride || 'ringkasan') :
          activeRole === 'siswa' ? siswaTab :
          activeRole === 'orang_tua' ? orangTuaTab :
          activeRole === 'guru' ? guruTab :
          activeRole === 'wali_kelas' ? waliKelasTab :
          activeRole === 'bk' ? bkTab :
          activeRole === 'piket' ? piketTab :
          activeRole === 'guru_wali' ? guruWaliTab :
          activeRole === 'tendik' ? tendikTab : undefined
        }
        onSelectTab={(tabId) => {
          if (pageMode === 'landing') {
            if (tabId === 'portal') {
              navigateToLoginPortal();
            } else {
              setPublicTab(tabId as any);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }
          else if (!activeRole) {
            if (tabId === 'beranda') {
              navigateToLandingPage(undefined, 'beranda');
            }
          }
          else if (activeRole === 'admin') setAdminTabOverride(tabId as any);
          else if (activeRole === 'siswa') setSiswaTab(tabId as any);
          else if (activeRole === 'orang_tua') setOrangTuaTab(tabId as any);
          else if (activeRole === 'guru') setGuruTab(tabId as any);
          else if (activeRole === 'wali_kelas') setWaliKelasTab(tabId as any);
          else if (activeRole === 'bk') setBkTab(tabId as any);
          else if (activeRole === 'piket') setPiketTab(tabId as any);
          else if (activeRole === 'guru_wali') setGuruWaliTab(tabId as any);
          else if (activeRole === 'tendik') setTendikTab(tabId as any);
        }}
        availableTabs={
          pageMode === 'landing' ? [
            { id: 'beranda', label: 'Beranda Sekolah', icon: School },
            { id: 'berita', label: 'Berita & Pengumuman', icon: Globe },
            { id: 'akademik', label: 'Akademik & Kurikulum', icon: BookOpen },
            { id: 'kesiswaan', label: 'Kesiswaan & Ekskul', icon: GraduationCap },
            { id: 'sarpras', label: 'Sarana & Prasarana', icon: Database },
            { id: 'portal', label: 'Portal Masuk SIAS', icon: ShieldCheck }
          ] :
          !activeRole ? [
            { id: 'portal', label: 'Portal Masuk SIAS', icon: ShieldCheck },
            { id: 'beranda', label: 'Kembali ke Web', icon: School }
          ] :
          activeRole === 'admin' ? [
            { id: 'ringkasan', label: 'Statistik', icon: TrendingUp },
            { id: 'siswa', label: 'Data Siswa', icon: Users },
            { id: 'alumni', label: 'Kelola Alumni', icon: GraduationCap },
            { id: 'guru', label: 'Data Guru', icon: Shield },
            { id: 'izin-siswa', label: 'Izin Siswa & Toilet', icon: DoorOpen },
            { id: 'eco-tiket', label: 'ECo-Tiket', icon: Leaf },
            { id: 'database-settings', label: 'Kelas & DB', icon: Database },
            { id: 'setting-cbt', label: 'Jadwal CBT', icon: FileCheck },
            { id: 'validasi-akun', label: 'Validasi Akun', icon: UserCheck },
            { id: 'kelola-web', label: 'Konten Web', icon: Globe },
            { id: 'prestasi', label: 'Prestasi', icon: Award },
            { id: 'setting-sertifikat', label: 'Sertifikat', icon: ShieldCheck },
            { id: 'setting-kartu-pelajar', label: 'Kartu Pelajar', icon: CreditCard }
          ] :
          activeRole === 'siswa' ? [
            { id: 'profil', label: 'Profil Lengkap', icon: User },
            { id: 'elearning', label: 'E-Learning', icon: BookOpen },
            { id: 'perpus-digital', label: 'Perpus Digital', icon: Library },
            { id: 'eco-tiket', label: 'ECo-Tiket', icon: Leaf },
            { id: 'absensi', label: 'Absen Hari Ini', icon: Calendar },
            { id: 'cbt-ujian', label: 'CBT & Ujian', icon: FileCheck },
            { id: 'pelanggaran', label: 'Pelanggaran', icon: AlertTriangle },
            { id: 'catatan', label: 'Catatan Wali & BK', icon: FileText }
          ] :
          activeRole === 'orang_tua' ? [
            { id: 'profil', label: 'Profil Siswa', icon: User },
            { id: 'absensi', label: 'Absensi Siswa', icon: Calendar },
            { id: 'pelanggaran', label: 'Pelanggaran Siswa', icon: AlertTriangle },
            { id: 'catatan', label: 'Catatan Guru & BK', icon: FileText },
            { id: 'komunikasi', label: 'Hubungi Sekolah', icon: MessageSquare }
          ] :
          activeRole === 'guru' ? [
            { id: 'presensi', label: 'Presensi Kelas', icon: UserCheck },
            { id: 'izin-siswa', label: 'Izin Siswa', icon: DoorOpen },
            { id: 'eco-tiket', label: 'ECo-Tiket', icon: Leaf },
            { id: 'pelanggaran', label: 'Input Pelanggaran', icon: AlertTriangle },
            { id: 'riwayat', label: 'Riwayat Laporan', icon: Search },
            { id: 'verifikasi-mandiri', label: 'Verifikasi Absensi', icon: Check },
            { id: 'jurnal-harian', label: 'Jurnal Mengajar', icon: Save },
            { id: 'jadwal-ujian', label: 'Jadwal Ujian', icon: Calendar },
            { id: 'bank-soal', label: 'Bank Soal CBT', icon: Database },
            { id: 'guru-wali-view', label: 'Pendampingan Wali', icon: GraduationCap }
          ] :
          activeRole === 'wali_kelas' ? [
            { id: 'beranda', label: 'Beranda Kelas', icon: GraduationCap },
            { id: 'catatan', label: 'Catatan & Masukan', icon: FileText },
            { id: 'pesan', label: 'Pesan Orang Tua', icon: MessageSquare }
          ] :
          activeRole === 'bk' ? [
            { id: 'beranda', label: 'Beranda Konseling', icon: HeartHandshake },
            { id: 'bimbingan', label: 'Bimbingan Siswa', icon: Search },
            { id: 'jurnal', label: 'Jurnal Bimbingan', icon: FileText },
            { id: 'jadwal', label: 'Jadwal Bimbingan', icon: Calendar },
            { id: 'pesan', label: 'Pesan Orang Tua', icon: MessageSquare }
          ] :
          activeRole === 'piket' ? [
            { id: 'izin-siswa', label: 'Izin Siswa & Toilet', icon: DoorOpen },
            { id: 'eco-tiket', label: 'ECo-Tiket', icon: Leaf },
            { id: 'pintu-depan', label: 'Pintu Depan', icon: School },
            { id: 'absensi-piket', label: 'Absensi Siswa', icon: Calendar },
            { id: 'guru-absen', label: 'Guru Piket/Izin', icon: Users },
            { id: 'kejadian-piket', label: 'Jurnal Kejadian', icon: FileText },
            { id: 'verifikasi-mandiri', label: 'Verifikasi Absensi', icon: Check }
          ] :
          activeRole === 'guru_wali' ? [
            { id: 'beranda', label: 'Beranda Wali', icon: GraduationCap },
            { id: 'bimbingan', label: 'Laporan Absensi', icon: FileText },
            { id: 'bimbingan-bk', label: 'Bimbingan Konseling', icon: HeartHandshake },
            { id: 'bakat-minat', label: 'Bakat & Minat', icon: Award },
            { id: 'pesan', label: 'Pesan Orang Tua', icon: MessageSquare }
          ] :
          activeRole === 'tendik' ? [
            { id: 'ringkasan', label: 'Info Grafik & Ringkasan', icon: TrendingUp },
            { id: 'perpus-digital', label: 'Perpus Digital & Pinjaman', icon: Library },
            { id: 'kjp', label: 'Siswa Penerima KJP', icon: CreditCard },
            { id: 'pemberkasan', label: 'Jadwal Pemberkasan', icon: FileCheck },
            { id: 'nomor-surat', label: 'Agenda Nomor Surat', icon: FileText },
            { id: 'inventaris', label: 'Inventarisir Barang', icon: Package },
            { id: 'peminjaman-barang', label: 'Peminjaman Barang', icon: ClipboardList },
            { id: 'bos-bop', label: 'Laporan BOS & BOP', icon: DollarSign }
          ] : []
        }
      />
    </div>
    </MotionConfig>
  );
}
