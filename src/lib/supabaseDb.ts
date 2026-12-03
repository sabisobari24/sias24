import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured, isSupabaseSecretKeyConfigured } from './supabase';
import { safeLocalStorageSet, safeLocalStorageGet } from '../utils/storageHelper';
import { computePublicSchoolStats, PublicSchoolStats } from '../utils/schoolStatsHelper';

const TABLE_NAME = 'sias_documents';

// Known static collections across the entire SIAS application
export const ALL_SIAS_COLLECTIONS = [
  'classes',
  'teachers',
  'students',
  'pending_registrations',
  'web_content',
  'settings',
  'users',
  'violation_types',
  'violations',
  'attendance',
  'counselor_notes',
  'homeroom_notes',
  'parent_messages',
  'exam_schedules',
  'exam_grades',
  'student_submissions',
  'question_banks',
  'absent_teachers',
  'important_events',
  'teaching_journals',
  'bimbingan_journals',
  'bimbingan_schedules',
  'student_achievements',
  'elearning_materials',
  'elearning_progress',
  'pemberkasan_schedules',
  'nomor_surat',
  'inventory_items',
  'inventory_loans',
  'bos_bop_reports',
  'eco_categories',
  'eco_rewards',
  'eco_deposits',
  'eco_redemptions',
  'eco_config',
  'student_permits',
  'ekskul_members',
  'pkks_indicators',
  'pkks_evidences',
  'pkks_assessments',
  'cbt_email_verifications',
  'alumni',
  'library_books',
  'library_book_loans',
] as const;

const XL_COLLECTIONS = new Set<string>([
  'web_content',
  'elearning_materials',
  'pkks_evidences',
  'question_banks',
  'attendance',
  'library_books',
]);

const HEAVY_COLLECTIONS = new Set<string>([
  'student_submissions',
  'elearning_materials',
  'students',
  'attendance',
  'question_banks',
  'pkks_evidences',
  'web_content',
  'library_books',
]);

const STATIC_SWR_COLLECTIONS = new Set<string>([
  'web_content',
  'students',
  'teachers',
  'classes',
  'settings',
  'violation_types',
  'eco_categories',
  'eco_rewards',
  'eco_config',
]);

const STAFF_REALTIME_ROLES = new Set<string>([
  'admin',
  'guru',
  'wali_kelas',
  'bk',
  'guru_wali',
  'piket',
  'pelatih',
  'tendik',
  'pengawas',
]);

const STUDENT_DELTA_COLLECTIONS = [
  'settings',
  'exam_schedules',
  'bimbingan_schedules',
  'pemberkasan_schedules',
  'elearning_materials',
  'student_achievements',
  'library_books',
];

const SCOPED_STUDENT_COLLECTIONS = new Set<string>([
  'student_submissions',
  'exam_grades',
  'attendance',
  'violations',
  'counselor_notes',
  'homeroom_notes',
  'parent_messages',
  'eco_deposits',
  'eco_redemptions',
  'elearning_progress',
  'library_book_loans',
]);

export interface SupabasePoolerStatus {
  poolerConfigured: boolean;
  poolerActive: boolean;
  port: number | null;
  mode: 'transaction_pooler_6543' | 'direct_pooler' | 'rest_https';
  latencyMs?: number;
  checkedAt: number;
}

const poolerState: SupabasePoolerStatus = {
  poolerConfigured: false,
  poolerActive: false,
  port: null,
  mode: 'rest_https',
  checkedAt: 0,
};

let poolerCheckPromise: Promise<SupabasePoolerStatus> | null = null;
const POOLER_RECHECK_MS = 60000;

export function getSupabasePoolerStatus(): SupabasePoolerStatus {
  return { ...poolerState };
}

export async function detectPoolerMode(force = false): Promise<SupabasePoolerStatus> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return getSupabasePoolerStatus();
  }
  const now = Date.now();
  if (!force && poolerState.checkedAt > 0 && now - poolerState.checkedAt < POOLER_RECHECK_MS) {
    return getSupabasePoolerStatus();
  }
  if (poolerCheckPromise && !force) {
    return poolerCheckPromise;
  }

  poolerCheckPromise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    try {
      const resp = await fetch('/api/db/health', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Pooler API not available on host');
      }
      const json = await resp.json();
      poolerState.poolerConfigured = Boolean(json?.poolerConfigured);
      poolerState.poolerActive = Boolean(resp.ok && json?.poolerActive);
      poolerState.port = typeof json?.port === 'number' ? json.port : null;
      poolerState.mode = json?.mode || 'rest_https';
      poolerState.latencyMs = typeof json?.latencyMs === 'number' ? json.latencyMs : undefined;
      poolerState.checkedAt = Date.now();
    } catch {
      poolerState.poolerActive = false;
      poolerState.mode = 'rest_https';
      poolerState.checkedAt = Date.now();
    } finally {
      window.clearTimeout(timer);
      poolerCheckPromise = null;
    }
    return getSupabasePoolerStatus();
  })();

  return poolerCheckPromise;
}

export async function refreshSupabasePoolerStatus(): Promise<SupabasePoolerStatus> {
  return detectPoolerMode(true);
}

async function ensurePoolerReady(): Promise<boolean> {
  if (poolerState.checkedAt === 0 || Date.now() - poolerState.checkedAt >= POOLER_RECHECK_MS) {
    await detectPoolerMode(false);
  }
  return poolerState.poolerActive;
}

class PoolerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PoolerUnavailableError';
  }
}

async function callPoolerApi<T = any>(
  path: string,
  method: 'GET' | 'POST',
  body?: any,
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (resp.status === 404 || resp.status === 503) {
      poolerState.poolerActive = false;
      poolerState.mode = 'rest_https';
      poolerState.checkedAt = Date.now();
      throw new PoolerUnavailableError(`Pooler HTTP ${resp.status}`);
    }
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      poolerState.poolerActive = false;
      poolerState.mode = 'rest_https';
      poolerState.checkedAt = Date.now();
      throw new PoolerUnavailableError('Pooler non-JSON response');
    }
    const json = await resp.json();
    if (!resp.ok) {
      throw new Error(json?.error || `Pooler error ${resp.status}`);
    }
    return json as T;
  } finally {
    window.clearTimeout(timer);
  }
}

type StatusCallback = (status: 'online' | 'offline' | 'high_latency', latency?: number) => void;
let statusNotifier: StatusCallback = () => {};

export function setSupabaseStatusNotifier(cb: StatusCallback) {
  statusNotifier = cb;
}

// Track active role so high-concurrency tiers (1000+ siswa/orangtua/publik) use
// lightweight Broadcast + delta polling + Pooler batch reads instead of holding 1000 open Postgres WAL slots.
let activeClientRole: string | null = null;
let activeStudentKeys: string[] = [];
let deltaPollTimer: number | null = null;
let lastDeltaWatermarkIso: string = new Date().toISOString();
let deltaVisibilityListenerAttached = false;
let lastDeltaCheckMs = 0;

export function setSupabaseActiveStudentKeys(keys: string[]) {
  activeStudentKeys = Array.from(
    new Set((keys || []).map((k) => String(k || '').trim()).filter(Boolean))
  );
}

export function setSupabaseClientRole(role: string | null) {
  const normalized = role ? String(role).toLowerCase().trim() : null;
  if (activeClientRole === normalized) return;
  activeClientRole = normalized;

  if (normalized) {
    ensureBroadcastRealtimeSubscription();
  } else {
    teardownBroadcastRealtimeSubscription();
  }

  if (normalized && STAFF_REALTIME_ROLES.has(normalized)) {
    stopDeltaPolling();
    ensureSharedRealtimeSubscription();
  } else {
    teardownSharedRealtimeSubscription();
    if (normalized) {
      startDeltaPolling();
    } else {
      stopDeltaPolling();
    }
  }
}

// Local sanitization mirror (avoid circular dependency with firebase.ts)
export function sanitizeForStorage(data: any): any {
  if (data === null || data === undefined) {
    return null;
  }
  if (typeof data === 'string') {
    if (/^data:(image\/(png|jpe?g|gif|webp)|application\/pdf|video\/(mp4|webm|ogg));base64,/i.test(data)) {
      return data;
    }
    return data
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
      .replace(/<svg[\s\S]*?>[\s\S]*?<\/svg>/gi, '')
      .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
      .replace(/<embed[\s\S]*?>[\s\S]*?<\/embed>/gi, '')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
      .replace(/<form[\s\S]*?>[\s\S]*?<\/form>/gi, '')
      .replace(/<\/?(?:script|iframe|svg|object|embed|style|link|meta|form)[^>]*>/gi, '')
      .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(javascript|vbscript)\s*:/gi, 'blocked-uri:')
      .replace(/data\s*:\s*text\/html/gi, 'blocked-data:')
      .replace(/dhimasganteng\.netlify\.app[^\s"'>]*/gi, '')
      .replace(/deface\.js/gi, '');
  }
  if (Array.isArray(data)) {
    return data.map(sanitizeForStorage);
  }
  if (typeof data === 'object') {
    if (data instanceof Date) {
      return data.toISOString();
    }
    const clean: any = {};
    for (const key of Object.keys(data)) {
      if (data[key] !== undefined) {
        clean[key] = sanitizeForStorage(data[key]);
      }
    }
    return clean;
  }
  return data;
}

function getLocalDeletedIds(collectionPath: string): Set<string> {
  const existing = safeLocalStorageGet(`siakad_deleted_${collectionPath}`);
  if (existing) {
    try {
      const parsed = JSON.parse(existing);
      if (Array.isArray(parsed)) return new Set(parsed);
    } catch {
      /* ignore */
    }
  }
  return new Set();
}

export function formatSupabaseErrorMessage(err: any): string {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || err || 'Kesalahan koneksi Supabase');

  if (isSupabaseSecretKeyConfigured() || msg.toLowerCase().includes('forbidden use of secret api key in browser')) {
    return 'Kunci API yang terbaca pada VITE_SUPABASE_ANON_KEY masih berupa Secret Key (sb_secret_... / service_role), yang dilarang dipakai di browser. Jika di Vite/Vercel sudah diubah, pastikan juga Secret VITE_SUPABASE_ANON_KEY di Google AI Studio diganti ke Publishable Key (sb_publishable_...) atau anon public key (eyJ...) lalu muat ulang preview.';
  }
  if (code === '42P01' || (msg.includes('sias_documents') && msg.includes('does not exist'))) {
    return 'Tabel public.sias_documents belum dibuat di Supabase. Jalankan skrip SQL setup di Supabase Dashboard -> SQL Editor terlebih dahulu.';
  }
  if (code === '42501' || msg.toLowerCase().includes('row-level security') || msg.toLowerCase().includes('permission denied')) {
    return 'Akses ditolak oleh kebijakan Row Level Security (RLS) Supabase. Pastikan skrip setup SQL terbaru sudah dijalankan.';
  }
  if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('network') || msg.toLowerCase().includes('timeout')) {
    return 'Koneksi ke server Supabase sedang padat atau lambat. Sistem sedang mencoba menghubungkan ulang secara otomatis.';
  }
  return msg;
}

// ============================================================================
// PER-TAB CONCURRENCY LIMITER + RETRY WITH EXPONENTIAL BACKOFF & JITTER
// ============================================================================
const MAX_CONCURRENT_REQUESTS = 3;
const REQUEST_TIMEOUT_MS = 18000;
let activeRequestCount = 0;
const requestQueue: Array<() => void> = [];
let consecutiveNetworkFailures = 0;
let circuitOpenUntilMs = 0;

async function runQueuedSupabaseOp<T>(fn: () => Promise<T>): Promise<T> {
  if (activeRequestCount >= MAX_CONCURRENT_REQUESTS) {
    await new Promise<void>((resolve) => {
      requestQueue.push(resolve);
    });
  }
  activeRequestCount++;
  try {
    return await fn();
  } finally {
    activeRequestCount = Math.max(0, activeRequestCount - 1);
    const next = requestQueue.shift();
    if (next) next();
  }
}

function isRetryableError(err: any): boolean {
  if (err instanceof PoolerUnavailableError) return false;
  const status = Number(err?.status || err?.statusCode || 0);
  if (status === 429 || status === 502 || status === 503 || status === 504 || status === 408) {
    return true;
  }
  const code = String(err?.code || '').toUpperCase();
  if (code === '42P01' || code === '42501' || code === '23505') return false;
  const msg = String(err?.message || err || '').toLowerCase();
  if (
    msg.includes('secret api key') ||
    msg.includes('row-level security') ||
    msg.includes('does not exist')
  ) {
    return false;
  }
  return (
    msg.includes('timeout') ||
    msg.includes('57014') ||
    msg.includes('canceling statement') ||
    msg.includes('abort') ||
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('rate limit') ||
    msg.includes('too many') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('connection') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('429') ||
    msg.includes('pgrst')
  );
}

async function withSupabaseRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<T> {
  if (circuitOpenUntilMs > Date.now() && typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Network offline');
  }
  return runQueuedSupabaseOp(async () => {
    let lastError: any;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let timerId: number | undefined;
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timerId = window.setTimeout(() => reject(new Error('Supabase request timeout')), timeoutMs);
        });
        const res = await Promise.race([operation(), timeoutPromise]);
        if (timerId !== undefined) window.clearTimeout(timerId);
        consecutiveNetworkFailures = 0;
        circuitOpenUntilMs = 0;
        return res;
      } catch (err) {
        if (timerId !== undefined) window.clearTimeout(timerId);
        lastError = err;
        if (attempt >= maxRetries || !isRetryableError(err)) {
          if (isRetryableError(err)) {
            consecutiveNetworkFailures++;
            if (consecutiveNetworkFailures >= 5) {
              circuitOpenUntilMs = Date.now() + 8000;
            }
          }
          throw err;
        }
        // Full randomized jittered exponential backoff to avoid 1000-user thundering herd
        const baseDelay = 400 * Math.pow(2, attempt);
        const jitteredMs = Math.round(baseDelay * (0.5 + Math.random()));
        if (attempt >= 2) {
          statusNotifier('high_latency');
        }
        await new Promise((r) => setTimeout(r, jitteredMs));
      }
    }
    throw lastError;
  });
}

// ============================================================================
// SINGLE SHARED REALTIME CHANNEL (STAFF) + IN-MEMORY & COALESCED BATCH STORE
// ============================================================================
type CollectionListener = (items: any[]) => void;
const collectionListeners = new Map<string, Set<CollectionListener>>();
const singleDocListeners = new Map<string, Set<(docData: any | null) => void>>();
const collectionCache = new Map<string, Map<string, any>>();
const collectionFetchedAt = new Map<string, number>();
const inflightFetches = new Map<string, Promise<any[]>>();
const recentLocalWrites = new Map<string, number>();
let sharedRealtimeChannel: RealtimeChannel | null = null;
let broadcastChannel: RealtimeChannel | null = null;
let broadcastSubscribed = false;
const pendingBroadcastRefreshes = new Set<string>();

// Microtask batch coalescing queue (turns parallel syncCollection calls into ~3-5 batched HTTP calls)
const pendingBatchFetches = new Map<
  string,
  { resolve: (rows: any[]) => void; reject: (err: any) => void }[]
>();
let batchFlushTimer: number | null = null;

const IN_MEMORY_FRESH_MS = 25000;
const LOCAL_SWR_FRESH_MS = 45000;
const STATIC_SWR_FRESH_MS = 120000;

function markRecentLocalWrite(collectionPath: string, id: string) {
  recentLocalWrites.set(`${collectionPath}::${id}`, Date.now());
}

function isRecentLocalWrite(collectionPath: string, id: string, windowMs = 4500): boolean {
  const ts = recentLocalWrites.get(`${collectionPath}::${id}`);
  if (!ts) return false;
  if (Date.now() - ts < windowMs) return true;
  recentLocalWrites.delete(`${collectionPath}::${id}`);
  return false;
}

function parseRowData(raw: any): Record<string, any> | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  return null;
}

function notifyCollectionSubscribers(collectionPath: string) {
  const map = collectionCache.get(collectionPath);
  const deletedIds = getLocalDeletedIds(collectionPath);
  const items = map
    ? Array.from(map.values()).filter((item) => item && item.id && !deletedIds.has(item.id))
    : [];

  if (collectionPath !== 'settings') {
    try {
      safeLocalStorageSet(`siakad_col_initialized_${collectionPath}`, 'true');
      safeLocalStorageSet(`siakad_${collectionPath}`, JSON.stringify(items));
      safeLocalStorageSet(`siakad_sync_ts_${collectionPath}`, String(Date.now()));
    } catch {
      /* ignore localStorage quota overflow */
    }
  }

  const listeners = collectionListeners.get(collectionPath);
  if (listeners) {
    listeners.forEach((cb) => {
      try {
        cb(items);
      } catch (e) {
        console.warn(`[Supabase] Listener error for ${collectionPath}:`, e);
      }
    });
  }

  // Also notify any single-doc listeners (e.g. settings/headmaster)
  if (map) {
    map.forEach((docObj, docId) => {
      const key = `${collectionPath}::${docId}`;
      const docListeners = singleDocListeners.get(key);
      if (docListeners) {
        docListeners.forEach((cb) => {
          try {
            cb(docObj);
          } catch {
            /* ignore */
          }
        });
      }
    });
  }
}

function extractStudentIdsHint(docs: Array<Record<string, any> | null | undefined>): string[] {
  const keys = new Set<string>();
  for (const d of docs) {
    if (!d || typeof d !== 'object') continue;
    if (d.studentId) keys.add(String(d.studentId).trim());
    if (d.nisn) keys.add(String(d.nisn).trim());
  }
  return Array.from(keys).filter(Boolean).slice(0, 20);
}

const PUBLIC_STATS_COLLECTIONS = new Set<string>([
  'students',
  'classes',
  'teachers',
  'bos_bop_reports',
  'alumni',
]);

function emitPublicStatsDirty(col: string) {
  if (!PUBLIC_STATS_COLLECTIONS.has(col)) return;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('siakad_public_stats_dirty', { detail: { col } }));
  }
}

function broadcastSyncMutation(
  col: string,
  ids: string[],
  action: 'upsert' | 'delete',
  studentIds: string[] = []
) {
  emitPublicStatsDirty(col);
  if (!broadcastChannel || !broadcastSubscribed) return;
  try {
    void broadcastChannel.send({
      type: 'broadcast',
      event: 'sias_sync',
      payload: {
        col,
        ids: ids.slice(0, 50),
        action,
        studentIds: studentIds.slice(0, 20),
        ts: Date.now(),
      },
    });
  } catch {
    /* ignore non-critical broadcast send error */
  }
}

function teardownBroadcastRealtimeSubscription() {
  if (broadcastChannel && supabase) {
    try {
      supabase.removeChannel(broadcastChannel);
    } catch {
      /* ignore */
    }
  }
  broadcastChannel = null;
  broadcastSubscribed = false;
}

function ensureBroadcastRealtimeSubscription() {
  if (!supabase || broadcastChannel || !activeClientRole) return;

  broadcastChannel = supabase
    .channel('sias_realtime_broadcast', {
      config: { broadcast: { self: false } },
    })
    .on('broadcast', { event: 'sias_sync' }, ({ payload }) => {
      const col = String(payload?.col || '').trim();
      const ids: string[] = Array.isArray(payload?.ids) ? payload.ids.map(String) : [];
      const action: 'upsert' | 'delete' = payload?.action === 'delete' ? 'delete' : 'upsert';
      const studentIds: string[] = Array.isArray(payload?.studentIds)
        ? payload.studentIds.map(String)
        : [];
      if (!col) return;

      if (PUBLIC_STATS_COLLECTIONS.has(col)) {
        emitPublicStatsDirty(col);
      }

      const isStaff = Boolean(activeClientRole && STAFF_REALTIME_ROLES.has(activeClientRole));

      // Notify student-scoped UI listeners when a scoped collection changes (e.g. CBT reset/grade/attendance)
      if (!isStaff && SCOPED_STUDENT_COLLECTIONS.has(col) && typeof window !== 'undefined') {
        const activeSet = new Set(activeStudentKeys);
        const matchesStudent =
          studentIds.length === 0 || studentIds.some((sid) => activeSet.has(String(sid).trim()));
        if (matchesStudent) {
          const jitter = 200 + Math.floor(Math.random() * 550);
          window.setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('siakad_realtime_scoped_refresh', {
                detail: { col, ids, action },
              })
            );
          }, jitter);
        }
      }

      const hasColSubscriber = collectionListeners.has(col);
      const hasSingleSubscriber = Array.from(singleDocListeners.keys()).some((k) =>
        k.startsWith(`${col}::`)
      );
      if (!hasColSubscriber && !hasSingleSubscriber) return;

      if (action === 'delete') {
        const map = collectionCache.get(col);
        if (map && ids.length > 0) {
          ids.forEach((docId) => {
            map.delete(docId);
            const singleKey = `${col}::${docId}`;
            singleDocListeners.get(singleKey)?.forEach((cb) => cb(null));
          });
          notifyCollectionSubscribers(col);
        }
        return;
      }

      // Skip redundant refetch for Staff if postgres_changes is active and recently wrote
      if (isStaff && ids.length > 0 && ids.every((docId) => isRecentLocalWrite(col, docId))) {
        return;
      }

      if (pendingBroadcastRefreshes.has(col)) return;
      pendingBroadcastRefreshes.add(col);
      const jitterMs = 150 + Math.floor(Math.random() * 600);
      window.setTimeout(() => {
        pendingBroadcastRefreshes.delete(col);
        void fetchCollectionRowsCoalesced(col, true)
          .then(() => {
            notifyCollectionSubscribers(col);
          })
          .catch(() => {
            /* ignore background broadcast sync error */
          });
      }, jitterMs);
    })
    .subscribe((status) => {
      broadcastSubscribed = status === 'SUBSCRIBED';
    });
}

function teardownSharedRealtimeSubscription() {
  if (sharedRealtimeChannel && supabase) {
    try {
      supabase.removeChannel(sharedRealtimeChannel);
    } catch {
      /* ignore */
    }
    sharedRealtimeChannel = null;
  }
}

function ensureSharedRealtimeSubscription() {
  if (!supabase || sharedRealtimeChannel) return;
  if (!activeClientRole || !STAFF_REALTIME_ROLES.has(activeClientRole)) {
    // Public / 1000+ Student tier uses Broadcast + batched Pooler reads + jittered delta polling
    return;
  }

  sharedRealtimeChannel = supabase
    .channel('sias_documents_realtime_sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_NAME },
      (payload) => {
        statusNotifier('online');
        const row = (payload.new && Object.keys(payload.new).length > 0 ? payload.new : payload.old) as any;
        const colName = row?.collection_name;
        const docId = row?.id;
        if (!colName || !docId) return;

        let map = collectionCache.get(colName);
        if (!map) {
          map = new Map<string, any>();
          collectionCache.set(colName, map);
        }

        if (payload.eventType === 'DELETE') {
          map.delete(docId);
          const singleKey = `${colName}::${docId}`;
          singleDocListeners.get(singleKey)?.forEach((cb) => cb(null));
          notifyCollectionSubscribers(colName);
          emitPublicStatsDirty(colName);
          return;
        }

        // Ignore redundant realtime echo caused by this tab's own recent write
        if (isRecentLocalWrite(colName, docId) && map.has(docId)) {
          return;
        }

        const parsedData = parseRowData(row.data);
        // Guard against Postgres WAL omitting large/TOASTed JSONB payloads:
        // only fetch authoritative row if this client actively subscribes to colName, and jitter it.
        if (!parsedData || Object.keys(parsedData).length === 0) {
          const hasSubscriber =
            collectionListeners.has(colName) || singleDocListeners.has(`${colName}::${docId}`);
          if (!hasSubscriber || !supabase) return;
          const jitterMs = 250 + Math.floor(Math.random() * 1200);
          window.setTimeout(() => {
            if (!supabase) return;
            void (async () => {
              try {
                let freshData: Record<string, any> | null = null;
                if (await ensurePoolerReady()) {
                  try {
                    const res = await callPoolerApi<{ doc: any }>(
                      `/api/db/doc/${encodeURIComponent(colName)}/${encodeURIComponent(docId)}`,
                      'GET'
                    );
                    if (res?.doc) freshData = res.doc;
                  } catch {
                    /* fall through to REST */
                  }
                }
                if (!freshData) {
                  const freshRow = await withSupabaseRetry(async () => {
                    const { data, error } = await supabase!
                      .from(TABLE_NAME)
                      .select('id, data')
                      .eq('collection_name', colName)
                      .eq('id', docId)
                      .maybeSingle();
                    if (error) throw error;
                    return data;
                  }, 1);
                  if (!freshRow) return;
                  freshData = parseRowData(freshRow.data);
                }
                if (!freshData || Object.keys(freshData).length === 0) return;
                if (isRecentLocalWrite(colName, docId) && map!.has(docId)) return;
                map!.set(docId, { ...freshData, id: docId });
                notifyCollectionSubscribers(colName);
                emitPublicStatsDirty(colName);
              } catch {
                /* ignore realtime fetch retry failure */
              }
            })();
          }, jitterMs);
          return;
        }

        const docData = { ...parsedData, id: docId };
        map.set(docId, docData);
        notifyCollectionSubscribers(colName);
        emitPublicStatsDirty(colName);
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        statusNotifier('online');
      }
      // Do not mark overall REST connection high_latency on transient Realtime WS reconnects
    });
}

async function runDeltaRefreshNow(force = false) {
  if (!supabase || isSupabaseSecretKeyConfigured()) return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible' && !force) return;
  const now = Date.now();
  if (!force && now - lastDeltaCheckMs < 20000) return;
  if (!force && circuitOpenUntilMs > now) return;
  lastDeltaCheckMs = now;

  try {
    const activeCols = STUDENT_DELTA_COLLECTIONS.filter(
      (col) =>
        collectionListeners.has(col) ||
        Array.from(singleDocListeners.keys()).some((k) => k.startsWith(`${col}::`))
    );
    if (activeCols.length === 0) return;

    const sinceIso = lastDeltaWatermarkIso;
    const startTime = performance.now();
    let changedRows: any[] = [];

    if (await ensurePoolerReady()) {
      try {
        const resp = await callPoolerApi<{ rows: any[] }>('/api/db/delta', 'POST', {
          collections: activeCols,
          since: sinceIso,
        });
        changedRows = resp?.rows || [];
      } catch (err) {
        if (!(err instanceof PoolerUnavailableError)) {
          throw err;
        }
      }
    }

    if (changedRows.length === 0 && !poolerState.poolerActive) {
      changedRows = await withSupabaseRetry(async () => {
        const { data, error } = await supabase!
          .from(TABLE_NAME)
          .select('collection_name, id, data, updated_at')
          .in('collection_name', activeCols)
          .gte('updated_at', sinceIso)
          .limit(500);
        if (error) throw error;
        return data || [];
      }, 1);
    }

    const latency = Math.round(performance.now() - startTime);
    statusNotifier(latency > 2500 ? 'high_latency' : 'online', latency);

    if (changedRows.length === 0) return;

    let maxUpdatedAt = sinceIso;
    const touchedCollections = new Set<string>();
    for (const row of changedRows) {
      const colName = row?.collection_name;
      const docId = row?.id;
      if (!colName || !docId) continue;
      if (row.updated_at && row.updated_at > maxUpdatedAt) {
        maxUpdatedAt = row.updated_at;
      }
      if (isRecentLocalWrite(colName, docId)) continue;
      const parsedData = parseRowData(row.data);
      if (!parsedData) continue;

      let map = collectionCache.get(colName);
      if (!map) {
        map = new Map<string, any>();
        collectionCache.set(colName, map);
      }
      map.set(docId, { ...parsedData, id: docId });
      touchedCollections.add(colName);
    }
    lastDeltaWatermarkIso = maxUpdatedAt;
    touchedCollections.forEach((c) => {
      collectionFetchedAt.set(c, Date.now());
      notifyCollectionSubscribers(c);
    });
  } catch {
    statusNotifier('high_latency');
  }
}

function handleDeltaVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    const delay = 400 + Math.floor(Math.random() * 1500);
    window.setTimeout(() => {
      void runDeltaRefreshNow(false);
    }, delay);
  }
}

function startDeltaPolling() {
  if (typeof window === 'undefined') return;
  if (!deltaVisibilityListenerAttached && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleDeltaVisibilityChange);
    deltaVisibilityListenerAttached = true;
  }
  if (deltaPollTimer !== null) return;

  const scheduleNext = () => {
    // 45s to 70s randomized jitter so 1000 students spread delta checks evenly
    const intervalMs = 45000 + Math.floor(Math.random() * 25000);
    deltaPollTimer = window.setTimeout(async () => {
      deltaPollTimer = null;
      if (activeClientRole && !STAFF_REALTIME_ROLES.has(activeClientRole)) {
        await runDeltaRefreshNow(false);
        scheduleNext();
      }
    }, intervalMs);
  };
  scheduleNext();
}

function stopDeltaPolling() {
  if (deltaPollTimer !== null) {
    window.clearTimeout(deltaPollTimer);
    deltaPollTimer = null;
  }
}

async function fetchCollectionGroup(collectionNames: string[]): Promise<Record<string, any[]>> {
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error('Forbidden use of secret API key in browser');
  }
  if (!supabase || collectionNames.length === 0) return {};

  // Fast-path: Server Connection Pooler (Port 6543 + single-flight micro-cache)
  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ grouped: Record<string, any[]> }>(
        '/api/db/collections/batch',
        'POST',
        { collections: collectionNames },
        20000
      );
      const now = Date.now();
      const result: Record<string, any[]> = {};
      for (const colName of collectionNames) {
        const items = Array.isArray(resp?.grouped?.[colName]) ? resp.grouped[colName] : [];
        const colMap = new Map<string, any>();
        for (const item of items) {
          if (item && item.id) {
            colMap.set(item.id, item);
          }
        }
        collectionCache.set(colName, colMap);
        collectionFetchedAt.set(colName, now);
        result[colName] = Array.from(colMap.values());
      }
      statusNotifier('online');
      return result;
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Falling back to REST HTTPS for collection batch:', err);
      }
    }
  }

  const grouped = new Map<string, Map<string, any>>();
  collectionNames.forEach((name) => {
    grouped.set(name, new Map<string, any>());
  });

  // Small page sizes for heavy JSONB/base64 collections keep every Postgres query under ~400ms
  // and safely below Supabase's default 3s anon statement_timeout.
  const hasXl = collectionNames.some((c) => XL_COLLECTIONS.has(c));
  const hasHeavy = collectionNames.some((c) => HEAVY_COLLECTIONS.has(c));
  const pageSize = hasXl ? 60 : hasHeavy ? 150 : 500;
  let from = 0;

  while (true) {
    const pageRows = await withSupabaseRetry(async () => {
      const q =
        collectionNames.length === 1
          ? supabase!
              .from(TABLE_NAME)
              .select('collection_name, id, data')
              .eq('collection_name', collectionNames[0])
              .order('id', { ascending: true })
              .range(from, from + pageSize - 1)
          : supabase!
              .from(TABLE_NAME)
              .select('collection_name, id, data')
              .in('collection_name', collectionNames)
              .order('collection_name', { ascending: true })
              .order('id', { ascending: true })
              .range(from, from + pageSize - 1);

      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    });

    for (const row of pageRows) {
      const colName = row?.collection_name || (collectionNames.length === 1 ? collectionNames[0] : '');
      if (!colName || !row?.id) continue;
      let colMap = grouped.get(colName);
      if (!colMap) {
        colMap = new Map<string, any>();
        grouped.set(colName, colMap);
      }
      const existingMemMap = collectionCache.get(colName);
      const parsedData = parseRowData(row.data);
      if (parsedData && Object.keys(parsedData).length > 0) {
        colMap.set(row.id, { ...parsedData, id: row.id });
      } else if (existingMemMap?.has(row.id)) {
        colMap.set(row.id, existingMemMap.get(row.id));
      } else {
        colMap.set(row.id, { id: row.id });
      }
    }

    if (pageRows.length < pageSize) break;
    from += pageSize;
  }

  // Bulk transfer succeeded; mark online without overwriting ping RTT with multi-row transfer duration.
  statusNotifier('online');

  const now = Date.now();
  const result: Record<string, any[]> = {};
  grouped.forEach((colMap, colName) => {
    collectionCache.set(colName, colMap);
    collectionFetchedAt.set(colName, now);
    result[colName] = Array.from(colMap.values());
  });
  return result;
}

async function flushPendingBatchFetches() {
  batchFlushTimer = null;
  if (pendingBatchFetches.size === 0) return;

  const snapshot = Array.from(pendingBatchFetches.entries());
  pendingBatchFetches.clear();

  const lightCols: string[] = [];
  const heavyCols: string[] = [];
  const resolversMap = new Map<string, Array<{ resolve: (rows: any[]) => void; reject: (err: any) => void }>>();

  for (const [col, waiters] of snapshot) {
    resolversMap.set(col, waiters);
    if (HEAVY_COLLECTIONS.has(col)) {
      heavyCols.push(col);
    } else {
      lightCols.push(col);
    }
  }

  // Group light collections into chunks of 8 per single HTTP query
  const chunks: string[][] = [];
  const BATCH_CHUNK_SIZE = 8;
  for (let i = 0; i < lightCols.length; i += BATCH_CHUNK_SIZE) {
    chunks.push(lightCols.slice(i, i + BATCH_CHUNK_SIZE));
  }
  // Keep heavy collections isolated so one big table never stalls fast config/schedule loads
  for (const hCol of heavyCols) {
    chunks.push([hCol]);
  }

  await Promise.all(
    chunks.map(async (colsChunk) => {
      try {
        const groupedResults = await fetchCollectionGroup(colsChunk);
        for (const col of colsChunk) {
          const rows = groupedResults[col] || [];
          resolversMap.get(col)?.forEach((w) => w.resolve(rows));
        }
      } catch (err) {
        for (const col of colsChunk) {
          resolversMap.get(col)?.forEach((w) => w.reject(err));
        }
      }
    })
  );
}

function fetchCollectionRowsCoalesced(collectionPath: string, forceFresh = false): Promise<any[]> {
  if (!forceFresh) {
    const lastFetched = collectionFetchedAt.get(collectionPath) || 0;
    const memMap = collectionCache.get(collectionPath);
    if (memMap && Date.now() - lastFetched < IN_MEMORY_FRESH_MS) {
      return Promise.resolve(Array.from(memMap.values()));
    }
  }

  const existingInflight = inflightFetches.get(collectionPath);
  if (existingInflight) return existingInflight;

  const promise = new Promise<any[]>((resolve, reject) => {
    const list = pendingBatchFetches.get(collectionPath) || [];
    list.push({ resolve, reject });
    pendingBatchFetches.set(collectionPath, list);

    if (batchFlushTimer === null) {
      batchFlushTimer = window.setTimeout(() => {
        void flushPendingBatchFetches();
      }, 35);
    }
  }).finally(() => {
    inflightFetches.delete(collectionPath);
  });

  inflightFetches.set(collectionPath, promise);
  return promise;
}

async function fetchCollectionRows(collectionPath: string): Promise<any[]> {
  const existingFetch = inflightFetches.get(collectionPath);
  if (existingFetch) return existingFetch;

  const promise = (async () => {
    const res = await fetchCollectionGroup([collectionPath]);
    return res[collectionPath] || [];
  })();

  inflightFetches.set(collectionPath, promise);
  try {
    return await promise;
  } finally {
    inflightFetches.delete(collectionPath);
  }
}

function getCachedMergedDoc(collectionPath: string, id: string): Record<string, any> | null {
  const memDoc = collectionCache.get(collectionPath)?.get(id);
  if (memDoc && typeof memDoc === 'object') return memDoc;

  const localStr = safeLocalStorageGet(`siakad_${collectionPath}`);
  if (localStr) {
    try {
      const parsed = JSON.parse(localStr);
      if (Array.isArray(parsed)) {
        const found = parsed.find((x: any) => x && x.id === id);
        if (found) return found;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

// ============================================================================
// PUBLIC DROP-IN ADAPTER FUNCTIONS
// ============================================================================

export function supabaseSyncCollection<T extends { id: string }>(
  collectionPath: string,
  onUpdate: (data: T[]) => void,
  initialData: T[] = []
): () => void {
  const cacheKey = `siakad_${collectionPath}`;
  const initKey = `siakad_col_initialized_${collectionPath}`;
  const syncTsKey = `siakad_sync_ts_${collectionPath}`;
  const deletedIds = getLocalDeletedIds(collectionPath);
  let hasWarmLocalCache = false;

  // Instant cached load (check authoritative in-memory cache first, then localStorage, then initialData)
  const loadFallback = () => {
    const memMap = collectionCache.get(collectionPath);
    if (memMap && memMap.size > 0) {
      const memItems = Array.from(memMap.values()).filter((item: any) => item && item.id && !deletedIds.has(item.id));
      if (memItems.length > 0) {
        hasWarmLocalCache = true;
        onUpdate(memItems as T[]);
        return;
      }
    }

    const cached = safeLocalStorageGet(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const filtered = parsed.filter((item: any) => item && item.id && !deletedIds.has(item.id));
          if (filtered.length > 0) {
            hasWarmLocalCache = true;
            // Hydrate in-memory cache from localStorage so subsequent writes merge fast without extra SELECT
            if (!collectionCache.has(collectionPath)) {
              const map = new Map<string, any>();
              filtered.forEach((item: any) => {
                if (item?.id) map.set(item.id, item);
              });
              collectionCache.set(collectionPath, map);
            }
            onUpdate(filtered as T[]);
            return;
          }
        }
      } catch {
        /* ignore */
      }
    }
    const isAlreadyInitialized = safeLocalStorageGet(initKey) === 'true';
    if ((!isAlreadyInitialized || collectionPath === 'web_content') && initialData.length > 0) {
      onUpdate(initialData.filter((i) => i && i.id && !deletedIds.has(i.id)));
      return;
    }
    onUpdate([]);
  };

  loadFallback();

  let listeners = collectionListeners.get(collectionPath);
  if (!listeners) {
    listeners = new Set();
    collectionListeners.set(collectionPath, listeners);
  }
  listeners.add(onUpdate);

  ensureSharedRealtimeSubscription();

  let cancelled = false;

  const performServerSync = async () => {
    if (cancelled) return;
    if (isSupabaseSecretKeyConfigured()) {
      statusNotifier('offline');
      return;
    }
    if (!supabase) return;
    try {
      const serverItems = await fetchCollectionRowsCoalesced(collectionPath);
      if (cancelled) return;

      if (collectionPath === 'web_content' && initialData.length > 0) {
        const serverMap = new Map<string, any>();
        serverItems.forEach((item) => {
          if (item && item.id) serverMap.set(item.id, item);
        });

        const docsToUpsert: any[] = [];
        for (const baseItem of initialData) {
          if (!baseItem || !baseItem.id || deletedIds.has(baseItem.id)) continue;
          const existing = serverMap.get(baseItem.id);
          if (!existing) {
            serverMap.set(baseItem.id, baseItem);
            docsToUpsert.push(baseItem);
          } else {
            let needsHydration = false;
            const hydrated = { ...existing };
            for (const key of Object.keys(baseItem)) {
              if (hydrated[key] === undefined) {
                hydrated[key] = (baseItem as any)[key];
                needsHydration = true;
              }
            }
            if (needsHydration) {
              serverMap.set(baseItem.id, hydrated);
              docsToUpsert.push(hydrated);
            }
          }
        }

        collectionCache.set(collectionPath, serverMap);

        if (docsToUpsert.length > 0) {
          await supabaseSaveDocumentsBatch(collectionPath, docsToUpsert).catch((seedErr) => {
            console.warn('[Supabase] Partial web_content hydration warning:', formatSupabaseErrorMessage(seedErr));
          });
        }

        notifyCollectionSubscribers(collectionPath);
        return;
      }

      if (serverItems.length === 0 && initialData.length > 0) {
        const initDocId = `init_${collectionPath}`;
        let colInit: any = collectionCache.get('settings')?.get(initDocId) || null;
        if (!colInit) {
          const settingsRows = await fetchCollectionRowsCoalesced('settings').catch(() => []);
          colInit = settingsRows.find((r) => r && r.id === initDocId) || null;
        }

        if (!colInit) {
          const toSeed = initialData.filter((item) => item && item.id && !deletedIds.has(item.id));
          if (toSeed.length > 0) {
            await supabaseSaveDocumentsBatch(collectionPath, toSeed);
          }
          await supabaseSaveDocument('settings', initDocId, {
            initialized: true,
            collection: collectionPath,
            initializedAt: new Date().toISOString(),
          });
          notifyCollectionSubscribers(collectionPath);
          return;
        }
      }

      notifyCollectionSubscribers(collectionPath);
    } catch (err) {
      console.warn(`[Supabase] Failed loading ${collectionPath}:`, formatSupabaseErrorMessage(err));
      statusNotifier('high_latency');
    }
  };

  // SWR Jitter: If browser already has fresh cached data (static/public <= 120s, dynamic <= 45s),
  // defer remote sync with 1.5s-5.0s random jitter so 1000 simultaneous reloads/navigations spread smoothly.
  const lastLocalSyncTs = Number(safeLocalStorageGet(syncTsKey) || 0);
  const swrWindowMs = STATIC_SWR_COLLECTIONS.has(collectionPath) ? STATIC_SWR_FRESH_MS : LOCAL_SWR_FRESH_MS;
  const isLocalCacheFresh = hasWarmLocalCache && lastLocalSyncTs > 0 && Date.now() - lastLocalSyncTs < swrWindowMs;
  let swrTimer: number | null = null;

  if (isLocalCacheFresh && !collectionFetchedAt.has(collectionPath)) {
    const jitterMs = 1500 + Math.floor(Math.random() * 3500);
    swrTimer = window.setTimeout(() => {
      void performServerSync();
    }, jitterMs);
  } else {
    void performServerSync();
  }

  return () => {
    cancelled = true;
    if (swrTimer !== null) window.clearTimeout(swrTimer);
    const set = collectionListeners.get(collectionPath);
    if (set) {
      set.delete(onUpdate);
      if (set.size === 0) collectionListeners.delete(collectionPath);
    }
  };
}

export function supabaseSyncSingleDoc<T extends Record<string, any>>(
  collectionPath: string,
  docId: string,
  onUpdate: (data: T | null) => void,
  defaults?: T
): () => void {
  const key = `${collectionPath}::${docId}`;
  let set = singleDocListeners.get(key);
  if (!set) {
    set = new Set();
    singleDocListeners.set(key, set);
  }
  set.add(onUpdate);

  // Instant memory cache delivery if already synced via coalesced batch
  const memExisting = collectionCache.get(collectionPath)?.get(docId);
  if (memExisting) {
    onUpdate({ ...(defaults || {}), ...memExisting } as T);
  }

  ensureSharedRealtimeSubscription();

  let cancelled = false;
  (async () => {
    if (!supabase) {
      if (defaults) onUpdate(defaults);
      return;
    }
    try {
      // Coalesce into collection batch load instead of opening extra standalone HTTP calls
      const rows = await fetchCollectionRowsCoalesced(collectionPath);
      if (cancelled) return;
      const matched = rows.find((r) => r && r.id === docId);

      statusNotifier('online');

      if (!matched) {
        if (defaults) {
          await supabaseSaveDocument(collectionPath, docId, defaults).catch(() => {});
          onUpdate(defaults);
        } else {
          onUpdate(null);
        }
      } else {
        onUpdate(matched as T);
      }
    } catch (err) {
      console.warn(`[Supabase] Single doc sync fallback (${collectionPath}/${docId}):`, formatSupabaseErrorMessage(err));
      if (defaults && !memExisting) onUpdate(defaults);
    }
  })();

  return () => {
    cancelled = true;
    const listeners = singleDocListeners.get(key);
    if (listeners) {
      listeners.delete(onUpdate);
      if (listeners.size === 0) singleDocListeners.delete(key);
    }
  };
}

export async function supabaseSaveDocument(collectionPath: string, id: string, data: any): Promise<void> {
  if (!id) return;
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error(formatSupabaseErrorMessage(new Error('Forbidden use of secret API key in browser')));
  }
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  // Preserve Firestore merge: true behavior using cached document first;
  // only query remote row if payload is a small sparse patch (<= 2 keys) and not in cache.
  let existingDoc = getCachedMergedDoc(collectionPath, id);
  const incomingKeyCount = data && typeof data === 'object' ? Object.keys(data).length : 0;
  const needsRemoteLookup = !existingDoc && incomingKeyCount > 0 && incomingKeyCount <= 2;

  if (needsRemoteLookup) {
    try {
      let remoteDoc: Record<string, any> | null = null;
      if (await ensurePoolerReady()) {
        try {
          const resp = await callPoolerApi<{ doc: any }>(
            `/api/db/doc/${encodeURIComponent(collectionPath)}/${encodeURIComponent(id)}`,
            'GET'
          );
          if (resp?.doc) remoteDoc = resp.doc;
        } catch {
          /* fall back to REST */
        }
      }
      if (!remoteDoc) {
        const remoteRow = await withSupabaseRetry(async () => {
          const { data: row, error } = await supabase!
            .from(TABLE_NAME)
            .select('data')
            .eq('collection_name', collectionPath)
            .eq('id', id)
            .maybeSingle();
          if (error) throw error;
          return row;
        }, 1);
        remoteDoc = parseRowData(remoteRow?.data);
      }
      if (remoteDoc) {
        existingDoc = remoteDoc;
      }
    } catch {
      /* proceed with available doc */
    }
  }

  const nowIso = new Date().toISOString();
  const cleanPayload = sanitizeForStorage({
    ...(existingDoc || {}),
    ...data,
    id,
    updatedAt: nowIso,
  });

  const startTime = performance.now();
  let savedViaPooler = false;
  if (await ensurePoolerReady()) {
    try {
      await callPoolerApi('/api/db/upsert', 'POST', {
        collection: collectionPath,
        items: [{ id, data: cleanPayload }],
      });
      savedViaPooler = true;
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Save fallback to REST:', err);
      }
    }
  }

  if (!savedViaPooler) {
    await withSupabaseRetry(async () => {
      const { error } = await supabase!
        .from(TABLE_NAME)
        .upsert(
          {
            collection_name: collectionPath,
            id,
            data: cleanPayload,
            updated_at: nowIso,
          },
          { onConflict: 'collection_name,id' }
        );
      if (error) throw error;
    });
  }

  markRecentLocalWrite(collectionPath, id);
  let map = collectionCache.get(collectionPath);
  if (!map) {
    map = new Map();
    collectionCache.set(collectionPath, map);
  }
  map.set(id, cleanPayload);
  collectionFetchedAt.set(collectionPath, Date.now());

  const latency = Math.round(performance.now() - startTime);
  statusNotifier(latency > 4000 ? 'high_latency' : 'online', latency < 4000 ? latency : undefined);
  notifyCollectionSubscribers(collectionPath);
  broadcastSyncMutation(collectionPath, [id], 'upsert', extractStudentIdsHint([cleanPayload]));
}

export async function supabaseDeleteDocument(collectionPath: string, id: string): Promise<void> {
  if (!id) return;
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error(formatSupabaseErrorMessage(new Error('Forbidden use of secret API key in browser')));
  }
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  const existingDoc = getCachedMergedDoc(collectionPath, id);
  let deletedViaPooler = false;
  if (await ensurePoolerReady()) {
    try {
      await callPoolerApi('/api/db/delete', 'POST', {
        collection: collectionPath,
        ids: [id],
      });
      deletedViaPooler = true;
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Delete fallback to REST:', err);
      }
    }
  }

  if (!deletedViaPooler) {
    await withSupabaseRetry(async () => {
      const { error } = await supabase!
        .from(TABLE_NAME)
        .delete()
        .eq('collection_name', collectionPath)
        .eq('id', id);
      if (error) throw error;
    });
  }

  markRecentLocalWrite(collectionPath, id);
  const map = collectionCache.get(collectionPath);
  if (map) map.delete(id);

  statusNotifier('online');
  notifyCollectionSubscribers(collectionPath);
  broadcastSyncMutation(collectionPath, [id], 'delete', extractStudentIdsHint([existingDoc]));
}

export async function supabaseSaveDocumentsBatch(collectionPath: string, items: any[]): Promise<void> {
  if (!items || items.length === 0) return;
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error(formatSupabaseErrorMessage(new Error('Forbidden use of secret API key in browser')));
  }
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  let map = collectionCache.get(collectionPath);
  if (!map) {
    map = new Map();
    collectionCache.set(collectionPath, map);
  }

  const nowIso = new Date().toISOString();
  const stagedDocs: Array<{ id: string; merged: any }> = [];
  const rowsToUpsert = items
    .filter((item) => item && item.id)
    .map((item) => {
      const existing = map!.get(item.id) || {};
      const merged = sanitizeForStorage({
        ...existing,
        ...item,
        id: item.id,
        updatedAt: nowIso,
      });
      stagedDocs.push({ id: item.id, merged });
      return {
        collection_name: collectionPath,
        id: item.id,
        data: merged,
        updated_at: nowIso,
      };
    });

  let savedViaPooler = false;
  if (await ensurePoolerReady()) {
    try {
      await callPoolerApi(
        '/api/db/upsert',
        'POST',
        {
          collection: collectionPath,
          items: stagedDocs.map((d) => ({ id: d.id, data: d.merged })),
        },
        25000
      );
      savedViaPooler = true;
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Batch save fallback to REST:', err);
      }
    }
  }

  if (!savedViaPooler) {
    const chunkSize = 250;
    for (let i = 0; i < rowsToUpsert.length; i += chunkSize) {
      const chunk = rowsToUpsert.slice(i, i + chunkSize);
      await withSupabaseRetry(async () => {
        const { error } = await supabase!
          .from(TABLE_NAME)
          .upsert(chunk, { onConflict: 'collection_name,id' });
        if (error) throw error;
      });
    }
  }

  for (const { id, merged } of stagedDocs) {
    markRecentLocalWrite(collectionPath, id);
    map.set(id, merged);
  }
  collectionFetchedAt.set(collectionPath, Date.now());

  statusNotifier('online');
  notifyCollectionSubscribers(collectionPath);
  broadcastSyncMutation(
    collectionPath,
    stagedDocs.map((d) => d.id),
    'upsert',
    extractStudentIdsHint(stagedDocs.map((d) => d.merged))
  );
}

export async function supabaseDeleteDocumentsBatch(collectionPath: string, ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error(formatSupabaseErrorMessage(new Error('Forbidden use of secret API key in browser')));
  }
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  const validIds = ids.filter(Boolean);
  if (validIds.length === 0) return;

  const map = collectionCache.get(collectionPath);
  const existingDocs = validIds.map((id) => map?.get(id)).filter(Boolean);

  let deletedViaPooler = false;
  if (await ensurePoolerReady()) {
    try {
      await callPoolerApi('/api/db/delete', 'POST', {
        collection: collectionPath,
        ids: validIds,
      });
      deletedViaPooler = true;
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Batch delete fallback to REST:', err);
      }
    }
  }

  if (!deletedViaPooler) {
    const chunkSize = 250;
    for (let i = 0; i < validIds.length; i += chunkSize) {
      const chunk = validIds.slice(i, i + chunkSize);
      await withSupabaseRetry(async () => {
        const { error } = await supabase!
          .from(TABLE_NAME)
          .delete()
          .eq('collection_name', collectionPath)
          .in('id', chunk);
        if (error) throw error;
      });
    }
  }

  if (map) {
    validIds.forEach((id) => {
      markRecentLocalWrite(collectionPath, id);
      map.delete(id);
    });
  }

  statusNotifier('online');
  notifyCollectionSubscribers(collectionPath);
  broadcastSyncMutation(
    collectionPath,
    validIds,
    'delete',
    extractStudentIdsHint(existingDocs)
  );
}

export async function supabaseSyncCollectionWithArray(collectionPath: string, data: any[]): Promise<void> {
  if (!supabase) return;
  const currentRows = await fetchCollectionRows(collectionPath);
  const newIds = new Set(data.map((item) => item?.id).filter(Boolean));
  const idsToDelete = currentRows.map((r) => r.id).filter((id) => id && !newIds.has(id));

  if (idsToDelete.length > 0) {
    await supabaseDeleteDocumentsBatch(collectionPath, idsToDelete);
  }
  if (data.length > 0) {
    await supabaseSaveDocumentsBatch(collectionPath, data);
  }
}

export async function supabaseClearAllCollections(collectionsToClear: string[]): Promise<void> {
  if (!supabase) return;

  if (await ensurePoolerReady()) {
    try {
      await callPoolerApi('/api/db/clear', 'POST', { collections: collectionsToClear });
    } catch {
      /* fallback per collection */
    }
  }

  for (const col of collectionsToClear) {
    collectionCache.set(col, new Map());
    collectionFetchedAt.delete(col);
    safeLocalStorageSet(`siakad_${col}`, JSON.stringify([]));
    safeLocalStorageSet(`siakad_col_initialized_${col}`, 'true');

    if (!poolerState.poolerActive) {
      try {
        await withSupabaseRetry(async () => {
          const { error } = await supabase!
            .from(TABLE_NAME)
            .delete()
            .eq('collection_name', col);
          if (error) throw error;
        });
      } catch (error) {
        console.warn(`[Supabase] Error clearing ${col}:`, formatSupabaseErrorMessage(error));
      }
    }

    await supabaseSaveDocument('settings', `init_${col}`, {
      initialized: true,
      collection: col,
      clearedAt: new Date().toISOString(),
    }).catch(() => {});
    notifyCollectionSubscribers(col);
    broadcastSyncMutation(col, [], 'delete', []);
  }

  await supabaseSaveDocument('settings', 'headmaster', {
    name: 'Dra. Hj. Endah Purwani, M.M.',
    nip: '196711261991032004',
  }).catch(() => {});
}

export async function supabaseGetDocument<T = any>(collectionPath: string, id: string): Promise<T | null> {
  if (!supabase || !id) return null;

  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ doc: T | null }>(
        `/api/db/doc/${encodeURIComponent(collectionPath)}/${encodeURIComponent(id)}`,
        'GET'
      );
      return resp?.doc ?? null;
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Get doc fallback to REST:', err);
      }
    }
  }

  const data = await withSupabaseRetry(async () => {
    const { data: row, error } = await supabase!
      .from(TABLE_NAME)
      .select('id, data')
      .eq('collection_name', collectionPath)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return row;
  });

  if (!data) return null;
  return { ...(data.data || {}), id: data.id } as T;
}

export async function supabaseGetCollectionDocs<T = any>(collectionPath: string): Promise<T[]> {
  return (await fetchCollectionRows(collectionPath)) as T[];
}

export async function supabaseQueryByField<T = any>(
  collectionPath: string,
  field: string,
  value: string
): Promise<T[]> {
  if (!supabase) return [];
  if (!/^[a-zA-Z0-9_]+$/.test(field)) return [];

  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ rows: T[] }>('/api/db/query', 'POST', {
        collection: collectionPath,
        field,
        values: [value],
      });
      return Array.isArray(resp?.rows) ? resp.rows : [];
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Field query fallback to REST:', err);
      }
    }
  }

  const data = await withSupabaseRetry(async () => {
    const { data: rows, error } = await supabase!
      .from(TABLE_NAME)
      .select('id, data')
      .eq('collection_name', collectionPath)
      .filter(`data->>${field}`, 'eq', value);
    if (error) throw error;
    return rows || [];
  });

  return data.map((row: any) => ({ ...(row.data || {}), id: row.id })) as T[];
}

export async function supabaseDeleteByField(
  collectionPath: string,
  field: string,
  value: string
): Promise<number> {
  if (!supabase || !value) return 0;
  const matches = await supabaseQueryByField<{ id: string }>(collectionPath, field, value);
  const ids = matches.map((m) => m.id).filter(Boolean);
  if (ids.length > 0) {
    await supabaseDeleteDocumentsBatch(collectionPath, ids);
  }
  return ids.length;
}

export async function supabaseGetAttendanceWithFilter(dateFilter?: string, limitCount: number = 50) {
  if (!supabase) return { items: [], lastDoc: null };

  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ items: any[] }>('/api/db/attendance', 'POST', {
        dateFilter,
        limitCount,
      });
      return { items: Array.isArray(resp?.items) ? resp.items : [], lastDoc: null };
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Attendance query fallback to REST:', err);
      }
    }
  }

  const data = await withSupabaseRetry(async () => {
    let q = supabase!
      .from(TABLE_NAME)
      .select('id, data')
      .eq('collection_name', 'attendance');

    if (dateFilter) {
      q = q.filter('data->>date', 'eq', dateFilter);
    } else {
      const currentMonth = new Date().toISOString().substring(0, 7);
      q = q.filter('data->>date', 'gte', `${currentMonth}-01`).filter('data->>date', 'lte', `${currentMonth}-31`);
    }

    const { data: rows, error } = await q.limit(limitCount);
    if (error) throw error;
    return rows || [];
  });

  const items = data.map((r: any) => ({ ...(r.data || {}), id: r.id }));
  return { items, lastDoc: null };
}

export async function supabaseQueryByFieldValues<T = any>(
  collectionPath: string,
  field: string,
  values: string[]
): Promise<T[]> {
  if (!supabase) return [];
  if (!/^[a-zA-Z0-9_]+$/.test(field)) return [];
  const cleanValues = Array.from(new Set(values.map((v) => String(v || '').trim()).filter(Boolean)));
  if (cleanValues.length === 0) return [];

  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ rows: T[] }>('/api/db/query', 'POST', {
        collection: collectionPath,
        field,
        values: cleanValues,
      });
      return Array.isArray(resp?.rows) ? resp.rows : [];
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Multi-value query fallback to REST:', err);
      }
    }
  }

  if (cleanValues.length === 1) {
    return supabaseQueryByField<T>(collectionPath, field, cleanValues[0]);
  }

  const data = await withSupabaseRetry(async () => {
    const { data: rows, error } = await supabase!
      .from(TABLE_NAME)
      .select('id, data')
      .eq('collection_name', collectionPath)
      .in(`data->>${field}`, cleanValues);
    if (error) throw error;
    return rows || [];
  });

  return data.map((row: any) => ({ ...(row.data || {}), id: row.id })) as T[];
}

export async function supabaseGetCollectionCount(collectionPath: string): Promise<number> {
  if (!supabase || isSupabaseSecretKeyConfigured()) return 0;

  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ count: number }>(
        `/api/db/count/${encodeURIComponent(collectionPath)}`,
        'GET'
      );
      if (typeof resp?.count === 'number') return resp.count;
    } catch {
      /* fallback to REST */
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const { count, error } = await supabase
      .from(TABLE_NAME)
      .select('id', { count: 'exact', head: true })
      .eq('collection_name', collectionPath)
      .abortSignal(controller.signal);
    if (error) throw error;
    return typeof count === 'number' ? count : 0;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function supabaseGetPublicSchoolStats(): Promise<PublicSchoolStats | null> {
  if (!supabase || isSupabaseSecretKeyConfigured()) return null;

  if (await ensurePoolerReady()) {
    try {
      const resp = await callPoolerApi<{ stats?: PublicSchoolStats }>(
        '/api/db/public-stats',
        'GET',
        undefined,
        12000
      );
      if (resp?.stats && typeof resp.stats.totalStudents === 'number') {
        return resp.stats;
      }
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        console.warn('[Pooler] Public stats fallback to REST:', err);
      }
    }
  }

  try {
    const [grouped, teachersCount] = await Promise.all([
      fetchCollectionGroup(['students', 'classes', 'bos_bop_reports', 'alumni']),
      supabaseGetCollectionCount('teachers'),
    ]);
    const deletedStudentIds = getLocalDeletedIds('students');
    const deletedClassIds = getLocalDeletedIds('classes');
    const deletedBosIds = getLocalDeletedIds('bos_bop_reports');
    const deletedAlumniIds = getLocalDeletedIds('alumni');

    const rawStudents = (grouped.students || []).filter((s) => s && s.id && !deletedStudentIds.has(s.id));
    const classes = (grouped.classes || []).filter((c) => c && c.id && !deletedClassIds.has(c.id));
    const bosBopReports = (grouped.bos_bop_reports || []).filter((r) => r && r.id && !deletedBosIds.has(r.id));
    const alumni = (grouped.alumni || []).filter((a) => a && a.id && !deletedAlumniIds.has(a.id));

    return computePublicSchoolStats({
      rawStudents,
      classes,
      teachersCount,
      bosBopReports,
      alumni,
    });
  } catch (err) {
    console.warn('[Supabase] Public stats fetch failed:', formatSupabaseErrorMessage(err));
    return null;
  }
}

export async function supabasePingServer(): Promise<number> {
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error('Forbidden use of secret API key in browser');
  }
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  const status = await detectPoolerMode(false);
  if (status.poolerActive) {
    try {
      const t0 = performance.now();
      const health = await callPoolerApi<SupabasePoolerStatus>('/api/db/health', 'GET', undefined, 6000);
      if (health?.poolerActive) {
        return typeof health.latencyMs === 'number' ? health.latencyMs : Math.round(performance.now() - t0);
      }
    } catch {
      /* fallback to REST ping */
    }
  }

  // Bypass bulk collection queue so health ping measures true server RTT (~40-200ms) with 0 payload
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  const startTime = performance.now();
  try {
    const { error } = await supabase
      .from(TABLE_NAME)
      .select('id', { head: true })
      .eq('collection_name', 'settings')
      .eq('id', 'headmaster')
      .abortSignal(controller.signal);
    if (error) throw error;
    return Math.round(performance.now() - startTime);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function supabaseTestReadWrite(): Promise<{ readMs: number; totalMs: number }> {
  if (isSupabaseSecretKeyConfigured()) {
    throw new Error('Forbidden use of secret API key in browser');
  }
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');

  const status = await detectPoolerMode(true);
  if (status.poolerActive) {
    try {
      const res = await callPoolerApi<{ readMs: number; totalMs: number }>('/api/db/test', 'POST', {}, 10000);
      if (typeof res?.totalMs === 'number') {
        return res;
      }
    } catch (err) {
      if (!(err instanceof PoolerUnavailableError)) {
        throw err;
      }
    }
  }

  const startTime = performance.now();
  await withSupabaseRetry(async () => {
    const { error: readErr } = await supabase!
      .from(TABLE_NAME)
      .select('id')
      .eq('collection_name', 'settings')
      .eq('id', 'headmaster')
      .maybeSingle();
    if (readErr) throw readErr;
  }, 1);
  const readMs = Math.round(performance.now() - startTime);

  const testPayload = {
    id: 'connection-test',
    timestamp: new Date().toISOString(),
    message: 'Tes diagnosa mandiri Supabase PostgreSQL dari peramban pengguna',
    test: true,
  };
  await withSupabaseRetry(async () => {
    const { error: writeErr } = await supabase!
      .from(TABLE_NAME)
      .upsert(
        {
          collection_name: 'system_diagnostics',
          id: 'connection-test',
          data: testPayload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'collection_name,id' }
      );
    if (writeErr) throw writeErr;
  }, 1);

  const totalMs = Math.round(performance.now() - startTime);
  return { readMs, totalMs };
}

let cachedSupabaseGoogleEnabled: boolean | null = null;

/**
 * Checks whether Google OAuth provider is enabled on the user's Supabase Pro project.
 */
export async function isSupabaseGoogleOAuthEnabled(): Promise<boolean> {
  if (!isSupabaseConfigured() || !supabase) return false;
  if (cachedSupabaseGoogleEnabled !== null) return cachedSupabaseGoogleEnabled;

  const supabaseUrl = ((import.meta.env.VITE_SUPABASE_URL as string) || '').trim();
  const anonKey = (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) ||
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
    ''
  ).trim();
  if (!supabaseUrl || !anonKey) return false;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    const resp = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) {
      cachedSupabaseGoogleEnabled = false;
      return false;
    }
    const json = await resp.json();
    cachedSupabaseGoogleEnabled = Boolean(json?.external?.google);
    return cachedSupabaseGoogleEnabled;
  } catch {
    return false;
  }
}

export async function getSupabaseVerifiedEmail(): Promise<string> {
  if (!isSupabaseConfigured() || !supabase) return '';
  try {
    const { data } = await supabase.auth.getSession();
    return String(data?.session?.user?.email || '').trim();
  } catch {
    return '';
  }
}

export async function signInWithGoogleSupabase(redirectTo?: string): Promise<{ success: boolean; redirected?: boolean; error?: string }> {
  if (!isSupabaseConfigured() || !supabase) {
    return { success: false, error: 'Supabase belum dikonfigurasi.' };
  }
  try {
    const enabled = await isSupabaseGoogleOAuthEnabled();
    if (!enabled) {
      return { success: false, error: 'SUPABASE_GOOGLE_DISABLED' };
    }
    const targetRedirect = redirectTo || (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: targetRedirect,
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error || !data?.url) {
      return { success: false, error: error?.message || 'Gagal memulai autentikasi Google melalui Supabase.' };
    }
    window.location.assign(data.url);
    return { success: true, redirected: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Gagal menghubungkan ke Supabase Auth.' };
  }
}

export async function recordCbtEmailVerificationInSupabase(
  studentId: string,
  studentName: string,
  examId: string,
  email: string
): Promise<void> {
  if (!isSupabaseConfigured() || !supabase || !email) return;
  const safeId = (studentId || studentName || 'siswa').replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const docId = `cbt-email-${safeId}-${examId}`;
  await supabaseSaveDocument('cbt_email_verifications', docId, {
    id: docId,
    studentId: studentId || safeId,
    studentName,
    examId,
    email: email.trim().toLowerCase(),
    provider: 'supabase',
    verifiedAt: new Date().toISOString(),
  });
}
