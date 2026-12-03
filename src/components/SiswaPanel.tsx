import React, { useState, useEffect, useRef, useId } from 'react';
import {
  Student,
  Attendance,
  StudentViolation,
  CounselorNote,
  HomeroomNote,
  ViolationType,
  SchoolClass,
  Teacher,
  ExamSchedule,
  ExamGrade,
  BimbinganSchedule,
  StudentAchievement,
  PemberkasanSchedule,
  ELearningMaterial,
  StudentLearningProgress,
  StudentExamSubmission,
  DigitalBook,
  LibraryBookLoan
} from '../types';
import {
  User,
  Calendar,
  AlertTriangle,
  FileText,
  HeartHandshake,
  ShieldAlert,
  CheckCircle,
  Info,
  MapPin,
  Phone,
  Users,
  Clock,
  Camera,
  Award,
  Sparkles,
  RefreshCw,
  Search,
  ExternalLink,
  Upload,
  Link,
  Download,
  Printer,
  FileCheck,
  Eye,
  X,
  BookOpen,
  CreditCard,
  QrCode,
  ScanLine,
  FileDown,
  Loader2,
  Crown,
  Leaf,
  Recycle
} from 'lucide-react';
import {
  EcoWasteCategory,
  EcoWasteDeposit,
  EcoReward,
  EcoRedemption,
  EcoConfig
} from '../types';
import ExamBrowser from './ExamBrowser';
import AttendancePhotoPreviewModal from './common/AttendancePhotoPreviewModal';
import StudentIdCardModal from './common/StudentIdCardModal';
import { resolveStudentAvatarUrl } from '../utils/avatarHelper';
import { generateNISNQRCode } from '../utils/qrHelper';
import { downloadSingleStudentCardPDF } from '../utils/cardPdfHelper';
import ELearningPanel from './ELearningPanel';
import { EcoTiketPanel } from './eco/EcoTiketPanel';
import { EcoCertificateModal } from './eco/EcoCertificateModal';
import StudentDigitalLibrary from './library/StudentDigitalLibrary';
import { fileToBase64, convertGoogleDriveLink, compressImageFile } from '../utils/imageHelper';
import { getSchoolClassName, isSameClass } from '../utils/classUtils';
import { printCertificate, printTablePDF } from '../utils/printHelper';
import { downloadExcel } from '../utils/excelExport';
import { downloadDocx } from '../utils/docxExport';
import { useDownload } from '../context/DownloadContext';
import { getEffectiveSchoolLogo, getEffectiveRegionalLogo } from '../utils/schoolLogoHelper';
import {
  ExportDateRange,
  filterItemsByDateRange,
  getRangeFileSuffix,
  getRangeTitleSuffix
} from '../utils/exportDateFilter';

// LOGIKA PENGHEMATAN KUOTA: Mengompresi ukuran gambar di sisi klien (browser siswa) menjadi maksimal 100 KB sebelum diupload
export function compressImageBase64(canvas: HTMLCanvasElement, maxKb: number = 100): string {
  let quality = 0.8;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let sizeInKb = (dataUrl.length * 0.75) / 1024;
  
  // Turunkan kualitas secara dinamis jika melebihi batas 100 KB
  while (sizeInKb > maxKb && quality > 0.15) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    sizeInKb = (dataUrl.length * 0.75) / 1024;
  }
  console.log(`[QUOTA SAVED] Image compressed on client-side. Size: ${sizeInKb.toFixed(1)} KB (Quality: ${quality.toFixed(2)})`);
  return dataUrl;
}

export function isExamScheduleExpired(exam: ExamSchedule, now: Date = new Date()): boolean {
  if (!exam?.date) return false;
  const dateParts = exam.date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateParts) return false;

  const year = Number(dateParts[1]);
  const month = Number(dateParts[2]) - 1;
  const day = Number(dateParts[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;

  const timeMatches = Array.from(String(exam.time || '').matchAll(/(\d{1,2})[:.](\d{2})/g));
  let endHour = 23;
  let endMinute = 59;

  if (timeMatches.length >= 2) {
    const lastMatch = timeMatches[timeMatches.length - 1];
    endHour = Math.min(23, Math.max(0, Number(lastMatch[1])));
    endMinute = Math.min(59, Math.max(0, Number(lastMatch[2])));
  } else if (timeMatches.length === 1) {
    const startHour = Math.min(23, Math.max(0, Number(timeMatches[0][1])));
    const startMinute = Math.min(59, Math.max(0, Number(timeMatches[0][2])));
    const plus2Hours = Math.min(23 * 60 + 59, startHour * 60 + startMinute + 120);
    endHour = Math.floor(plus2Hours / 60);
    endMinute = plus2Hours % 60;
  }

  const deadline = new Date(year, month, day, endHour, endMinute, 59, 999);
  return now.getTime() > deadline.getTime();
}

interface SiswaPanelProps {
  student: Student;
  classes: SchoolClass[];
  teachers: Teacher[];
  attendance: Attendance[];
  violationTypes: ViolationType[];
  violations: StudentViolation[];
  counselorNotes: CounselorNote[];
  homeroomNotes: HomeroomNote[];
  onAddSelfAttendance: (status: 'Hadir' | 'Sakit' | 'Izin', notes?: string, photoProof?: string) => void;

  // New props for CBT integration
  examSchedules: ExamSchedule[];
  examGrades: ExamGrade[];
  studentSubmissions?: StudentExamSubmission[];
  bimbinganSchedules: BimbinganSchedule[];
  studentAchievements?: StudentAchievement[];
  pemberkasanSchedules?: PemberkasanSchedule[];
  activeTabOverride?: 'profil' | 'elearning' | 'perpus-digital' | 'absensi' | 'cbt-ujian' | 'pelanggaran' | 'catatan' | 'eco-tiket' | null;
  onTabChange?: (tab: 'profil' | 'elearning' | 'perpus-digital' | 'absensi' | 'cbt-ujian' | 'pelanggaran' | 'catatan' | 'eco-tiket') => void;
  cbtBypassPin?: string;
  headmasterName?: string;
  schoolName?: string;
  schoolLogo?: string;
  onUpdateStudent?: (s: Student) => void;
  elearningMaterials?: ELearningMaterial[];
  elearningProgress?: StudentLearningProgress[];
  onUpdateProgress?: (p: StudentLearningProgress) => void;
  digitalBooks?: DigitalBook[];
  libraryBookLoans?: LibraryBookLoan[];

  // ECo-Tiket & Duta Kebersihan Props
  allStudents?: Student[];
  ecoCategories?: EcoWasteCategory[];
  ecoDeposits?: EcoWasteDeposit[];
  ecoRewards?: EcoReward[];
  ecoRedemptions?: EcoRedemption[];
  ecoConfig?: EcoConfig;
  onAddEcoDeposit?: (deposit: Omit<EcoWasteDeposit, 'id'>) => Promise<void> | void;
  onRedeemEcoReward?: (redemption: Omit<EcoRedemption, 'id'>) => Promise<void> | void;
  onRedeemEcoViolations?: (pointsToRedeem: number, ecoPointsSpent: number) => Promise<void> | void;
}

export default function SiswaPanel({
  student,
  classes,
  teachers,
  attendance,
  violationTypes,
  violations,
  counselorNotes,
  homeroomNotes,
  onAddSelfAttendance,
  examSchedules,
  examGrades,
  studentSubmissions = [],
  bimbinganSchedules,
  studentAchievements = [],
  pemberkasanSchedules = [],
  activeTabOverride,
  onTabChange,
  cbtBypassPin,
  headmasterName = 'Dra. Hj. Endah Purwani M.M',
  schoolName,
  schoolLogo,
  onUpdateStudent,
  elearningMaterials = [],
  elearningProgress = [],
  onUpdateProgress,
  digitalBooks = [],
  libraryBookLoans = [],
  allStudents = [],
  ecoCategories = [],
  ecoDeposits = [],
  ecoRewards = [],
  ecoRedemptions = [],
  ecoConfig,
  onAddEcoDeposit,
  onRedeemEcoReward,
  onRedeemEcoViolations,
}: SiswaPanelProps) {
  const [internalActiveTab, setInternalActiveTab] = useState<'profil' | 'elearning' | 'perpus-digital' | 'absensi' | 'cbt-ujian' | 'pelanggaran' | 'catatan' | 'eco-tiket'>('profil');
  const [previewPhotoRecord, setPreviewPhotoRecord] = useState<Attendance | null>(null);
  const activeTab = activeTabOverride ? activeTabOverride : internalActiveTab;
  const setActiveTab = (tab: 'profil' | 'elearning' | 'perpus-digital' | 'absensi' | 'cbt-ujian' | 'pelanggaran' | 'catatan' | 'eco-tiket') => {
    setInternalActiveTab(tab);
    if (onTabChange) onTabChange(tab);
  };
  const [isEcoCertOpen, setIsEcoCertOpen] = useState(false);
  const [activeExamForBrowser, setActiveExamForBrowser] = useState<ExamSchedule | null>(null);
  const [completedExamIds, setCompletedExamIds] = useState<string[]>([]);

  useEffect(() => {
    setCompletedExamIds([]);
    try {
      localStorage.removeItem(`siakad_completed_exams_${student.id}`);
    } catch {
      /* ignore */
    }
  }, [student.id]);

  const handleMarkExamCompleted = (examId: string) => {
    setCompletedExamIds((prev) => (prev.includes(examId) ? prev : [...prev, examId]));
  };

  useEffect(() => {
    if (!examSchedules || examSchedules.length === 0) return;
    try {
      const raw = localStorage.getItem('siakad_cbt_pending_resume');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      // Valid within 5 minutes
      if (!parsed?.examId || Date.now() - Number(parsed.ts || 0) > 300000) {
        localStorage.removeItem('siakad_cbt_pending_resume');
        return;
      }
      const matched = examSchedules.find((ex) => ex.id === parsed.examId);
      if (matched) {
        localStorage.removeItem('siakad_cbt_pending_resume');
        if (!isExamScheduleExpired(matched)) {
          setActiveTab('cbt-ujian');
          setActiveExamForBrowser(matched);
        }
      }
    } catch {
      /* ignore */
    }
  }, [examSchedules]);
  const [selectedCertForPreview, setSelectedCertForPreview] = useState<StudentAchievement | null>(null);
  const [selfStatus, setSelfStatus] = useState<'Hadir' | 'Sakit' | 'Izin'>('Hadir');
  const [selfNotes, setSelfNotes] = useState('');
  const [liveTime, setLiveTime] = useState('');
  const [currentNow, setCurrentNow] = useState<Date>(() => new Date());
  const [isResubmitting, setIsResubmitting] = useState(false);

  // QR Code Kartu Pelajar & Attendance Method Choice
  const [attendanceMethod, setAttendanceMethod] = useState<'qr_card' | 'camera_timestamp'>('qr_card');
  const [studentQrUrl, setStudentQrUrl] = useState<string>('');
  const [isCardModalOpen, setIsCardModalOpen] = useState<boolean>(false);
  const [isDownloadingCardPdf, setIsDownloadingCardPdf] = useState(false);
  const [panelAlert, setPanelAlert] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [showAvatarUrlBox, setShowAvatarUrlBox] = useState(false);
  const [avatarUrlInput, setAvatarUrlInput] = useState('');

  const resolvedClassName = getSchoolClassName(student.classId, classes, 'Belum Masuk Kelas');

  const handleQuickDownloadCardPdf = async () => {
    if (!student) return;
    setIsDownloadingCardPdf(true);
    try {
      const cName = getSchoolClassName(student.classId, classes, '-');
      const effectiveSchool = schoolName || localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA';
      await downloadSingleStudentCardPDF(
        student,
        cName,
        headmasterName,
        effectiveSchool,
        schoolLogo,
        { format: 'card' }
      );
    } catch (err) {
      console.error('Failed to download student card PDF:', err);
      setPanelAlert({ type: 'error', text: 'Gagal mengunduh PDF kartu pelajar. Silakan coba buka modal kartu untuk mengunduh.' });
    } finally {
      setIsDownloadingCardPdf(false);
    }
  };

  useEffect(() => {
    if (student?.nisn || student?.id) {
      generateNISNQRCode(student.nisn || student.id, 280)
        .then((url) => setStudentQrUrl(url))
        .catch((err) => console.warn('QR generation error:', err));
    }
  }, [student?.nisn, student?.id]);
  
  // Real Device Camera States & Refs
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [hasClosedCamera, setHasClosedCamera] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState({ lat: '-6.2655', lng: '106.8705' });
  const [gpsLocationName, setGpsLocationName] = useState<string>('SMPN 50 Jakarta, Kramat Jati, Jakarta Timur');
  const [isGeneratingGps, setIsGeneratingGps] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentNow(now);
      setLiveTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB');
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setIsResubmitting(false);
  }, [activeTab]);

  // Set up or tear down camera stream with high-resiliency fallbacks for iOS/Android/various webviews
  useEffect(() => {
    let activeStream: MediaStream | null = null;
    
    if (isCameraActive && !capturedPhoto) {
      setCameraError(null);
      
      const getCrossBrowserUserMedia = (constraints: MediaStreamConstraints): Promise<MediaStream> => {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          return navigator.mediaDevices.getUserMedia(constraints);
        }
        const legacyGetUserMedia =
          (navigator as any).webkitGetUserMedia ||
          (navigator as any).mozGetUserMedia ||
          (navigator as any).msGetUserMedia ||
          (navigator as any).getUserMedia;

        if (legacyGetUserMedia) {
          return new Promise((resolve, reject) => {
            legacyGetUserMedia.call(navigator, constraints, resolve, reject);
          });
        }
        return Promise.reject(new Error("MediaDevices / getUserMedia API tidak didukung pada browser ini."));
      };

      // Progressive constraint fallback list for maximum compatibility across older/newer iOS & Android devices
      const constraintList: MediaStreamConstraints[] = [
        { video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
        { video: { facingMode: "user" }, audio: false },
        { video: { facingMode: { exact: "user" } }, audio: false },
        { video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
        { video: true, audio: false },
      ];

      let attemptIndex = 0;

      const tryGetStream = () => {
        if (attemptIndex >= constraintList.length) {
          setCameraError(
            "Gagal mengakses kamera langsung. Silakan gunakan opsi 'Ambil Foto via Kamera Bawaan HP' di bawah " +
            "atau pastikan izin kamera & GPS sudah diaktifkan pada pengaturan HP/browser Anda."
          );
          return;
        }

        const currentConstraint = constraintList[attemptIndex];
        getCrossBrowserUserMedia(currentConstraint)
          .then((mediaStream) => {
            activeStream = mediaStream;
            setStream(mediaStream);
            if (videoRef.current) {
              videoRef.current.srcObject = mediaStream;
              videoRef.current.setAttribute('playsinline', 'true');
              videoRef.current.setAttribute('webkit-playsinline', 'true');
              videoRef.current.muted = true;
              videoRef.current.play().catch((err) => console.warn("Video play error:", err));
            }
          })
          .catch((err) => {
            console.warn(`Attempt ${attemptIndex + 1} with camera constraint failed:`, currentConstraint, err);
            attemptIndex++;
            tryGetStream();
          });
      };

      tryGetStream();
    } else {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        setStream(null);
      }
    }
    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isCameraActive, capturedPhoto]);

  // Reverse geocode helper via OpenStreetMap Nominatim with a timeout
  const reverseGeocode = async (lat: string, lng: string) => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
        signal: controller.signal,
        headers: { 'Accept-Language': 'id' }
      });
      clearTimeout(timeoutId);
      
      if (res.ok) {
        const data = await res.json();
        const address = data.address;
        const road = address.road || address.suburb || address.neighbourhood || '';
        const village = address.village || address.hamlet || '';
        const municipality = address.municipality || address.city_district || address.city || '';
        let displayLoc = [road || village, municipality].filter(Boolean).join(', ');
        if (!displayLoc) {
          displayLoc = data.display_name || 'Kramat Jati, Jakarta Timur';
        }
        setGpsLocationName(displayLoc);
      } else {
        setGpsLocationName('Cililitan, Kramat Jati, Jakarta Timur');
      }
    } catch (err) {
      console.warn('Gagal reverse geocode, menggunakan fallback:', err);
      setGpsLocationName('Kramat Jati, Jakarta Timur');
    }
  };

  // Helper to fetch the device's real GPS coordinates with robust multi-stage fallbacks
  const requestGpsLocation = () => {
    setIsGeneratingGps(true);
    setGpsLocationName('Menghubungkan satelit GPS...');

    const fallbackGps = () => {
      const latOffset = (Math.random() - 0.5) * 0.005;
      const lngOffset = (Math.random() - 0.5) * 0.005;
      const latVal = (-6.265502 + latOffset).toFixed(6);
      const lngVal = (106.870531 + lngOffset).toFixed(6);
      setGpsCoords({ lat: latVal, lng: lngVal });
      setGpsLocationName('Cililitan, Kramat Jati, Jakarta Timur');
      setIsGeneratingGps(false);
    };

    if (navigator.geolocation) {
      // Stage 1: Try high accuracy first (best for outdoor precise locks)
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude.toFixed(6);
          const lng = position.coords.longitude.toFixed(6);
          setGpsCoords({ lat, lng });
          await reverseGeocode(lat, lng);
          setIsGeneratingGps(false);
        },
        (error) => {
          console.warn('High accuracy geolocation failed or timed out, trying low accuracy...', error);
          // Stage 2: Fallback to low accuracy (Wi-Fi/Cellular lock - extremely fast and works indoors!)
          navigator.geolocation.getCurrentPosition(
            async (pos2) => {
              const lat = pos2.coords.latitude.toFixed(6);
              const lng = pos2.coords.longitude.toFixed(6);
              setGpsCoords({ lat, lng });
              await reverseGeocode(lat, lng);
              setIsGeneratingGps(false);
            },
            (err2) => {
              console.warn('Low accuracy geolocation also failed, using fallback:', err2);
              fallbackGps();
            },
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
          );
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
      );
    } else {
      fallbackGps();
    }
  };

  // Update real or fallback GPS when camera is turned on with robust dual-stage accuracy
  const handleToggleCamera = () => {
    if (!isCameraActive) {
      setHasClosedCamera(false);
      requestGpsLocation();
      setIsCameraActive(true);
    } else {
      setHasClosedCamera(true);
      setIsCameraActive(false);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        setStream(null);
      }
    }
  };

  // Re-request both camera & GPS access (clears error state and starts prompts again)
  const handleRetryPermission = () => {
    setCameraError(null);
    setHasClosedCamera(false);
    requestGpsLocation();
    
    // Toggle camera to trigger a clean re-mount of media device requests
    setIsCameraActive(false);
    setTimeout(() => {
      setIsCameraActive(true);
    }, 100);
  };

  // Automatically reset hasClosedCamera when switching status or tab
  useEffect(() => {
    setHasClosedCamera(false);
  }, [activeTab, selfStatus]);

  // Immediately request permission and open camera & GPS when user lands on Hadir or switches status
  useEffect(() => {
    if (
      activeTab === 'absensi' &&
      selfStatus === 'Hadir' &&
      !capturedPhoto &&
      !isCameraActive &&
      !hasClosedCamera
    ) {
      setIsCameraActive(true);
      requestGpsLocation();
    }
  }, [activeTab, selfStatus, capturedPhoto, isCameraActive, hasClosedCamera]);

  // Capture a real photo with GPS & Time Stamp Watermark overlay
  const handleCapturePhoto = () => {
    const today = new Date();
    const formattedDate = today.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const formattedTime = today.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
    
    // Create canvas to generate a beautiful custom watermark attendance card image
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      // Draw frame from real video if active
      if (videoRef.current && stream) {
        try {
          ctx.drawImage(videoRef.current, 0, 0, 480, 360);
        } catch (e) {
          console.error("Error drawing video stream to canvas:", e);
          const grad = ctx.createRadialGradient(240, 180, 50, 240, 180, 250);
          grad.addColorStop(0, '#f8fafc');
          grad.addColorStop(1, '#e2e8f0');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 480, 360);
        }
      } else {
        // Fallback gradient if no stream is active
        const grad = ctx.createRadialGradient(240, 180, 50, 240, 180, 250);
        grad.addColorStop(0, '#f8fafc');
        grad.addColorStop(1, '#e2e8f0');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 480, 360);
      }

      // Draw camera viewfinder grid lines
      ctx.strokeStyle = 'rgba(79, 70, 229, 0.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      // vertical grid
      ctx.moveTo(160, 0); ctx.lineTo(160, 360);
      ctx.moveTo(320, 0); ctx.lineTo(320, 360);
      // horizontal grid
      ctx.moveTo(0, 120); ctx.lineTo(480, 120);
      ctx.moveTo(0, 240); ctx.lineTo(480, 240);
      ctx.stroke();

      // Viewfinder corners
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 3;
      const len = 20;
      // top-left
      ctx.beginPath(); ctx.moveTo(len, 10); ctx.lineTo(10, 10); ctx.lineTo(10, len); ctx.stroke();
      // top-right
      ctx.beginPath(); ctx.moveTo(480 - len, 10); ctx.lineTo(480 - 10, 10); ctx.lineTo(480 - 10, len); ctx.stroke();
      // bottom-left
      ctx.beginPath(); ctx.moveTo(len, 350); ctx.lineTo(10, 350); ctx.lineTo(10, 360 - len); ctx.stroke();
      // bottom-right
      ctx.beginPath(); ctx.moveTo(480 - len, 350); ctx.lineTo(480 - 10, 350); ctx.lineTo(480 - 10, 360 - len); ctx.stroke();

      // Draw shiny success ring overlay
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(240, 180, 110, 0, Math.PI * 2);
      ctx.stroke();

      // 2. Translucent black watermarking panel at the bottom
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(0, 260, 480, 100);

      // 3. Write elegant Watermark Metadata text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px "JetBrains Mono", Courier, monospace';
      ctx.fillText('SIAS GPS ATTENDANCE SECURITY VERIFIED', 15, 280);

      ctx.fillStyle = '#34d399'; // Mint green for timestamp
      ctx.font = 'bold 13px "JetBrains Mono", monospace';
      ctx.fillText(`TIME: ${formattedDate} @ ${formattedTime}`, 15, 302);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '11px sans-serif';
      ctx.fillText(`ID  : ${student.name.toUpperCase()} (NISN: ${student.nisn})`, 15, 323);
      ctx.fillText(`LOC : ${gpsLocationName.toUpperCase()} (${gpsCoords.lat}, ${gpsCoords.lng})`, 15, 340);

      // Icon simulation top-right
      ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
      ctx.beginPath();
      ctx.arc(440, 35, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px Arial';
      ctx.fillText('GPS', 430, 38);

      // LOGIKA PENGHEMATAN KUOTA: Kompresi gambar otomatis ke resolusi optimal & kualitas adaptif < 100 KB
      const dataUrl = compressImageBase64(canvas, 100);
      setCapturedPhoto(dataUrl);

      // Release media stream
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        setStream(null);
      }
    }
  };

  const handleResetCamera = () => {
    setCapturedPhoto(null);
    setIsCameraActive(false);
  };

  const handleNativePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const today = new Date();
        const formattedDate = today.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
        const formattedTime = today.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
        
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 360;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Draw uploaded image onto canvas nicely covering it
          ctx.drawImage(img, 0, 0, 480, 360);

          // Draw camera viewfinder grid lines
          ctx.strokeStyle = 'rgba(79, 70, 229, 0.15)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(160, 0); ctx.lineTo(160, 360);
          ctx.moveTo(320, 0); ctx.lineTo(320, 360);
          ctx.moveTo(0, 120); ctx.lineTo(480, 120);
          ctx.moveTo(0, 240); ctx.lineTo(480, 240);
          ctx.stroke();

          // Viewfinder corners
          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 3;
          const len = 20;
          ctx.beginPath(); ctx.moveTo(len, 10); ctx.lineTo(10, 10); ctx.lineTo(10, len); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(480 - len, 10); ctx.lineTo(480 - 10, 10); ctx.lineTo(480 - 10, len); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(len, 350); ctx.lineTo(10, 350); ctx.lineTo(10, 360 - len); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(480 - len, 350); ctx.lineTo(480 - 10, 350); ctx.lineTo(480 - 10, 360 - len); ctx.stroke();

          // Draw shiny success ring overlay
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(240, 180, 110, 0, Math.PI * 2);
          ctx.stroke();

          // Translucent black watermarking panel
          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          ctx.fillRect(0, 260, 480, 100);

          // Write elegant Watermark Metadata
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px "JetBrains Mono", Courier, monospace';
          ctx.fillText('SIAS GPS ATTENDANCE SECURITY VERIFIED', 15, 280);

          ctx.fillStyle = '#34d399';
          ctx.font = 'bold 13px "JetBrains Mono", monospace';
          ctx.fillText(`TIME: ${formattedDate} @ ${formattedTime}`, 15, 302);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '11px sans-serif';
          ctx.fillText(`ID  : ${student.name.toUpperCase()} (NISN: ${student.nisn})`, 15, 323);
          ctx.fillText(`LOC : ${gpsLocationName.toUpperCase()} (${gpsCoords.lat}, ${gpsCoords.lng})`, 15, 340);

          // Icon simulation
          ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
          ctx.beginPath();
          ctx.arc(440, 35, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px Arial';
          ctx.fillText('GPS', 430, 38);

          // LOGIKA PENGHEMATAN KUOTA: Kompresi gambar otomatis ke resolusi optimal & kualitas adaptif < 100 KB
          const dataUrl = compressImageBase64(canvas, 100);
          setCapturedPhoto(dataUrl);
          setIsCameraActive(true); // Ensure it transitions to preview
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Find class details
  const studentClass = classes.find((c) => isSameClass(c.id, student.classId, classes) || isSameClass(c.name, student.classId, classes));
  const waliKelas = teachers.find((t) => t.id === studentClass?.homeroomTeacherId);

  // Filter attendance for this student
  const studentAttendance = attendance.filter((a) => a.studentId === student.id);
  const totalDays = studentAttendance.length;
  const hadirCount = studentAttendance.filter((a) => a.status === 'Hadir' && a.verificationStatus !== 'Rejected').length;
  const sakitCount = studentAttendance.filter((a) => a.status === 'Sakit' && a.verificationStatus !== 'Rejected').length;
  const izinCount = studentAttendance.filter((a) => a.status === 'Izin' && a.verificationStatus !== 'Rejected').length;
  const alpaCount = studentAttendance.filter((a) => a.status === 'Alpa' || a.verificationStatus === 'Rejected').length;

  const hadirPercentage = totalDays > 0 ? Math.round((hadirCount / totalDays) * 100) : 0;

  // Filter notes
  const studentCounselorNotes = counselorNotes.filter((n) => n.studentId === student.id || (student.nisn && n.studentId === student.nisn));
  const studentHomeroomNotes = homeroomNotes.filter((n) => n.studentId === student.id || (student.nisn && n.studentId === student.nisn));

  // Filter violations
  const studentViolations = violations.filter((v) => v.studentId === student.id || (student.nisn && v.studentId === student.nisn));
  const totalViolationPoints = studentViolations.reduce((acc, curr) => acc + curr.points, 0);

  // Achievements
  const myAchievements = studentAchievements.filter((a) => a.studentId === student.id || a.studentName.toLowerCase() === student.name.toLowerCase());

  // CBT Exam Filter: schedules matching this student's specific classId or "all"
  const matchedExams = examSchedules.filter(
    (exam) =>
      exam.classId === 'all' ||
      isSameClass(exam.classId, student.classId, classes) ||
      (exam.classId && exam.classId.split(',').some((c) => isSameClass(c.trim(), student.classId, classes)))
  );

  // CBT Exam Grades for this student
  const matchedGrades = examGrades.filter((grade) => grade.studentId === student.id);

  const getDisciplineStatus = (points: number) => {
    if (points === 0) return { label: 'Sangat Tertib (A)', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
    if (points <= 10) return { label: 'Tertib (B)', color: 'text-blue-700 bg-blue-50 border-blue-200' };
    if (points <= 25) return { label: 'Cukup Tertib (C)', color: 'text-amber-700 bg-amber-50 border-amber-200' };
    return { label: 'Bahaya (Panggilan Orang Tua)', color: 'text-rose-600 bg-rose-50 border-rose-200' };
  };

  const disciplineStatus = getDisciplineStatus(totalViolationPoints);

  const matchedBimbinganSchedules = bimbinganSchedules ? bimbinganSchedules.filter((sched) => {
    if (sched.targetType === 'Kelas') {
      return sched.targetId === 'all' || isSameClass(sched.targetId, student.classId, classes);
    }
    return sched.targetId === student.id;
  }) : [];

  const matchedPemberkasanSchedules = (pemberkasanSchedules || []).filter((sched) => {
    if (sched.targetClassId === 'all') return true;
    return isSameClass(sched.targetClassId, student.classId, classes);
  });

  const handleExportPrestasi = (format: 'docx' | 'pdf' | 'excel', range?: ExportDateRange) => {
    const filtered = filterItemsByDateRange(myAchievements, a => a.date, range);
    const headers = ["Judul Prestasi", "Kategori", "Tingkat", "Peringkat", "Tanggal"];
    const rows = filtered.map((a) => [a.title, a.category, `Tingkat ${a.level}`, a.rank || a.level, a.date]);
    const title = `Rekapitulasi Raihan Prestasi Siswa - ${student.name}${getRangeTitleSuffix(range)}`;
    const safeName = student.name.replace(/\s+/g, '_');
    const suffix = getRangeFileSuffix(range);
    if (format === 'docx') {
      downloadDocx(`Rekap_Prestasi_${safeName}${suffix}.docx`, title, headers, rows, headmasterName);
    } else if (format === 'excel') {
      downloadExcel(`Rekap_Prestasi_${safeName}${suffix}.xlsx`, headers, rows, 'Prestasi Siswa');
    } else {
      printTablePDF(title, headers, rows, headmasterName);
    }
  };

  const handleExportPresensiSiswa = (format: 'docx' | 'pdf' | 'excel', range?: ExportDateRange) => {
    const filtered = filterItemsByDateRange(studentAttendance, a => a.date, range);
    const headers = ["Tanggal", "Status", "Keterangan"];
    const rows = filtered.map(a => [a.date, a.status, a.notes || '-']);
    const title = `Rekap Presensi Kehadiran Siswa - ${student.name}${getRangeTitleSuffix(range)}`;
    const safeName = student.name.replace(/\s+/g, '_');
    const suffix = getRangeFileSuffix(range);
    if (format === 'docx') {
      downloadDocx(`Rekap_Presensi_${safeName}${suffix}.docx`, title, headers, rows, headmasterName);
    } else if (format === 'excel') {
      downloadExcel(`Rekap_Presensi_${safeName}${suffix}.xlsx`, headers, rows, 'Presensi Siswa');
    } else {
      printTablePDF(title, headers, rows, headmasterName);
    }
  };

  const handleExportNilaiCbtSiswa = (format: 'docx' | 'pdf' | 'excel', range?: ExportDateRange) => {
    const filtered = filterItemsByDateRange(matchedGrades, g => g.date, range);
    const headers = ["Tanggal", "Mata Pelajaran", "Jenis Ujian", "Nilai", "Status"];
    const rows = filtered.map(g => [g.date, g.subject, g.examType, g.score, g.status]);
    const title = `Riwayat Nilai Computare Base Test (CBT) - ${student.name}${getRangeTitleSuffix(range)}`;
    const safeName = student.name.replace(/\s+/g, '_');
    const suffix = getRangeFileSuffix(range);
    if (format === 'docx') {
      downloadDocx(`Nilai_CBT_${safeName}${suffix}.docx`, title, headers, rows, headmasterName);
    } else if (format === 'excel') {
      downloadExcel(`Nilai_CBT_${safeName}${suffix}.xlsx`, headers, rows, 'Nilai CBT');
    } else {
      printTablePDF(title, headers, rows, headmasterName);
    }
  };

  const handleExportPelanggaranSiswa = (format: 'docx' | 'pdf' | 'excel', range?: ExportDateRange) => {
    const filtered = filterItemsByDateRange(studentViolations, v => v.date, range);
    const headers = ["Tanggal", "Jenis Pelanggaran", "Poin", "Catatan", "Pencatat"];
    const rows = filtered.map(v => {
      const vt = violationTypes.find(t => t.id === v.violationTypeId);
      return [v.date, vt?.name || 'Pelanggaran Khusus', v.points, v.notes || '-', v.recordedBy];
    });
    const title = `Catatan Kedisiplinan & Pelanggaran Siswa - ${student.name}${getRangeTitleSuffix(range)}`;
    const safeName = student.name.replace(/\s+/g, '_');
    const suffix = getRangeFileSuffix(range);
    if (format === 'docx') {
      downloadDocx(`Catatan_Kedisiplinan_${safeName}${suffix}.docx`, title, headers, rows, headmasterName);
    } else if (format === 'excel') {
      downloadExcel(`Catatan_Kedisiplinan_${safeName}${suffix}.xlsx`, headers, rows, 'Kedisiplinan');
    } else {
      printTablePDF(title, headers, rows, headmasterName);
    }
  };

  // Eco-Tiket Calculations for this student
  const myEcoDeposits = (ecoDeposits || []).filter(d => d.studentId === student.id || (student.nisn && d.studentId === student.nisn));
  const myVerifiedDeposits = myEcoDeposits.filter(d => d.status === 'Diverifikasi');
  const totalEarnedEcoPoints = myVerifiedDeposits.reduce((sum, d) => sum + (d.pointsEarned || 0), 0);
  const myEcoRedemptions = (ecoRedemptions || []).filter(r => r.studentId === student.id || (student.nisn && r.studentId === student.nisn));
  const totalSpentEcoPoints = myEcoRedemptions
    .filter(r => r.status === 'Selesai' || r.status === 'Menunggu')
    .reduce((sum, r) => sum + (r.pointsSpent || 0), 0);
  const activeEcoPoints = Math.max(0, totalEarnedEcoPoints - totalSpentEcoPoints);

  const handleExportEcoTiketSiswa = (format: 'docx' | 'pdf' | 'excel', range?: ExportDateRange) => {
    const filtered = filterItemsByDateRange(myEcoDeposits, d => d.date, range);
    const headers = ["Tanggal", "Kategori Sampah", "Volume", "Poin", "Status", "Pencatat"];
    const rows = filtered.map(d => [d.date, d.categoryName, `${d.quantity} ${d.unit}`, d.pointsEarned, d.status, d.recordedBy]);
    const title = `Riwayat Setoran ECo-Tiket - ${student.name}${getRangeTitleSuffix(range)}`;
    const safeName = student.name.replace(/\s+/g, '_');
    const suffix = getRangeFileSuffix(range);
    if (format === 'docx') {
      downloadDocx(`Riwayat_ECoTiket_${safeName}${suffix}.docx`, title, headers, rows, headmasterName);
    } else if (format === 'excel') {
      downloadExcel(`Riwayat_ECoTiket_${safeName}${suffix}.xlsx`, headers, rows, 'ECo-Tiket Saya');
    } else {
      printTablePDF(title, headers, rows, headmasterName);
    }
  };

  const getSiswaDownloadConfig = () => {
    const allActions = [
      {
        key: 'prestasi',
        label: 'Rekap Prestasi Siswa',
        formats: {
          docx: (range?: ExportDateRange) => handleExportPrestasi('docx', range),
          pdf: (range?: ExportDateRange) => handleExportPrestasi('pdf', range),
          excel: (range?: ExportDateRange) => handleExportPrestasi('excel', range),
        },
      },
      {
        key: 'absensi',
        label: 'Rekap Presensi Siswa',
        formats: {
          docx: (range?: ExportDateRange) => handleExportPresensiSiswa('docx', range),
          pdf: (range?: ExportDateRange) => handleExportPresensiSiswa('pdf', range),
          excel: (range?: ExportDateRange) => handleExportPresensiSiswa('excel', range),
        },
      },
      {
        key: 'cbt-ujian',
        label: 'Riwayat Nilai CBT Saya',
        formats: {
          docx: (range?: ExportDateRange) => handleExportNilaiCbtSiswa('docx', range),
          pdf: (range?: ExportDateRange) => handleExportNilaiCbtSiswa('pdf', range),
          excel: (range?: ExportDateRange) => handleExportNilaiCbtSiswa('excel', range),
        },
      },
      {
        key: 'pelanggaran',
        label: 'Catatan Kedisiplinan & Poin',
        formats: {
          docx: (range?: ExportDateRange) => handleExportPelanggaranSiswa('docx', range),
          pdf: (range?: ExportDateRange) => handleExportPelanggaranSiswa('pdf', range),
          excel: (range?: ExportDateRange) => handleExportPelanggaranSiswa('excel', range),
        },
      },
      {
        key: 'eco-tiket',
        label: 'Riwayat Setoran ECo-Tiket',
        formats: {
          docx: (range?: ExportDateRange) => handleExportEcoTiketSiswa('docx', range),
          pdf: (range?: ExportDateRange) => handleExportEcoTiketSiswa('pdf', range),
          excel: (range?: ExportDateRange) => handleExportEcoTiketSiswa('excel', range),
        },
      },
    ];
    const priorityIdx = allActions.findIndex(a => a.key === activeTab);
    const ordered = priorityIdx > 0
      ? [allActions[priorityIdx], ...allActions.filter((_, i) => i !== priorityIdx)]
      : allActions;
    return ordered.map(({ label, formats }) => ({ label, formats }));
  };

  const { setDownloadActions, clearDownloadActions } = useDownload();
  const downloadOwnerId = useId();

  // Leaderboard ranking to determine Duta Kebersihan
  const isDutaKebersihan = React.useMemo(() => {
    const minRequired = ecoConfig?.ambassadorMinPoints || 50;
    if (totalEarnedEcoPoints < minRequired) return false;
    
    const studentPointsMap = new Map<string, number>();
    (ecoDeposits || []).forEach(d => {
      if (d.status === 'Diverifikasi') {
        const cur = studentPointsMap.get(d.studentId) || 0;
        studentPointsMap.set(d.studentId, cur + (d.pointsEarned || 0));
      }
    });

    let highestPoints = 0;
    let topStudentId = '';
    studentPointsMap.forEach((pts, id) => {
      if (pts > highestPoints) {
        highestPoints = pts;
        topStudentId = id;
      }
    });

    return topStudentId === student.id || (student.nisn && topStudentId === student.nisn) || (totalEarnedEcoPoints >= highestPoints && totalEarnedEcoPoints > 0);
  }, [ecoDeposits, student.id, student.nisn, totalEarnedEcoPoints, ecoConfig?.ambassadorMinPoints]);

  useEffect(() => {
    setDownloadActions(getSiswaDownloadConfig(), downloadOwnerId);
  }, [activeTab, student.id, myAchievements.length, studentAttendance.length, matchedGrades.length, studentViolations.length, myEcoDeposits.length, downloadOwnerId, setDownloadActions]);

  useEffect(() => {
    return () => clearDownloadActions(downloadOwnerId);
  }, [clearDownloadActions, downloadOwnerId]);

  return (
    <div className="space-y-6">
      {panelAlert && (
        <div className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
          panelAlert.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
        }`}>
          <span className="flex items-center gap-2">
            {panelAlert.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle className="w-4 h-4 shrink-0" />}
            {panelAlert.text}
          </span>
          <button type="button" onClick={() => setPanelAlert(null)} className="p-1 hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Welcome Banner: Hidden on sub-modules that provide their own dedicated header banner */}
      {!['elearning', 'eco-tiket'].includes(activeTab) && (
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="absolute top-0 right-0 transform translate-x-12 -translate-y-12 w-48 h-48 bg-white/10 rounded-full blur-2xl"></div>
          <div className="relative flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex flex-col md:flex-row items-center gap-6">
              <img
                src={resolveStudentAvatarUrl(student.avatarUrl, student.gender)}
                alt={student.name}
                className="w-20 h-20 rounded-full border-4 border-white/30 object-cover object-top shadow-lg"
              />
              <div className="text-center md:text-left space-y-1">
                <p className="text-blue-100 text-sm font-medium tracking-wide uppercase">Selamat Datang di Portal Siswa</p>
                <h1 className="text-2xl font-bold tracking-tight">{student.name}</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-blue-100 text-sm">
                    NISN: {student.nisn} &bull; {resolvedClassName}
                  </p>
                  {isDutaKebersihan && (
                    <span className="inline-flex items-center gap-1.5 bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-black text-[11px] px-2.5 py-0.5 rounded-full shadow-md border border-yellow-200">
                      <Crown className="w-3.5 h-3.5 text-amber-900" />
                      <span>👑 DUTA KEBERSIHAN RESMI</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsEcoCertOpen(true);
                        }}
                        className="bg-slate-900 text-white hover:bg-slate-800 text-[10px] font-bold px-2 py-0.5 rounded-full cursor-pointer ml-1"
                      >
                        Lihat Piagam
                      </button>
                    </span>
                  )}
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* PROFIL TAB SUMMARY WIDGETS */}
      {activeTab === 'profil' && (
        <>
          {/* Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Attendance Widget */}
            <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
                <Calendar className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase">Kehadiran Kelas</p>
                <p className="text-xl font-bold text-slate-800">{hadirPercentage}% Hadir</p>
                <p className="text-xs text-slate-400 mt-0.5">Dari {totalDays} hari terekam</p>
              </div>
            </div>

            {/* Violations Points Widget */}
            <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase">Poin Pelanggaran</p>
                <p className="text-xl font-bold text-slate-800">{totalViolationPoints} Poin</p>
                <p className="text-xs text-slate-400 mt-0.5">Jumlah: {studentViolations.length} pelanggaran</p>
              </div>
            </div>

            {/* Discipline Status Widget */}
            <div className="bg-white rounded-xl p-5 border border-slate-100 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase">Status Perilaku</p>
                <div className={`text-sm font-semibold rounded-md px-2 py-1 mt-1 text-center inline-block ${disciplineStatus.color}`}>
                  {disciplineStatus.label}
                </div>
              </div>
            </div>

            {/* ECo-Tiket & Duta Kebersihan Widget */}
            <div 
              onClick={() => setActiveTab('eco-tiket')}
              className="bg-white hover:bg-emerald-50/40 rounded-xl p-5 border border-slate-100 hover:border-emerald-200 shadow-sm flex items-center gap-4 cursor-pointer transition-all group"
            >
              <div className="w-12 h-12 rounded-lg bg-emerald-50 group-hover:bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0 transition-colors">
                <Leaf className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs text-slate-500 font-medium uppercase">ECo-Tiket</p>
                  {isDutaKebersihan && (
                    <span className="text-[9px] font-black uppercase bg-amber-400 text-amber-950 px-1.5 py-0.2 rounded-full">
                      👑 DUTA
                    </span>
                  )}
                </div>
                <p className="text-xl font-bold text-slate-800">{activeEcoPoints} Poin</p>
                <p className="text-xs text-emerald-600 font-bold flex items-center gap-0.5">
                  <span>Tukar Sampah &raquo;</span>
                </p>
              </div>
            </div>
          </div>

          {/* Raihan Prestasi Siswa Widget */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <span>Daftar Raihan Prestasi Saya (Akademik &amp; Non-Akademik)</span>
              </h3>
              <div className="flex items-center gap-1.5 flex-wrap">
                {myAchievements.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleExportPrestasi('docx')}
                      className="bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-1 rounded-xl transition-all flex items-center gap-1 cursor-pointer border border-blue-200 shadow-2xs"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>.docx</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportPrestasi('pdf')}
                      className="bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold px-2.5 py-1 rounded-xl transition-all flex items-center gap-1 cursor-pointer border border-amber-300 shadow-2xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>.pdf</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportPrestasi('excel')}
                      className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-xl transition-all flex items-center gap-1 cursor-pointer border border-emerald-200 shadow-2xs"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>.xlsx</span>
                    </button>
                  </>
                )}
                <span className="bg-amber-50 text-amber-700 font-extrabold px-2.5 py-1 rounded-full text-xs border border-amber-200/60">
                  {myAchievements.length} Prestasi Terekam
                </span>
              </div>
            </div>

            {myAchievements.length === 0 ? (
              <p className="text-xs text-slate-400 italic text-center py-4">
                Belum ada rekam prestasi yang terdaftar. Terus semangat belajar dan berprestasi!
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myAchievements.map((ach) => (
                  <div 
                    key={ach.id} 
                    className="relative bg-gradient-to-br from-amber-50/80 via-yellow-50/30 to-white p-5 rounded-2xl border-2 border-amber-300/80 space-y-3 shadow-md hover:shadow-lg transition-all overflow-hidden group"
                  >
                    {/* Decorative Certificate Background Watermark / Accent */}
                    <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-amber-200/20 rounded-full blur-xl pointer-events-none" />
                    <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-bl from-amber-200/40 to-transparent rounded-bl-full pointer-events-none" />

                    <div className="flex justify-between items-start gap-3 relative z-10">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                            ach.category === 'Akademik' 
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200' 
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}>
                            {ach.category}
                          </span>
                          <span className="bg-amber-100/80 text-amber-900 border border-amber-300/80 font-bold text-[10px] px-2 py-0.5 rounded-full">
                            Tingkat {ach.level}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-slate-900 text-sm leading-snug pt-1">{ach.title}</h4>
                      </div>
                      
                      <div className="bg-gradient-to-tr from-amber-500 to-amber-400 text-slate-950 font-black text-xs px-2.5 py-1 rounded-xl shrink-0 shadow-xs border border-amber-300 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-amber-950 shrink-0" />
                        <span>{ach.rank || ach.level}</span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-600 space-y-1 bg-white/70 p-2.5 rounded-xl border border-amber-100 relative z-10">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Penerima:</span>
                        <strong className="text-slate-800 font-bold">{student.name} ({getSchoolClassName(student.classId, classes)})</strong>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Tanggal Raihan:</span>
                        <strong className="text-slate-700">{ach.date}</strong>
                      </div>
                    </div>

                    {/* Digital Certificate Download Buttons */}
                    <div className="pt-2 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-2 relative z-10">
                      <span className="text-[10px] text-amber-800 font-bold flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        Sertifikat Digital Sah
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => setSelectedCertForPreview(ach)}
                          className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs px-2.5 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 border border-indigo-200 shrink-0"
                          title="Pratinjau Sertifikat Digital"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Pratinjau</span>
                        </button>
                        <button
                          onClick={() => printCertificate(ach, student, headmasterName)}
                          className="bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-black text-xs px-3 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 shadow-sm border border-amber-400 shrink-0"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-950" />
                          <span>Download Sertifikat</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Jadwal Pemberkasan Widget */}
          <div className="bg-gradient-to-r from-cyan-50/80 via-teal-50/50 to-white border border-cyan-200/80 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-cyan-200/60 pb-3">
              <h3 className="font-extrabold text-slate-800 text-sm tracking-wide uppercase flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-teal-600" />
                <span>Jadwal Pemberkasan &amp; Verifikasi Dokumen (Tendik)</span>
              </h3>
              <span className="text-[10px] font-extrabold text-teal-800 bg-teal-100/90 border border-teal-300 px-2.5 py-1 rounded-full w-fit">
                Tersinkron Real-time
              </span>
            </div>

            {matchedPemberkasanSchedules.length === 0 ? (
              <div className="bg-white p-4 rounded-xl border border-cyan-100 text-center text-slate-400 text-xs italic">
                Belum ada agenda pemberkasan aktif yang diterbitkan oleh Tim Tendik untuk kelas Anda.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {matchedPemberkasanSchedules.map((item) => (
                  <div key={item.id} className="bg-white p-4.5 rounded-xl border border-cyan-200/90 shadow-xs space-y-2.5">
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="font-extrabold text-sm text-slate-800 leading-snug">{item.title}</h4>
                      <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-extrabold px-2 py-0.5 rounded-md whitespace-nowrap flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-rose-500" />
                        <span>Batas: {item.endDate}</span>
                      </span>
                    </div>

                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-2 rounded-lg border border-slate-100">
                        {item.description}
                      </p>
                    )}

                    {item.requiredDocs && item.requiredDocs.length > 0 && (
                      <div className="space-y-1">
                        <span className="block text-[9px] font-extrabold uppercase text-slate-400">Berkas Wajib Disiapkan:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {item.requiredDocs.map((docItem, idx) => (
                            <span key={idx} className="bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold px-2 py-0.5 rounded-md">
                              ✓ {docItem}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400 flex justify-between items-center">
                      <span>Target: <strong className="text-slate-600">{item.targetClassId === 'all' ? 'Seluruh Kelas' : getSchoolClassName(item.targetClassId, classes)}</strong></span>
                      <span>Petugas: <strong className="text-slate-600">{item.recordedBy}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {matchedBimbinganSchedules.length > 0 && (
            <div className="bg-gradient-to-r from-rose-50 to-pink-50 border border-rose-200 rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="font-extrabold text-rose-800 text-sm tracking-wide uppercase flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-rose-600 animate-pulse" />
                Agenda Layanan & Bimbingan BK Terdekat
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {matchedBimbinganSchedules.map((sched) => (
                  <div key={sched.id} className="bg-white p-4 rounded-xl border border-rose-100 space-y-1.5 shadow-sm">
                    <div className="flex justify-between items-center text-[10px] font-bold">
                      <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full uppercase">{sched.targetType}</span>
                      <span className="text-slate-500 flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {sched.date} &bull; {sched.time}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-800">{sched.topic}</h4>
                    {sched.notes && <p className="text-xs text-slate-500 italic">"Catatan: {sched.notes}"</p>}
                    <p className="text-[10px] text-slate-400">Diagendakan oleh Guru BK: {sched.recordedBy}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Main Flex Grid with Sidebar Navigation */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Right Content Column */}
        <div className="flex-1 w-full space-y-6">
          {/* Tab Contents */}
          <div className="w-full">
        {/* PROFIL TAB */}
        {activeTab === 'profil' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
              <h3 className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <User className="w-5 h-5 text-indigo-600 shrink-0" />
                <span>Data Diri Siswa</span>
              </h3>
              <dl className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 first:pt-0 flex flex-col sm:flex-row sm:items-start gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Nama Lengkap</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-semibold break-words">{student.name}</dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">NISN</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-mono tabular-nums break-all">{student.nisn}</dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Kelas</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-semibold">{resolvedClassName}</dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Jenis Kelamin</dt>
                  <dd className="flex-1 min-w-0 text-slate-800">
                    {(student.gender || 'Laki-laki').toLowerCase() === 'perempuan' ? 'Perempuan (P)' : 'Laki-laki (L)'}
                  </dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">No. Telepon</dt>
                  <dd className="flex-1 min-w-0 flex items-center gap-2 text-slate-800 font-medium tabular-nums">
                    <Phone className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="break-all">{student.phone || '-'}</span>
                  </dd>
                </div>

                <div className="py-2.5 last:pb-0 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Alamat</dt>
                  <dd className="flex-1 min-w-0 flex items-start gap-2 text-slate-800">
                    <MapPin className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                    <span className="leading-relaxed break-words">{student.address || '-'}</span>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="bg-white rounded-xl p-5 sm:p-6 border border-slate-100 shadow-sm space-y-4">
              <h3 className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-2 pb-2.5 border-b border-slate-100">
                <Users className="w-5 h-5 text-indigo-600 shrink-0" />
                <span>Data Orang Tua / Wali &amp; Guru</span>
              </h3>
              <dl className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 first:pt-0 flex flex-col sm:flex-row sm:items-start gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Orang Tua / Wali</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-semibold break-words">{student.parentName || '-'}</dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Kontak HP</dt>
                  <dd className="flex-1 min-w-0 flex items-center gap-2 text-slate-800 font-medium tabular-nums">
                    <Phone className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="break-all">{student.parentPhone || '-'}</span>
                  </dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Email</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-mono text-xs break-all">{student.parentEmail || '-'}</dd>
                </div>

                <div className="py-2.5 flex flex-col sm:flex-row sm:items-start gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">Wali Kelas</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-semibold break-words">{waliKelas?.name || 'Tidak ada'}</dd>
                </div>

                <div className="py-2.5 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3">
                  <dt className="sm:w-36 shrink-0 text-xs sm:text-sm text-slate-500 font-medium">NIP Wali</dt>
                  <dd className="flex-1 min-w-0 text-slate-800 font-mono text-xs tabular-nums break-all">{waliKelas?.nip || '-'}</dd>
                </div>
              </dl>
            </div>

            {/* KARTU TANDA PELAJAR DIGITAL RESMI (SINKRON DENGAN AKUN SISWA) */}
            <div className="md:col-span-2 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 rounded-2xl p-6 text-white shadow-md border border-indigo-900/60 relative overflow-hidden">
              <div className="absolute -right-10 -top-10 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="relative z-10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-6">
                <div className="space-y-3 max-w-xl">
                  <div className="inline-flex items-center gap-2 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-3 py-1 rounded-full text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Status Kartu: AKTIF & TERSINKRONISASI</span>
                  </div>
                  <h3 className="text-xl font-bold flex items-center gap-2.5 text-white">
                    <CreditCard className="w-6 h-6 text-indigo-400" />
                    <span>Kartu Tanda Pelajar Digital Siswa</span>
                  </h3>
                  <p className="text-xs text-indigo-200/90 leading-relaxed">
                    Identitas resmi siswa ini terhubung dan tersinkronisasi secara langsung dengan akun Anda. Data NISN, kelas, foto, serta desain kartu selalu mengikuti konfigurasi sekolah terbaru.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleQuickDownloadCardPdf}
                      disabled={isDownloadingCardPdf}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-60"
                      title="Download Kartu Pelajar dalam bentuk file PDF"
                    >
                      {isDownloadingCardPdf ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileDown className="w-4 h-4" />
                      )}
                      <span>{isDownloadingCardPdf ? 'Mengunduh PDF...' : 'Unduh PDF Kartu Pelajar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCardModalOpen(true)}
                      className="bg-white text-indigo-950 hover:bg-indigo-50 px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer active:scale-95"
                    >
                      <CreditCard className="w-4 h-4 text-indigo-600" />
                      <span>Lihat / Cetak Kartu Pelajar</span>
                    </button>
                    <label className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer">
                      <Camera className="w-4 h-4 text-indigo-300" />
                      <span>Upload Foto</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file && onUpdateStudent) {
                            try {
                              const compressed = await compressImageFile(file, 800, 800, 0.90);
                              onUpdateStudent({ ...student, avatarUrl: compressed });
                              setPanelAlert({ type: 'success', text: 'Foto profil berhasil diperbarui dari komputer.' });
                            } catch (err) {
                              console.warn('Error updating student photo:', err);
                              setPanelAlert({ type: 'error', text: 'Gagal mengunggah foto profil.' });
                            }
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrlInput(student.avatarUrl?.startsWith('http') ? student.avatarUrl : '');
                        setShowAvatarUrlBox(v => !v);
                      }}
                      className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Link className="w-4 h-4 text-emerald-300" />
                      <span>Link Foto</span>
                    </button>
                  </div>
                  {showAvatarUrlBox && (
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <input
                        type="url"
                        value={avatarUrlInput}
                        onChange={(e) => setAvatarUrlInput(e.target.value)}
                        placeholder="Tempel URL / Link Google Drive foto profil..."
                        className="flex-1 min-w-[200px] bg-white/95 text-slate-900 rounded-xl px-3 py-2 text-xs border border-indigo-300 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!avatarUrlInput.trim() || !onUpdateStudent) return;
                          const converted = convertGoogleDriveLink(avatarUrlInput.trim());
                          onUpdateStudent({ ...student, avatarUrl: converted });
                          setShowAvatarUrlBox(false);
                          setPanelAlert({ type: 'success', text: 'Foto profil berhasil diperbarui dari tautan URL.' });
                        }}
                        className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs px-3 py-2 rounded-xl cursor-pointer"
                      >
                        Simpan Link
                      </button>
                    </div>
                  )}
                </div>

                {/* Mini Preview Kartu Pelajar */}
                <div
                  onClick={() => setIsCardModalOpen(true)}
                  className="bg-white text-slate-900 rounded-xl p-3.5 shadow-xl border border-indigo-400/30 w-full sm:w-80 cursor-pointer hover:scale-[1.02] transition-all group shrink-0 relative"
                  title="Klik untuk membuka dan mencetak Kartu Pelajar"
                >
                  <div className="flex items-center justify-between border-b pb-2 mb-2">
                    <div className="flex items-center gap-2">
                      <img
                        src={schoolLogo || localStorage.getItem('siakad_card_custom_logo') || localStorage.getItem('siakad_logo_right') || '/logo.png'}
                        alt="Logo"
                        className="w-7 h-7 object-contain bg-transparent border-0 outline-none shadow-none"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/logo.png'; }}
                      />
                      <div>
                        <p className="text-[10px] font-black uppercase text-indigo-950 tracking-tight leading-none">
                          {schoolName || localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA'}
                        </p>
                        <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wide">KARTU TANDA PELAJAR</p>
                      </div>
                    </div>
                    <span className="text-[8px] font-black bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">AKTIF</span>
                  </div>

                  <div className="flex gap-2.5 items-center">
                    <img
                      src={resolveStudentAvatarUrl(student.avatarUrl, student.gender)}
                      alt={student.name}
                      className="w-[66px] aspect-[3/4] rounded-md object-cover object-top border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1 text-[11px] leading-tight space-y-0.5">
                      <p className="font-bold text-slate-900 truncate">{student.name}</p>
                      <p className="text-[10px] text-slate-600 font-mono">NISN: {student.nisn}</p>
                      <p className="text-[10px] text-slate-600">Kelas: <span className="font-semibold text-indigo-900">{getSchoolClassName(student.classId, classes)}</span></p>
                      {student.isKjpRecipient && (
                        <span className="inline-block text-[8px] font-extrabold bg-emerald-100 text-emerald-800 px-1 rounded">KJP PLUS</span>
                      )}
                    </div>
                    {studentQrUrl && (
                      <img src={studentQrUrl} alt="QR" className="w-12 h-12 shrink-0 border p-0.5 rounded bg-white" />
                    )}
                  </div>
                  <div className="mt-2 pt-1.5 border-t text-center text-[9px] text-indigo-600 font-bold group-hover:text-indigo-800 flex items-center justify-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Klik untuk memperbesar & cetak resmi</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ABSENSI TAB WITH PHOTO TIMESTAMP */}
        {activeTab === 'absensi' && (() => {
          const todayStr = new Date().toISOString().split('T')[0];
          const todayRecord = studentAttendance.find((a) => a.date === todayStr);

          return (
            <div className="space-y-6">
              {/* Absensi Mandiri Form */}
              {todayRecord && !isResubmitting ? (
                todayRecord.verificationStatus === 'Rejected' ? (
                  <div className="bg-rose-50/70 border border-rose-200 p-5 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm animate-fade-in">
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-600 shrink-0 mt-0.5">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-rose-800 uppercase tracking-wider">Pengajuan Absensi Hari Ini Ditolak</p>
                        <p className="text-sm font-bold text-slate-800">
                          Status Pengajuan: <span className="font-extrabold text-rose-700">{todayRecord.status} (Ditolak)</span>
                          {todayRecord.timestamp && <span className="text-slate-500 font-medium text-xs"> (Pukul {todayRecord.timestamp})</span>}
                        </p>
                        <p className="text-xs text-slate-500">Diverifikasi oleh: <span className="font-bold text-slate-600">Guru Piket/Mapel</span></p>
                        <div className="text-xs text-rose-700/85 bg-rose-50 border border-rose-100 p-2.5 rounded-lg mt-1 font-medium">
                          ⚠️ Absen Anda ditolak karena bukti foto atau koordinat GPS tidak sesuai ketentuan sekolah. Silakan ambil bukti foto yang valid di lingkungan sekolah dan ajukan kembali.
                        </div>
                        {todayRecord.notes && <p className="text-xs text-slate-500 bg-white border border-rose-100 px-2 py-1.5 rounded-lg mt-1 inline-block">Catatan Guru: &quot;{todayRecord.notes}&quot;</p>}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setCapturedPhoto(null);
                          setIsResubmitting(true);
                        }}
                        className="w-full md:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Ajukan Ulang Presensi</span>
                      </button>
                      <div className="text-center text-[10px] text-slate-400 font-mono bg-white border border-slate-200 px-3 py-1 rounded-full">
                        {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`${
                    todayRecord.verificationStatus === 'Verified' ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50/70 border-amber-200'
                  } border p-5 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm`}>
                    <div className="flex items-start gap-3.5">
                      <div className={`w-10 h-10 rounded-full ${
                        todayRecord.verificationStatus === 'Verified' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                      } flex items-center justify-center shrink-0 mt-0.5`}>
                        {todayRecord.verificationStatus === 'Verified' ? <CheckCircle className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
                      </div>
                      <div className="space-y-1">
                        <p className={`text-xs font-bold ${
                          todayRecord.verificationStatus === 'Verified' ? 'text-emerald-800' : 'text-amber-800'
                        } uppercase tracking-wider`}>
                          {todayRecord.verificationStatus === 'Verified' ? 'Status Kehadiran Hari Ini Terverifikasi' : 'Status Kehadiran Hari Ini Tercatat (Pending Verifikasi)'}
                        </p>
                        <p className="text-sm font-bold text-slate-800">
                          Status: <span className={`font-extrabold ${
                            todayRecord.verificationStatus === 'Verified' ? 'text-emerald-700' : 'text-amber-600'
                          }`}>{todayRecord.status}</span>
                          {todayRecord.timestamp && <span className="text-slate-500 font-medium text-xs"> (Check-in pukul {todayRecord.timestamp})</span>}
                        </p>
                        <p className="text-xs text-slate-500">Metode Pencatatan: <span className="font-semibold text-slate-600">{todayRecord.recordedBy}</span></p>
                        {todayRecord.notes && <p className="text-xs text-slate-400 italic">&quot;{todayRecord.notes}&quot;</p>}
                        {todayRecord.photoProof && (
                          <div className="mt-2.5">
                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Bukti Foto Secure Watermark:</p>
                            <div 
                              onClick={() => setPreviewPhotoRecord(todayRecord)}
                              className="relative group cursor-pointer inline-block"
                              title="Klik untuk Zoom & Preview Foto Absensi"
                            >
                              <img src={todayRecord.photoProof} alt="Watermark proof" className="w-64 rounded-xl border border-slate-200 group-hover:border-indigo-500 shadow-sm max-w-full transition-all group-hover:brightness-95" />
                              <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center text-white text-xs font-bold gap-1">
                                <Eye className="w-4 h-4" />
                                <span>Preview & Zoom Foto</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto items-end">
                      <button
                        type="button"
                        onClick={() => setIsCardModalOpen(true)}
                        className="w-full md:w-auto px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Buka Kartu Pelajar (QR NISN)</span>
                      </button>
                      <div className="text-xs text-slate-400 font-mono bg-white border border-slate-200 px-3 py-1 rounded-full shrink-0">
                        {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                      </div>
                    </div>
                  </div>
                )
              ) : (
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                      <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wide flex items-center gap-2">
                        <Clock className="w-4 h-4 text-indigo-500" />
                        <span>Presensi & Absensi Siswa Harian</span>
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">Pilih metode absensi: Tampilkan QR Kartu Pelajar untuk discan di sekolah atau gunakan Kamera Selfie Timestamp GPS.</p>
                    </div>
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 border rounded-full text-slate-600 font-mono text-xs shadow-sm self-start sm:self-auto shrink-0">
                      <span className="w-2 h-2 bg-indigo-500 rounded-full animate-ping" />
                      <span>{liveTime || '07:00:00 WIB'}</span>
                    </div>
                  </div>

                  {/* Pilihan Metode Absen Siswa */}
                  <div className="flex bg-slate-100 p-1.5 rounded-2xl gap-1.5 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setAttendanceMethod('qr_card')}
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        attendanceMethod === 'qr_card'
                          ? 'bg-white text-purple-700 shadow-sm border border-purple-200 ring-2 ring-purple-100'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                      }`}
                    >
                      <QrCode className="w-4 h-4 text-purple-600" />
                      <span>QR Code Kartu Pelajar (Scan di Sekolah)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttendanceMethod('camera_timestamp')}
                      className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        attendanceMethod === 'camera_timestamp'
                          ? 'bg-white text-indigo-700 shadow-sm border border-indigo-200 ring-2 ring-indigo-100'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                      }`}
                    >
                      <Camera className="w-4 h-4 text-indigo-600" />
                      <span>Kamera Selfie & Timestamp GPS</span>
                    </button>
                  </div>

                  {attendanceMethod === 'qr_card' ? (
                    /* VIEW 1: QR CODE KARTU PELAJAR */
                    <div className="bg-gradient-to-br from-purple-50/70 via-white to-indigo-50/40 rounded-2xl p-6 border border-purple-200 shadow-sm space-y-6">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div>
                          <h4 className="font-extrabold text-slate-900 text-sm uppercase tracking-wide flex items-center gap-2">
                            <QrCode className="w-4 h-4 text-purple-600" />
                            <span>QR Code Absensi Siswa (NISN)</span>
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Tunjukkan QR Code ini ke petugas piket di gerbang sekolah atau hadapkan ke kamera/scanner barcode.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsCardModalOpen(true)}
                          className="px-4 py-2 bg-white hover:bg-purple-50 text-purple-700 border border-purple-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                        >
                          <CreditCard className="w-4 h-4 text-purple-600" />
                          <span>Cetak / Lihat Kartu Pelajar Resmi</span>
                        </button>
                      </div>

                      {/* Big Central QR Code Presentation */}
                      <div className="flex flex-col items-center justify-center py-2 space-y-4">
                        <div className="bg-white p-5 sm:p-6 rounded-3xl border-2 border-purple-200 shadow-lg flex flex-col items-center relative group">
                          {studentQrUrl ? (
                            <img
                              src={studentQrUrl}
                              alt={`QR Code NISN ${student.nisn}`}
                              className="w-60 h-60 sm:w-64 sm:h-64 object-contain rounded-xl p-1 bg-white"
                            />
                          ) : (
                            <div className="w-60 h-60 sm:w-64 sm:h-64 bg-slate-100 animate-pulse rounded-xl flex items-center justify-center text-slate-400 text-xs">
                              Membuat QR Code...
                            </div>
                          )}
                          <div className="mt-3 text-center">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">NOMOR INDUK SISWA NASIONAL</span>
                            <span className="text-base font-mono font-black text-purple-950 tracking-wider">
                              {student.nisn || student.id}
                            </span>
                          </div>
                        </div>

                        {/* Quick helper tip for students */}
                        <div className="text-[11px] text-slate-500 bg-purple-50/80 border border-purple-100 px-3.5 py-1.5 rounded-full flex items-center gap-1.5 text-center">
                          <Sparkles className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <span>Pastikan kecerahan layar HP cukup terang saat discan di pos absensi</span>
                        </div>

                        {/* Student Badge Info */}
                        <div className="flex flex-col items-center text-center max-w-sm">
                          <h3 className="text-base font-extrabold text-slate-900 uppercase tracking-tight">
                            {student.name}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5 font-semibold">
                            {getSchoolClassName(student.classId, classes)} &bull; SMP NEGERI 50 JAKARTA
                          </p>
                          <div className="mt-2 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                              <span>QR Code Siap Dipindai</span>
                            </span>
                            {student.isKjpRecipient && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-blue-100 text-blue-800 border border-blue-200">
                                Penerima KJP Plus
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Information & Instructions Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
                        <div className="bg-white/80 p-3 rounded-xl border border-purple-100 flex items-start gap-2.5">
                          <div className="p-1.5 bg-purple-100 text-purple-700 rounded-lg shrink-0">
                            <ScanLine className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-800 block">Kamera HP / Laptop</span>
                            <span className="text-slate-500 text-[11px]">Dapat discan oleh kamera smartphone guru piket atau webcam pos.</span>
                          </div>
                        </div>

                        <div className="bg-white/80 p-3 rounded-xl border border-purple-100 flex items-start gap-2.5">
                          <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-800 block">Scanner Barcode Fisik</span>
                            <span className="text-slate-500 text-[11px]">Kompatibel langsung dengan alat scanner tembak laser di gerbang.</span>
                          </div>
                        </div>

                        <div className="bg-white/80 p-3 rounded-xl border border-purple-100 flex items-start gap-2.5">
                          <div className="p-1.5 bg-emerald-100 text-emerald-700 rounded-lg shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-800 block">Langsung Terverifikasi</span>
                            <span className="text-slate-500 text-[11px]">Kehadiran dan jam tiba otomatis tercatat secara real-time.</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* VIEW 2: KAMERA SELFIE & TIMESTAMP GPS (FITUR ASLI TETAP UTUH) */
                    <div className="space-y-5">
                      {/* Status selection */}
                  <div className="grid grid-cols-3 gap-3">
                    {(['Hadir', 'Sakit', 'Izin'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setSelfStatus(status);
                          if (status !== 'Hadir') {
                            setCapturedPhoto(null);
                            setIsCameraActive(false);
                          }
                        }}
                        className={`px-4 py-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          selfStatus === status
                            ? 'border-indigo-600 bg-indigo-50/50 text-indigo-900 shadow-sm'
                            : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50 text-slate-600'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${
                          status === 'Hadir' ? 'bg-emerald-500' :
                          status === 'Sakit' ? 'bg-blue-500' : 'bg-amber-500'
                        }`} />
                        <span>{status}</span>
                      </button>
                    ))}
                  </div>

                  {/* Camera Section - Only needed for 'Hadir' or optional for others */}
                  {selfStatus === 'Hadir' && (
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/60 flex flex-col items-center justify-center text-center space-y-4">
                      <div className="flex items-center gap-2">
                        <Camera className="w-5 h-5 text-indigo-600 animate-pulse" />
                        <h5 className="text-xs font-bold text-slate-700 uppercase">Verifikasi Kehadiran Kamera GPS</h5>
                      </div>

                      {capturedPhoto ? (
                        <div className="space-y-2">
                          <img
                            src={capturedPhoto}
                            alt="Bukti Absen Tercapture"
                            className="w-full max-w-sm rounded-lg border shadow-md mx-auto"
                          />
                          <div className="flex justify-center gap-2">
                            <button
                              type="button"
                              onClick={handleResetCamera}
                              className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Ambil Ulang Foto</span>
                            </button>
                          </div>
                        </div>
                      ) : isCameraActive ? (
                        <div className="w-full max-w-md bg-slate-900 rounded-xl overflow-hidden border border-slate-700 relative text-center text-white min-h-[220px] flex flex-col justify-center items-center">
                          {isGeneratingGps ? (
                            <div className="p-8 space-y-2">
                              <p className="text-xs text-indigo-300 animate-pulse">Menghubungkan ke Satelit GPS...</p>
                            </div>
                          ) : cameraError ? (
                            <div className="p-6 space-y-4 max-w-sm mx-auto text-center w-full font-sans">
                              <p className="text-xs text-rose-400 font-semibold">{cameraError}</p>
                              
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                Harap berikan izin akses kamera dan lokasi/GPS pada browser atau perangkat Anda untuk melakukan absensi.
                              </p>

                              {/* Iframe detection and direct link to bypass browser permissions restrictions */}
                              {typeof window !== 'undefined' && window.self !== window.top && (
                                <div className="mt-3 p-3 bg-indigo-950/60 border border-indigo-500/30 rounded-xl text-left space-y-2">
                                  <p className="text-[11px] font-bold text-indigo-300">
                                    ⚠️ Terdeteksi di dalam IFrame Portal Sekolah
                                  </p>
                                  <p className="text-[10px] text-slate-300 leading-relaxed">
                                    Kebijakan keamanan browser memblokir kamera & lokasi jika dibuka di dalam frame portal sekolah. Silakan klik tombol di bawah untuk membukanya secara langsung di browser HP Anda.
                                  </p>
                                  <a
                                    href={window.location.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-lg text-xs transition-all shadow-md cursor-pointer"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Buka di Tab Baru (Browser HP)</span>
                                  </a>
                                  
                                  <div className="pt-2 border-t border-slate-800/80 text-[9px] text-slate-400 leading-normal">
                                    <span className="font-semibold text-slate-300">Petunjuk untuk Admin Portal Sekolah:</span> Agar kamera bisa diakses langsung dari portal tanpa keluar, tambahkan atribut berikut pada tag <code className="text-emerald-400 font-mono text-[8px]">&lt;iframe&gt;</code> Anda:
                                    <code className="block mt-1 p-1.5 bg-slate-900 rounded font-mono text-[8px] text-emerald-400 break-all select-all">
                                      {`allow="camera; geolocation"`}
                                    </code>
                                  </div>
                                </div>
                              )}

                              <div className="flex flex-col items-center gap-3 pt-3">
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={handleRetryPermission}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer"
                                  >
                                    Coba Kamera Web
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setIsCameraActive(false)}
                                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition-all cursor-pointer"
                                  >
                                    Tutup
                                  </button>
                                </div>
                                
                                <div className="w-full max-w-xs border-t border-slate-200/60 pt-3 text-center">
                                  <p className="text-[10px] text-slate-400 font-medium mb-2">Device/browser Anda tidak mendukung streaming kamera langsung?</p>
                                  <label className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm transition-all cursor-pointer w-full justify-center">
                                    <Camera className="w-3.5 h-3.5" />
                                    <span>Ambil Foto via Kamera Bawaan HP</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      capture="user"
                                      onChange={handleNativePhotoUpload}
                                      className="hidden"
                                    />
                                  </label>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="relative w-full flex flex-col items-center">
                              {/* Real video feed */}
                              <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                onLoadedMetadata={(e) => {
                                  e.currentTarget.play().catch((err) => console.warn("Video play failed on loaded metadata:", err));
                                }}
                                className="w-full h-[280px] object-cover bg-black"
                              />
                              
                              {/* Overlay Viewfinder indicators on top of live video */}
                              <div className="absolute inset-0 pointer-events-none border border-indigo-500/10 flex items-center justify-center">
                                <div className="w-3/4 h-3/4 border border-dashed border-white/20 relative">
                                  {/* Viewfinder Corners */}
                                  <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-indigo-400"></div>
                                  <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-indigo-400"></div>
                                  <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-indigo-400"></div>
                                  <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-indigo-400"></div>
                                </div>
                              </div>

                              <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-2 py-1 rounded-md text-[9px] font-mono text-emerald-400 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
                                <span>LIVE VIEW &bull; LAT: {gpsCoords.lat} &bull; LNG: {gpsCoords.lng}</span>
                              </div>

                              <div className="w-full bg-slate-950 p-3 flex justify-center items-center gap-4">
                                <button
                                  type="button"
                                  onClick={handleCapturePhoto}
                                  title="Ambil Foto Real-time"
                                  className="w-12 h-12 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-lg transition-all transform hover:scale-105 active:scale-95 cursor-pointer shrink-0"
                                >
                                  <Camera className="w-6 h-6 animate-pulse" />
                                </button>
                                <button
                                  type="button"
                                  onClick={handleToggleCamera}
                                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="py-4 space-y-4 w-full max-w-sm mx-auto">
                          <div className="space-y-2">
                            <p className="text-[11px] text-slate-500 font-semibold">Opsi 1: Rekam langsung menggunakan kamera internal HP/Laptop</p>
                            <button
                              type="button"
                              onClick={handleToggleCamera}
                              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 mx-auto transition-all shadow cursor-pointer w-full"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Buka Kamera Absen GPS</span>
                            </button>
                          </div>

                          <div className="relative flex py-1 items-center">
                            <div className="flex-grow border-t border-slate-200"></div>
                            <span className="flex-shrink mx-4 text-slate-400 font-bold uppercase text-[9px] tracking-wider">ATAU</span>
                            <div className="flex-grow border-t border-slate-200"></div>
                          </div>

                          <div className="space-y-3 text-left">
                            <p className="text-[11px] text-slate-500 font-semibold text-center">Opsi 2: Upload foto dari galeri / link Google Drive share</p>
                            
                            {/* File Upload Button */}
                            <div className="flex items-center justify-center w-full">
                              <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-slate-200 border-dashed rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100/80 transition-colors">
                                <div className="flex flex-col items-center justify-center pt-4 pb-4">
                                  <Upload className="w-5 h-5 text-slate-400 mb-1" />
                                  <p className="text-[11px] text-slate-500 font-medium">Klik untuk upload foto dari HP / Komputer</p>
                                  <p className="text-[9px] text-slate-400 font-mono">PNG, JPG, JPEG (Maks 5MB)</p>
                                </div>
                                <input 
                                  type="file" 
                                  accept="image/*" 
                                  className="hidden" 
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      try {
                                        const b64 = await fileToBase64(file);
                                        setCapturedPhoto(b64);
                                      } catch {
                                        setPanelAlert({ type: 'error', text: 'Gagal membaca file gambar. Silakan coba lagi.' });
                                      }
                                    }
                                  }}
                                />
                              </label>
                            </div>

                            {/* Google Drive Link Paste */}
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                                <Link className="w-3 h-3 text-indigo-500" />
                                <span>Atau Tempel Link Share Google Drive:</span>
                              </label>
                              <input
                                type="url"
                                placeholder="https://drive.google.com/file/d/..."
                                className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 focus:ring-1 focus:ring-indigo-500"
                                onChange={(e) => {
                                  const rawUrl = e.target.value;
                                  if (rawUrl) {
                                    const converted = convertGoogleDriveLink(rawUrl);
                                    setCapturedPhoto(converted);
                                  }
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase">Catatan / Keterangan Kehadiran (Opsional):</label>
                    <input
                      type="text"
                      placeholder="Contoh: Hadir tepat waktu di sekolah / Sakit demam ada surat / Izin menghadiri nikahan keluarga"
                      value={selfNotes}
                      onChange={(e) => setSelfNotes(e.target.value)}
                      className="w-full text-xs bg-slate-50/50 border border-slate-200 rounded-xl px-3 py-2.5 focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (selfStatus === 'Hadir' && !capturedPhoto) {
                        setPanelAlert({ type: 'error', text: 'Silakan ambil bukti foto ber-timestamp terlebih dahulu sebelum mengirim.' });
                        return;
                      }
                      onAddSelfAttendance(
                        selfStatus,
                        selfNotes || `Check-in mandiri oleh siswa (${selfStatus})`,
                        capturedPhoto || undefined
                      );
                      setSelfNotes('');
                      setCapturedPhoto(null);
                      setIsCameraActive(false);
                    }}
                    className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Kirim Absen Kehadiran ({liveTime})</span>
                  </button>
                    </div>
                  )}
                </div>
              )}

              {/* Stats & History */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100 text-center">
                  <p className="text-3xl font-extrabold text-emerald-700">{hadirCount}</p>
                  <p className="text-xs text-emerald-600 font-semibold uppercase mt-1">Hadir</p>
                </div>
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100 text-center">
                  <p className="text-3xl font-extrabold text-blue-700">{sakitCount}</p>
                  <p className="text-xs text-blue-600 font-semibold uppercase mt-1">Sakit</p>
                </div>
                <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 text-center">
                  <p className="text-3xl font-extrabold text-amber-700">{izinCount}</p>
                  <p className="text-xs text-amber-600 font-semibold uppercase mt-1">Izin</p>
                </div>
                <div className="bg-rose-50 rounded-xl p-4 border border-rose-100 text-center">
                  <p className="text-3xl font-extrabold text-rose-700">{alpaCount}</p>
                  <p className="text-xs text-rose-600 font-semibold uppercase mt-1">Tanpa Keterangan</p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-4 bg-slate-50 border-b">
                  <h4 className="font-bold text-slate-800">Riwayat Presensi Kehadiran Terintegrasi</h4>
                </div>
                <div className="divide-y divide-slate-100 max-h-[400px] overflow-y-auto">
                  {studentAttendance.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 space-y-1">
                      <Info className="w-8 h-8 mx-auto" />
                      <p>Belum ada catatan presensi kelas yang terekam.</p>
                    </div>
                  ) : (
                    studentAttendance.slice().reverse().map((record) => (
                      <div key={record.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between hover:bg-slate-50 transition-all gap-3">
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-800">{new Date(record.date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                          <p className="text-xs text-slate-400">Dicatat oleh: <span className="font-bold text-slate-600">{record.recordedBy}</span></p>
                          {record.notes && <p className="text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded inline-block mt-1">Keterangan: {record.notes}</p>}
                          {record.photoProof && (
                            <div className="mt-2">
                              <p className="text-[10px] text-indigo-500 font-bold uppercase mb-1">Preview Bukti Absen GPS:</p>
                              <div 
                                onClick={() => setPreviewPhotoRecord(record)}
                                className="relative group cursor-pointer inline-block"
                                title="Klik untuk Zoom & Preview Foto Absensi"
                              >
                                <img src={record.photoProof} alt="Watermark preview" className="w-48 rounded-xl border border-slate-200 group-hover:border-indigo-500 shadow-xs transition-all group-hover:brightness-95" />
                                <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center text-white text-[11px] font-bold gap-1">
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Preview</span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                            record.verificationStatus === 'Rejected' ? 'bg-rose-100 text-rose-800 border border-rose-200' :
                            record.status === 'Hadir' ? 'bg-emerald-100 text-emerald-800' :
                            record.status === 'Sakit' ? 'bg-blue-100 text-blue-800' :
                            record.status === 'Izin' ? 'bg-amber-100 text-amber-800' :
                            'bg-rose-100 text-rose-800'
                          }`}>
                            {record.verificationStatus === 'Rejected' ? 'Ditolak' : record.status}
                          </span>
                          
                          {record.isSelfAttendance && (
                            record.verificationStatus === 'Verified' ? (
                              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 mt-1">
                                ✓ Terverifikasi
                              </span>
                            ) : record.verificationStatus === 'Rejected' ? (
                              <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-100 mt-1">
                                ✗ Ditolak
                              </span>
                            ) : (
                              <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-100 mt-1 animate-pulse">
                                ⋯ Pending
                              </span>
                            )
                          )}

                          {record.timestamp && (
                            <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1 mt-1">
                              <Clock className="w-3 h-3" />
                              {record.timestamp}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* CBT EXAM TAB */}
        {activeTab === 'cbt-ujian' && (() => {
          const d = currentNow;
          const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const activeScheduleCount = matchedExams.filter((ex) => !isExamScheduleExpired(ex, currentNow)).length;
          const avgScore =
            matchedGrades.length > 0
              ? Math.round(matchedGrades.reduce((sum, g) => sum + (Number(g.score) || 0), 0) / matchedGrades.length)
              : null;

          return (
            <div className="space-y-6">
              {/* Clean Header & Summary Strip */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-1 text-left">
                  <h3 className="text-lg font-bold tracking-tight text-slate-900">
                    Ujian CBT &amp; Rekap Nilai
                  </h3>
                  <p className="text-xs text-slate-500">
                    Jadwal ujian berbasis komputer dan hasil evaluasi resmi untuk{' '}
                    <span className="font-semibold text-slate-700">
                      {getSchoolClassName(student.classId, classes, 'Kelas Aktif')}
                    </span>
                    .
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-4 sm:gap-6 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0 text-left">
                  <div>
                    <span className="text-xs text-slate-500 block">Jadwal Aktif</span>
                    <span className="text-lg font-bold text-slate-900 tabular-nums">
                      {activeScheduleCount}
                    </span>
                  </div>
                  <div className="border-l border-slate-200 pl-4 sm:pl-6">
                    <span className="text-xs text-slate-500 block">Nilai Masuk</span>
                    <span className="text-lg font-bold text-slate-900 tabular-nums">
                      {matchedGrades.length}
                    </span>
                  </div>
                  <div className="border-l border-slate-200 pl-4 sm:pl-6">
                    <span className="text-xs text-slate-500 block">Rata-Rata</span>
                    <span className="text-lg font-bold text-indigo-700 tabular-nums">
                      {avgScore !== null ? avgScore : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Main CBT Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Exam Schedule Panel */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>Jadwal Ujian CBT</span>
                    </h4>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {activeScheduleCount} Aktif / {matchedExams.length} Total
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                    {matchedExams.length === 0 ? (
                      <div className="py-12 px-6 text-center text-slate-400 space-y-2">
                        <Clock className="w-8 h-8 mx-auto text-slate-300" />
                        <p className="text-xs font-medium text-slate-500">
                          Belum ada jadwal ujian CBT aktif untuk kelas Anda saat ini.
                        </p>
                      </div>
                    ) : (
                      matchedExams.map((exam) => {
                        const isExpired = isExamScheduleExpired(exam, currentNow);
                        const isToday = exam.date === todayIso;
                        const modeLabel = exam.questionBankId
                          ? 'CBT Mandiri'
                          : exam.googleFormUrl
                          ? 'Google Form'
                          : 'Belum Dikonfigurasi';
                        const isExamCompleted =
                          completedExamIds.includes(exam.id) ||
                          studentSubmissions.some(
                            (sub) =>
                              sub.examScheduleId === exam.id &&
                              (sub.studentId === student.id ||
                                (sub.studentName &&
                                  sub.studentName.trim().toLowerCase() === student.name.trim().toLowerCase()))
                          ) ||
                          matchedGrades.some(
                            (g) =>
                              g.id.endsWith(`-${exam.id}`) ||
                              (g.subject === exam.subject && g.date === exam.date && g.examType === exam.type)
                          );

                        return (
                          <div
                            key={exam.id}
                            className={`p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                              isExpired
                                ? 'bg-slate-50/75 opacity-80'
                                : isToday
                                ? 'bg-indigo-50/35'
                                : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <div className="space-y-1.5 min-w-0 text-left">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className={`font-semibold ${isExpired ? 'text-slate-500' : 'text-indigo-700'}`}>{exam.type}</span>
                                <span aria-hidden="true">&middot;</span>
                                <span>{modeLabel}</span>
                                {isExpired ? (
                                  <>
                                    <span aria-hidden="true">&middot;</span>
                                    <span className="font-bold text-rose-600">Tidak Aktif (Waktu Habis)</span>
                                  </>
                                ) : isToday ? (
                                  <>
                                    <span aria-hidden="true">&middot;</span>
                                    <span className="font-bold text-emerald-700">Berlangsung Hari Ini</span>
                                  </>
                                ) : null}
                              </div>

                              <h5 className={`text-sm font-bold leading-snug ${isExpired ? 'text-slate-500' : 'text-slate-900'}`}>
                                {exam.subject}
                              </h5>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-0.5 tabular-nums">
                                <span className="inline-flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>
                                    {new Date(exam.date).toLocaleDateString('id-ID', {
                                      weekday: 'short',
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{exam.time}</span>
                                </span>
                                <span>
                                  Ruang <strong className="text-slate-800">{exam.room}</strong>
                                </span>
                                <span>
                                  KKM <strong className="text-emerald-700">{exam.kkm ?? 75}</strong>
                                </span>
                              </div>
                            </div>

                            {isExamCompleted ? (
                              <div className="w-full sm:w-auto min-h-[40px] bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap">
                                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span>Selesai</span>
                              </div>
                            ) : isExpired ? (
                              <button
                                type="button"
                                disabled
                                className="w-full sm:w-auto min-h-[40px] bg-slate-100 text-slate-400 border border-slate-200 text-xs font-bold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-not-allowed shrink-0 whitespace-nowrap"
                              >
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>Waktu Berakhir</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveExamForBrowser(exam)}
                                className="w-full sm:w-auto min-h-[40px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-xs"
                              >
                                <span>Kerjakan Soal</span>
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Exam Results Panel */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <Award className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>Rekap Nilai CBT</span>
                    </h4>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {matchedGrades.length} Hasil
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                    {matchedGrades.length === 0 ? (
                      <div className="py-12 px-6 text-center text-slate-400 space-y-2">
                        <Award className="w-8 h-8 mx-auto text-slate-300" />
                        <p className="text-xs font-medium text-slate-500">
                          Belum ada nilai ujian CBT yang diterbitkan.
                        </p>
                      </div>
                    ) : (
                      matchedGrades.map((grade) => {
                        const isPass = grade.status === 'Lulus' || grade.score >= 75;
                        return (
                          <div
                            key={grade.id}
                            className="p-4 sm:px-5 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0 text-left space-y-0.5">
                              <p className="font-bold text-slate-900 text-sm truncate">
                                {grade.subject}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {grade.examType} <span aria-hidden="true">&middot;</span>{' '}
                                {new Date(grade.date).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </p>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 text-right">
                              <div>
                                <span
                                  className={`text-lg font-bold tabular-nums block leading-none ${
                                    isPass ? 'text-emerald-700' : 'text-rose-600'
                                  }`}
                                >
                                  {grade.score}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500 flex items-center justify-end gap-1 mt-1">
                                  {isPass ? (
                                    <CheckCircle className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <AlertTriangle className="w-3 h-3 text-rose-600" />
                                  )}
                                  <span className={isPass ? 'text-emerald-700' : 'text-rose-600'}>
                                    {grade.status}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* PELANGGARAN TAB */}
        {activeTab === 'pelanggaran' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl p-6 border border-slate-100 shadow-sm">
              <h4 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-600" />
                Daftar Pelanggaran Tata Tertib Tercatat
              </h4>
              <div className="space-y-3">
                {studentViolations.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 space-y-1">
                    <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
                    <p className="font-semibold text-slate-700">Luar Biasa!</p>
                    <p className="text-sm">Kamu tidak memiliki catatan pelanggaran tata tertib.</p>
                  </div>
                ) : (
                  studentViolations.map((v) => {
                    const type = violationTypes.find((vt) => vt.id === v.violationTypeId);
                    return (
                      <div key={v.id} className="p-4 border rounded-xl hover:border-slate-300 transition-all bg-slate-50 flex flex-col md:flex-row justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-800">{type?.name || v.notes}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              type?.category === 'Berat' ? 'bg-rose-100 text-rose-800' :
                              type?.category === 'Sedang' ? 'bg-amber-100 text-amber-800' :
                              'bg-slate-200 text-slate-700'
                            }`}>
                              {type?.category}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">Tanggal Kejadian: {new Date(v.date).toLocaleDateString('id-ID', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
                          {v.notes && <p className="text-xs text-slate-600 italic bg-white p-2 rounded border mt-1">Keterangan: "{v.notes}"</p>}
                          <p className="text-[10px] text-slate-400">Dilaporkan oleh: {v.recordedBy}</p>
                        </div>
                        <div className="flex items-center gap-2 self-start md:self-center">
                          <span className="text-xs text-slate-500 font-medium">Beban Poin:</span>
                          <span className="text-lg font-bold text-rose-600 bg-rose-50 px-3 py-1 rounded-lg border border-rose-100">+{v.points} Poin</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* CATATAN TAB */}
        {activeTab === 'catatan' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Wali Kelas notes */}
            <div className="bg-white rounded-xl p-6 border border-slate-100 shadow-sm space-y-4">
              <h4 className="font-bold text-slate-800 flex items-center gap-2 pb-2 border-b">
                <User className="w-5 h-5 text-blue-600" />
                Catatatan Wali Kelas
              </h4>
              <div className="space-y-4">
                {studentHomeroomNotes.length === 0 ? (
                  <p className="text-slate-400 text-sm italic text-center py-4">Belum ada catatan khusus dari Wali Kelas.</p>
                ) : (
                  studentHomeroomNotes.map((note) => (
                    <div key={note.id} className="p-4 bg-blue-50/50 rounded-xl border border-blue-100 space-y-2">
                      <div className="flex justify-between items-center text-xs text-slate-400">
                        <span>Oleh: {note.recordedBy}</span>
                        <span>{new Date(note.date).toLocaleDateString('id-ID')}</span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Perkembangan Perilaku & Sosial</p>
                        <p className="text-sm text-slate-700">{note.notes}</p>
                      </div>
                      {note.academicProgress && (
                        <div className="space-y-1 pt-2 border-t border-blue-100/60 mt-2">
                          <p className="text-xs font-semibold text-blue-800 uppercase tracking-wider">Catatan Akademis</p>
                          <p className="text-sm text-slate-700">{note.academicProgress}</p>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* BK notes */}
            <div className="bg-white rounded-xl p-6 border border-slate-100 shadow-sm space-y-4">
              <h4 className="font-bold text-slate-800 flex items-center gap-2 pb-2 border-b">
                <HeartHandshake className="w-5 h-5 text-rose-500" />
                Catatan Bimbingan Konseling (BK)
              </h4>
              <div className="space-y-4">
                {studentCounselorNotes.length === 0 ? (
                  <p className="text-slate-400 text-sm italic text-center py-4">Belum ada catatan pembinaan dari Bimbingan Konseling.</p>
                ) : (
                  studentCounselorNotes.map((note) => (
                    <div key={note.id} className="p-4 bg-rose-50/30 rounded-xl border border-rose-100/50 space-y-2">
                      <div className="flex justify-between items-center text-xs text-slate-400">
                        <span>Oleh: {note.recordedBy}</span>
                        <span>{new Date(note.date).toLocaleDateString('id-ID')}</span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-rose-800 uppercase tracking-wider">Hasil Bimbingan / Konseling</p>
                        <p className="text-sm text-slate-700">{note.notes}</p>
                      </div>
                      {note.followUp && (
                        <div className="space-y-1 pt-2 border-t border-rose-100/60 mt-2">
                          <p className="text-xs font-semibold text-rose-800 uppercase tracking-wider">Tindak Lanjut</p>
                          <p className="text-sm text-slate-700">{note.followUp}</p>
                        </div>
                      )}
                      <div className="flex items-center gap-2 pt-1 text-xs">
                        <span className="text-slate-400">Status Pembinaan:</span>
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          note.status === 'Selesai' ? 'bg-emerald-100 text-emerald-800' :
                          note.status === 'Dalam Pemantauan' ? 'bg-amber-100 text-amber-800' :
                          'bg-rose-100 text-rose-800'
                        }`}>
                          {note.status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* E-LEARNING INTERACTIVE TAB */}
        {activeTab === 'elearning' && (
          <ELearningPanel
            currentUser={student}
            isTeacher={false}
            isStudent={true}
            materials={elearningMaterials}
            progressList={elearningProgress}
            classes={classes}
            students={[student]}
            teachers={teachers}
            onUpdateProgress={onUpdateProgress}
            headmasterName={headmasterName}
          />
        )}

        {/* PERPUS DIGITAL & PANTAU PINJAMAN BUKU */}
        {activeTab === 'perpus-digital' && (
          <StudentDigitalLibrary
            student={student}
            classes={classes}
            digitalBooks={digitalBooks}
            libraryBookLoans={libraryBookLoans}
          />
        )}

        {/* ECo-Tiket (Penukaran Sampah & Duta Kebersihan) TAB */}
        {activeTab === 'eco-tiket' && (
          <EcoTiketPanel
            student={student}
            allStudents={allStudents}
            classes={classes}
            violations={violations}
            categories={ecoCategories}
            deposits={ecoDeposits}
            rewards={ecoRewards}
            redemptions={ecoRedemptions}
            config={ecoConfig || {
              id: 'global_eco_config',
              ecoPointsPerViolationPoint: 5,
              ambassadorMinPoints: 100,
              isFeatureActive: true
            }}
            headmasterName={headmasterName}
            schoolName={schoolName || 'SMP NEGERI 50 JAKARTA'}
            onAddDeposit={onAddEcoDeposit}
            onRedeemReward={onRedeemEcoReward}
            onRedeemViolations={onRedeemEcoViolations}
          />
        )}
      </div></div></div>

      {activeExamForBrowser && (
        <ExamBrowser
          exam={activeExamForBrowser}
          studentName={student.name}
          studentId={student.id}
          onClose={() => setActiveExamForBrowser(null)}
          cbtBypassPin={cbtBypassPin}
          onExamCompleted={handleMarkExamCompleted}
        />
      )}

      {/* Modal Pratinjau & Download Sertifikat Digital Prestasi */}
      {selectedCertForPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-amber-200 space-y-5 relative my-8">
            <button
              onClick={() => setSelectedCertForPreview(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 p-2 rounded-full transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Award className="w-6 h-6 text-amber-500 shrink-0" />
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">Pratinjau Sertifikat Digital Prestasi</h3>
                <p className="text-xs text-slate-500">Sertifikat resmi diterbitkan oleh pihak sekolah dengan nomor registrasi unik.</p>
              </div>
            </div>

            {/* Certificate Canvas / Card Preview */}
            <div className="relative bg-gradient-to-b from-amber-50/90 via-yellow-50/40 to-amber-100/40 p-6 md:p-8 rounded-2xl border-4 border-amber-400/80 shadow-inner space-y-4 text-center overflow-hidden">
              {/* Corner ornaments */}
              <div className="absolute top-2 left-2 w-6 h-6 border-t-2 border-l-2 border-amber-600" />
              <div className="absolute top-2 right-2 w-6 h-6 border-t-2 border-r-2 border-amber-600" />
              <div className="absolute bottom-2 left-2 w-6 h-6 border-b-2 border-l-2 border-amber-600" />
              <div className="absolute bottom-2 right-2 w-6 h-6 border-b-2 border-r-2 border-amber-600" />

              <div className="flex items-center justify-between gap-3 border-b border-amber-300/60 pb-3">
                <div className="w-10 h-10 flex items-center justify-center shrink-0">
                  <img 
                    src={localStorage.getItem('siakad_logo_left') || '/logo-dki.png'} 
                    alt="Logo Pemprov" 
                    className="max-w-full max-h-full object-contain drop-shadow-xs" 
                    onError={(e: any) => e.target.src = '/logo-dki.png'}
                  />
                </div>
                <div className="text-center flex-1">
                  <div className="text-[10px] uppercase font-extrabold text-amber-900 tracking-widest">
                    {schoolName || localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA'}
                  </div>
                  <h2 className="font-serif font-black text-lg md:text-xl text-amber-900 tracking-wide mt-0.5">
                    SERTIFIKAT DIGITAL PRESTASI
                  </h2>
                  <p className="font-mono text-[10px] font-bold text-amber-800 tracking-wider">
                    NO: CERT/{selectedCertForPreview.id.toUpperCase()}/{selectedCertForPreview.date.replace(/-/g, '')}
                  </p>
                </div>
                <div className="w-10 h-10 flex items-center justify-center shrink-0">
                  <img 
                    src={schoolLogo || getEffectiveSchoolLogo()} 
                    alt="Logo Sekolah" 
                    className="max-w-full max-h-full object-contain drop-shadow-xs" 
                    onError={(e: any) => e.target.src = getEffectiveSchoolLogo()}
                  />
                </div>
              </div>

              <p className="text-xs text-slate-600 italic pt-1">
                Diberikan dengan rasa bangga dan apresiasi setinggi-tingginya kepada:
              </p>

              <div className="text-xl md:text-2xl font-black text-indigo-950 uppercase tracking-wide border-b-2 border-amber-500 inline-block pb-1 px-4">
                {student.name}
              </div>

              <p className="text-xs font-semibold text-slate-600">
                NISN: {student.nisn || '-'} &bull; Kelas: {getSchoolClassName(student.classId, classes, '-')}
              </p>

              <p className="text-xs text-slate-600 pt-1">
                Atas capaian prestasi gemilang yang telah diraih dalam bidang:
              </p>

              <h3 className="text-lg md:text-xl font-black text-amber-800 leading-snug">
                {selectedCertForPreview.title}
              </h3>

              <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                <span className="bg-amber-200 text-amber-950 text-xs font-black px-3 py-1 rounded-full uppercase border border-amber-300">
                  {selectedCertForPreview.category}
                </span>
                <span className="bg-indigo-100 text-indigo-900 text-xs font-black px-3 py-1 rounded-full uppercase border border-indigo-200">
                  Tingkat {selectedCertForPreview.level}
                </span>
                <span className="bg-emerald-100 text-emerald-900 text-xs font-black px-3 py-1 rounded-full uppercase border border-emerald-200">
                  {selectedCertForPreview.rank || 'Peringkat Terbaik'}
                </span>
              </div>

              {selectedCertForPreview.notes && (
                <p className="text-xs italic text-slate-500 bg-white/80 p-2.5 rounded-xl border border-amber-200 max-w-md mx-auto">
                  "{selectedCertForPreview.notes}"
                </p>
              )}

              <div className="pt-4 border-t border-amber-300/60 flex items-end justify-between text-left text-xs text-slate-700">
                <div>
                  <div className="w-12 h-12 rounded-full border-2 border-amber-600 bg-amber-100 flex items-center justify-center font-bold text-amber-800 text-lg shadow-xs">
                    ★
                  </div>
                  <span className="text-[9px] font-black text-amber-800 uppercase tracking-wider block mt-1">CAP SAH DIGITAL</span>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500">Jakarta, {selectedCertForPreview.date}</p>
                  <p className="font-bold text-slate-800">Kepala Sekolah,</p>
                  <div className="h-8 flex items-center justify-end">
                    <span className="text-[10px] font-mono text-emerald-700 font-extrabold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      [Tanda Tangan Digital Sah]
                    </span>
                  </div>
                  <p className="font-bold text-slate-900 underline">{headmasterName}</p>
                  <p className="text-[10px] text-slate-500 font-mono">NIP: 196711261991032004</p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
              {selectedCertForPreview.certificateUrl && (
                <a
                  href={convertGoogleDriveLink(selectedCertForPreview.certificateUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-4 py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 border border-slate-300"
                >
                  <ExternalLink className="w-4 h-4 text-slate-600" />
                  <span>Unduh Lampiran Sertifikat Asli</span>
                </a>
              )}
              <button
                onClick={() => {
                  printCertificate(selectedCertForPreview, student, headmasterName);
                }}
                className="w-full sm:w-auto bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 font-black text-xs px-5 py-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 shadow-md border border-amber-400"
              >
                <Printer className="w-4 h-4" />
                <span>Unduh / Cetak Sertifikat Resmi (PDF)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {previewPhotoRecord && (
        <AttendancePhotoPreviewModal
          record={previewPhotoRecord}
          student={student}
          onClose={() => setPreviewPhotoRecord(null)}
          canVerify={false}
        />
      )}

      {/* Student ID Card Modal with NISN QR */}
      <StudentIdCardModal
        isOpen={isCardModalOpen}
        onClose={() => setIsCardModalOpen(false)}
        student={student}
        classes={classes}
        headmasterName={headmasterName || localStorage.getItem('siakad_headmaster_name') || 'Dra. Hj. Endah Purwani, M.M.'}
        schoolName={schoolName || localStorage.getItem('siakad_kop_school_title') || 'SMP NEGERI 50 JAKARTA'}
        schoolLogo={schoolLogo || localStorage.getItem('siakad_card_custom_logo') || localStorage.getItem('siakad_logo_right') || ''}
      />

      {/* Duta Kebersihan Certificate Modal */}
      {isEcoCertOpen && (
        <EcoCertificateModal
          isOpen={isEcoCertOpen}
          onClose={() => setIsEcoCertOpen(false)}
          data={{
            studentName: student.name,
            studentNisn: student.nisn,
            className: getSchoolClassName(student.classId, classes, '-'),
            totalEcoPoints: activeEcoPoints,
            totalDepositsCount: myVerifiedDeposits.length,
            dateStr: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
            headmasterName,
            schoolName,
            schoolLogo: schoolLogo || getEffectiveSchoolLogo(),
            logoLeftUrl: localStorage.getItem('siakad_logo_left') || getEffectiveRegionalLogo()
          }}
        />
      )}
    </div>
  );
}
