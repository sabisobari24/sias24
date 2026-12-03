import { AlumniRecord, BosBopReport, SchoolClass } from '../types';
import { cleanClassString, findMatchingClass, isSameClass } from './classUtils';

export interface LightweightStudentStatInput {
  id: string;
  nisn?: string;
  classId?: string;
  gender?: string;
  isKjpRecipient?: boolean | string;
  password?: string;
  phone?: string;
  parentPhone?: string;
  address?: string;
  hasPassword?: boolean;
  hasPhone?: boolean;
  hasParentPhone?: boolean;
  hasAddress?: boolean;
}

export interface ClassStatEntry {
  id: string;
  name: string;
  grade: '7' | '8' | '9' | 'other';
  count: number;
  kjpCount: number;
}

export interface AlumniAbsorptionStats {
  totalAlumni: number;
  negeriCount: number;
  swastaCount: number;
  otherCount: number;
  trackedCount: number;
  negeriPercentage: number;
  swastaPercentage: number;
  byLevel: {
    smaNegeri: number;
    smaSwasta: number;
    smkNegeri: number;
    smkSwasta: number;
    maNegeri: number;
    maSwasta: number;
    lainnya: number;
  };
  latestYear: number;
  yearlyBreakdown: Array<{
    year: number;
    total: number;
    negeri: number;
    swasta: number;
    other: number;
  }>;
}

export interface PublicSchoolStats {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  maleCount: number;
  femaleCount: number;
  byGrade: {
    vii: number;
    viii: number;
    ix: number;
    other: number;
  };
  kjpCount: number;
  nonKjpCount: number;
  kjpPercentage: number;
  kjpByGrade: {
    vii: number;
    viii: number;
    ix: number;
    other: number;
  };
  classDistribution: ClassStatEntry[];
  bosBop: {
    reportCount: number;
    year: number;
    bosBudget: number;
    bosExpense: number;
    bosReturnedToState: number;
    bopBudget: number;
    bopExpense: number;
    bopReturnedToState: number;
    allocations: Array<{
      category: string;
      amount: number;
    }>;
  };
  alumni: AlumniAbsorptionStats;
  updatedAt: string;
}

/**
 * Deduplicates student records identically to `deduplicateStudents` in `src/lib/firebase.ts`
 * so public/portal counts and staff rosters match to the exact student.
 */
export function deduplicateStudentInputs<T extends LightweightStudentStatInput>(studentsList: T[]): T[] {
  if (!Array.isArray(studentsList)) return [];

  const seenNisnMap = new Map<string, T>();
  const seenIdMap = new Map<string, T>();
  const removedIds = new Set<string>();

  const scoreRecord = (s: T): number => {
    const hasPwd = Boolean(s.hasPassword || (s.password && String(s.password).trim()));
    const hasPhone = Boolean(s.hasPhone || (s.phone && String(s.phone).trim()));
    const hasParentPhone = Boolean(s.hasParentPhone || (s.parentPhone && String(s.parentPhone).trim()));
    const hasAddress = Boolean(s.hasAddress || (s.address && String(s.address).trim()));
    return (hasPwd ? 5 : 0) + (hasPhone ? 2 : 0) + (hasParentPhone ? 2 : 0) + (hasAddress ? 1 : 0);
  };

  for (const s of studentsList) {
    if (!s || !s.id) continue;
    if (seenIdMap.has(s.id)) {
      removedIds.add(s.id);
      continue;
    }
    seenIdMap.set(s.id, s);

    const nisnKey = s.nisn ? String(s.nisn).trim() : '';
    if (nisnKey) {
      if (seenNisnMap.has(nisnKey)) {
        const existing = seenNisnMap.get(nisnKey)!;
        if (scoreRecord(s) > scoreRecord(existing)) {
          removedIds.add(existing.id);
          seenNisnMap.set(nisnKey, s);
        } else {
          removedIds.add(s.id);
        }
      } else {
        seenNisnMap.set(nisnKey, s);
      }
    }
  }

  return studentsList.filter((s) => s && s.id && !removedIds.has(s.id));
}

export function resolveGradeFromClass(
  classIdOrName: string | undefined | null,
  classes: Array<SchoolClass & { level?: string }> = []
): '7' | '8' | '9' | 'other' {
  const matched = findMatchingClass(classIdOrName, classes);
  const candidates = [
    (matched as (SchoolClass & { level?: string }) | undefined)?.level,
    matched?.name,
    matched?.id,
    classIdOrName,
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = cleanClassString(String(raw));
    if (cleaned.startsWith('7')) return '7';
    if (cleaned.startsWith('8')) return '8';
    if (cleaned.startsWith('9')) return '9';
  }
  return 'other';
}

export function computePublicSchoolStats(params: {
  rawStudents: LightweightStudentStatInput[];
  classes: Array<SchoolClass & { level?: string }>;
  teachersCount: number;
  bosBopReports?: BosBopReport[];
  alumni?: Partial<AlumniRecord>[];
}): PublicSchoolStats {
  const uniqueStudents = deduplicateStudentInputs(params.rawStudents || []);
  const classes = Array.isArray(params.classes) ? params.classes : [];
  const reports = Array.isArray(params.bosBopReports) ? params.bosBopReports : [];
  const alumniList = Array.isArray(params.alumni) ? params.alumni : [];

  const byGrade = { vii: 0, viii: 0, ix: 0, other: 0 };
  const kjpByGrade = { vii: 0, viii: 0, ix: 0, other: 0 };
  let kjpCount = 0;
  let maleCount = 0;
  let femaleCount = 0;

  for (const student of uniqueStudents) {
    const grade = resolveGradeFromClass(student.classId, classes);
    if (grade === '7') byGrade.vii += 1;
    else if (grade === '8') byGrade.viii += 1;
    else if (grade === '9') byGrade.ix += 1;
    else byGrade.other += 1;

    const isKjp = student.isKjpRecipient === true || student.isKjpRecipient === 'true';
    if (isKjp) {
      kjpCount += 1;
      if (grade === '7') kjpByGrade.vii += 1;
      else if (grade === '8') kjpByGrade.viii += 1;
      else if (grade === '9') kjpByGrade.ix += 1;
      else kjpByGrade.other += 1;
    }

    if (String(student.gender || '').trim().toLowerCase() === 'perempuan') {
      femaleCount += 1;
    } else {
      maleCount += 1;
    }
  }

  const totalStudents = uniqueStudents.length;
  const nonKjpCount = Math.max(0, totalStudents - kjpCount);
  const kjpPercentage = totalStudents > 0 ? Math.round((kjpCount / totalStudents) * 100) : 0;

  const classDistribution: ClassStatEntry[] = classes
    .map((cls) => {
      const grade = resolveGradeFromClass(cls.name || cls.id, classes);
      let count = 0;
      let clsKjpCount = 0;
      for (const student of uniqueStudents) {
        if (isSameClass(student.classId, cls.id, classes)) {
          count += 1;
          if (student.isKjpRecipient === true || student.isKjpRecipient === 'true') {
            clsKjpCount += 1;
          }
        }
      }
      return {
        id: cls.id,
        name: cls.name || cls.id,
        grade,
        count,
        kjpCount: clsKjpCount,
      };
    })
    .sort((a, b) => {
      const gradeOrder = (g: ClassStatEntry['grade']) => (g === '7' ? 1 : g === '8' ? 2 : g === '9' ? 3 : 4);
      const diff = gradeOrder(a.grade) - gradeOrder(b.grade);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, 'id');
    });

  let bosBudget = 0;
  let bosExpense = 0;
  let bosReturnedToState = 0;
  let bopBudget = 0;
  let bopExpense = 0;
  let bopReturnedToState = 0;
  let latestYear = new Date().getFullYear();
  const allocationMap = new Map<string, number>();

  for (const r of reports) {
    if (!r) continue;
    const budget = Number(r.budgetTotal) || 0;
    const expense = Number(r.expenseTotal) || 0;
    const returned = Math.max(0, Number(r.returnedToStateAmount) || 0);
    const yr = Number(r.year);
    if (Number.isFinite(yr) && yr > 2000) {
      latestYear = Math.max(latestYear, yr);
    }
    if (r.fundType === 'BOS') {
      bosBudget += budget;
      bosExpense += expense;
      bosReturnedToState += returned;
    } else if (r.fundType === 'BOP') {
      bopBudget += budget;
      bopExpense += expense;
      bopReturnedToState += returned;
    }
    const cat = String(r.category || '').trim() || `Dana ${r.fundType || 'Operasional'}`;
    allocationMap.set(cat, (allocationMap.get(cat) || 0) + expense);
  }

  const allocations = Array.from(allocationMap.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 4);

  let negeriCount = 0;
  let swastaCount = 0;
  let otherCount = 0;
  let alumniLatestYear = new Date().getFullYear();
  const alumniByLevel = {
    smaNegeri: 0,
    smaSwasta: 0,
    smkNegeri: 0,
    smkSwasta: 0,
    maNegeri: 0,
    maSwasta: 0,
    lainnya: 0,
  };
  const alumniYearMap = new Map<number, { year: number; total: number; negeri: number; swasta: number; other: number }>();

  for (const a of alumniList) {
    if (!a || !a.id) continue;
    const rawType = String(a.destinationType || '').trim().toLowerCase();
    const rawLevel = String(a.destinationLevel || '').trim().toUpperCase();
    const gradYear = Number(a.graduationYear) || new Date().getFullYear();
    if (gradYear > 2000) {
      alumniLatestYear = Math.max(alumniLatestYear, gradYear);
    }
    if (!alumniYearMap.has(gradYear)) {
      alumniYearMap.set(gradYear, { year: gradYear, total: 0, negeri: 0, swasta: 0, other: 0 });
    }
    const yrEntry = alumniYearMap.get(gradYear)!;
    yrEntry.total += 1;

    if (rawType === 'negeri') {
      negeriCount += 1;
      yrEntry.negeri += 1;
      if (rawLevel === 'SMA') alumniByLevel.smaNegeri += 1;
      else if (rawLevel === 'SMK') alumniByLevel.smkNegeri += 1;
      else if (rawLevel === 'MA') alumniByLevel.maNegeri += 1;
      else alumniByLevel.lainnya += 1;
    } else if (rawType === 'swasta') {
      swastaCount += 1;
      yrEntry.swasta += 1;
      if (rawLevel === 'SMA') alumniByLevel.smaSwasta += 1;
      else if (rawLevel === 'SMK') alumniByLevel.smkSwasta += 1;
      else if (rawLevel === 'MA') alumniByLevel.maSwasta += 1;
      else alumniByLevel.lainnya += 1;
    } else {
      otherCount += 1;
      yrEntry.other += 1;
      alumniByLevel.lainnya += 1;
    }
  }

  const totalAlumni = negeriCount + swastaCount + otherCount;
  const trackedCount = negeriCount + swastaCount;
  const negeriPercentage = totalAlumni > 0 ? Math.round((negeriCount / totalAlumni) * 100) : 0;
  const swastaPercentage = totalAlumni > 0 ? Math.round((swastaCount / totalAlumni) * 100) : 0;
  const yearlyBreakdown = Array.from(alumniYearMap.values())
    .sort((a, b) => b.year - a.year)
    .slice(0, 5);

  return {
    totalStudents,
    totalTeachers: Math.max(0, Number(params.teachersCount) || 0),
    totalClasses: classes.length,
    maleCount,
    femaleCount,
    byGrade,
    kjpCount,
    nonKjpCount,
    kjpPercentage,
    kjpByGrade,
    classDistribution,
    bosBop: {
      reportCount: reports.length,
      year: latestYear,
      bosBudget,
      bosExpense,
      bosReturnedToState,
      bopBudget,
      bopExpense,
      bopReturnedToState,
      allocations,
    },
    alumni: {
      totalAlumni,
      negeriCount,
      swastaCount,
      otherCount,
      trackedCount,
      negeriPercentage,
      swastaPercentage,
      byLevel: alumniByLevel,
      latestYear: alumniLatestYear,
      yearlyBreakdown,
    },
    updatedAt: new Date().toISOString(),
  };
}
