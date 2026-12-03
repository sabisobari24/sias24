import express from 'express';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import mammoth from 'mammoth';
import { Pool } from 'pg';
import { computePublicSchoolStats } from './src/utils/schoolStatsHelper.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// ============================================================================
// SUPABASE CONNECTION POOLER (PORT 6543 - SUPAVISOR TRANSACTION MODE)
// ============================================================================
const SAFE_COL_REGEX = /^[a-zA-Z0-9_-]{1,120}$/;
const SAFE_FIELD_EXPR: Record<string, string> = {
  studentId: "(data->>'studentId')",
  nisn: "(data->>'nisn')",
  nip: "(data->>'nip')",
  email: "(data->>'email')",
  parentPhone: "(data->>'parentPhone')",
  parentEmail: "(data->>'parentEmail')",
  classId: "(data->>'classId')",
  examId: "(data->>'examId')",
  examScheduleId: "(data->>'examScheduleId')",
  teacherId: "(data->>'teacherId')",
  date: "(data->>'date')",
  nipOrNisnOrNik: "(data->>'nipOrNisnOrNik')",
};

const STATIC_CACHE_COLS = new Set([
  'web_content',
  'settings',
  'classes',
  'violation_types',
  'eco_categories',
  'eco_rewards',
  'eco_config',
  'pkks_indicators',
]);

const MEDIUM_CACHE_COLS = new Set([
  'students',
  'teachers',
  'exam_schedules',
  'bimbingan_schedules',
  'pemberkasan_schedules',
  'elearning_materials',
  'question_banks',
  'library_books',
]);

function getServerCacheTtlMs(collection: string): number {
  if (STATIC_CACHE_COLS.has(collection)) return 30000;
  if (MEDIUM_CACHE_COLS.has(collection)) return 12000;
  return 4000;
}

function resolvePoolerConnection(): { url: string; port: number | null; isTransactionPooler: boolean } {
  const raw = (
    process.env.SUPABASE_DB_POOLER_URL ||
    process.env.DATABASE_URL ||
    ''
  ).trim();
  if (!raw || raw.includes('[PASSWORD]') || raw.includes('[PROJECT-REF]')) {
    return { url: '', port: null, isTransactionPooler: false };
  }

  try {
    const parsed = new URL(raw);
    if (parsed.hostname.includes('pooler.supabase.com') && (!parsed.port || parsed.port === '5432')) {
      parsed.port = '6543';
    }
    if (parsed.port === '6543' && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
    }
    const portNum = parsed.port ? Number(parsed.port) : 5432;
    return {
      url: parsed.toString(),
      port: portNum,
      isTransactionPooler: portNum === 6543,
    };
  } catch {
    return { url: raw, port: raw.includes(':6543') ? 6543 : null, isTransactionPooler: raw.includes(':6543') };
  }
}

const poolerMeta = resolvePoolerConnection();
const pgPool: Pool | null = poolerMeta.url
  ? new Pool({
      connectionString: poolerMeta.url,
      max: Math.min(Math.max(Number(process.env.PG_POOL_MAX) || 20, 5), 40),
      idleTimeoutMillis: 25000,
      connectionTimeoutMillis: 8000,
      statement_timeout: 15000,
      ssl: { rejectUnauthorized: false },
    })
  : null;

if (pgPool) {
  pgPool.on('error', (err) => {
    console.warn('[Supabase Pooler] Idle client notice:', err?.message || err);
  });
}

const serverCache = new Map<string, { value: any; expiresAt: number }>();
const serverInflight = new Map<string, Promise<any>>();
const MAX_SERVER_CACHE_ENTRIES = 300;

function getCachedValue<T>(key: string): T | null {
  const entry = serverCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    serverCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function setCachedValue(key: string, value: any, ttlMs: number) {
  if (serverCache.size >= MAX_SERVER_CACHE_ENTRIES) {
    const firstKey = serverCache.keys().next().value;
    if (firstKey) serverCache.delete(firstKey);
  }
  serverCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function invalidateCollectionCache(collection: string) {
  const prefix = `${collection}::`;
  for (const key of serverCache.keys()) {
    if (key === `col::${collection}` || key.startsWith(prefix) || key.startsWith(`cnt::${collection}`) || (key.startsWith(`att::`) && collection === 'attendance')) {
      serverCache.delete(key);
    }
  }
  if (collection === 'students' || collection === 'classes' || collection === 'teachers' || collection === 'bos_bop_reports' || collection === 'alumni') {
    serverCache.delete('public::stats');
  }
}

async function coalesceServerQuery<T>(
  cacheKey: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = getCachedValue<T>(cacheKey);
  if (cached !== null) return cached;

  const inflight = serverInflight.get(cacheKey);
  if (inflight) return inflight as Promise<T>;

  const promise = fetcher()
    .then((result) => {
      if (ttlMs > 0) {
        setCachedValue(cacheKey, result, ttlMs);
      }
      return result;
    })
    .finally(() => {
      serverInflight.delete(cacheKey);
    });

  serverInflight.set(cacheKey, promise);
  return promise;
}

type CbtQuestionType = 'pilihan_ganda' | 'pilihan_ganda_kompleks' | 'campuran' | 'essay';

interface GeneratedQuestionPayload {
  id: string;
  type: CbtQuestionType;
  text: string;
  options: string[];
  correctAnswers: string[];
  weight: number;
  formula?: string;
}

function normalizeQuestionType(rawType?: string): CbtQuestionType {
  const val = String(rawType || '').toLowerCase().trim();
  if (val === 'pilihan_ganda_kompleks' || val.includes('kompleks')) return 'pilihan_ganda_kompleks';
  if (val === 'campuran' || val.includes('isian') || val.includes('singkat')) return 'campuran';
  if (val === 'essay' || val.includes('uraian')) return 'essay';
  return 'pilihan_ganda';
}

function normalizeOptionList(rawOptions: unknown): string[] {
  if (!Array.isArray(rawOptions)) return [];
  return rawOptions
    .map((opt, idx) => {
      const cleaned = String(opt || '')
        .replace(/\[KUNCI_(?:MERAH|TERTANDAI)\]/gi, '')
        .trim();
      if (!cleaned) return '';
      const letter = String.fromCharCode(65 + idx);
      const withoutPrefix = cleaned.replace(/^[A-Ea-e][.):\s]+/, '').trim();
      return `${letter}. ${withoutPrefix || cleaned}`;
    })
    .filter(Boolean)
    .slice(0, 5);
}

function alignCorrectAnswers(
  type: CbtQuestionType,
  options: string[],
  rawCorrect: unknown
): string[] {
  const list = Array.isArray(rawCorrect)
    ? rawCorrect.map((x) => String(x || '').replace(/\[KUNCI_(?:MERAH|TERTANDAI)\]/gi, '').trim()).filter(Boolean)
    : typeof rawCorrect === 'string' && rawCorrect.trim()
      ? [rawCorrect.replace(/\[KUNCI_(?:MERAH|TERTANDAI)\]/gi, '').trim()]
      : [];

  if (type === 'pilihan_ganda' || type === 'pilihan_ganda_kompleks') {
    if (options.length === 0) return [];
    const matched: string[] = [];

    for (const ans of list) {
      const exact = options.find((o) => o.toLowerCase() === ans.toLowerCase());
      if (exact && !matched.includes(exact)) {
        matched.push(exact);
        continue;
      }

      const letterMatch = ans.match(/^([A-Ea-e])(?:[.):\s]|$)/);
      if (letterMatch) {
        const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (options[idx] && !matched.includes(options[idx])) {
          matched.push(options[idx]);
          continue;
        }
      }

      const cleanAns = ans.replace(/^[A-Ea-e][.):\s]+/, '').trim().toLowerCase();
      const partial = options.find(
        (o) => o.replace(/^[A-Ea-e][.):\s]+/, '').trim().toLowerCase() === cleanAns
      );
      if (partial && !matched.includes(partial)) {
        matched.push(partial);
      }
    }

    if (matched.length === 0) {
      matched.push(options[0]);
    }
    return type === 'pilihan_ganda' ? [matched[0]] : matched;
  }

  return list.length > 0 ? [list[0]] : ['Sesuai kunci jawaban pada dokumen soal.'];
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function isRedHexColor(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r >= 150 && g <= 95 && b <= 95;
}

function convertOmmlToReadableText(omml: string): string {
  let out = omml;
  // Convert fractions <m:f>...<m:num>A</m:num>...<m:den>B</m:den>...</m:f> iteratively (handles nested fractions too)
  for (let pass = 0; pass < 4; pass++) {
    const next = out.replace(
      /<m:f\b[^>]*>[\s\S]*?<m:num\b[^>]*>([\s\S]*?)<\/m:num>[\s\S]*?<m:den\b[^>]*>([\s\S]*?)<\/m:den>[\s\S]*?<\/m:f>/g,
      (_, numXml, denXml) => {
        const num = decodeXmlEntities(numXml.replace(/<[^>]+>/g, '')).trim();
        const den = decodeXmlEntities(denXml.replace(/<[^>]+>/g, '')).trim();
        if (!num && !den) return '';
        const fmtNum = /[\s+\-×÷]/.test(num) ? `(${num})` : num;
        const fmtDen = /[\s+\-×÷]/.test(den) ? `(${den})` : den;
        return ` ${fmtNum}/${fmtDen} `;
      }
    );
    if (next === out) break;
    out = next;
  }

  // Superscripts & subscripts
  out = out.replace(
    /<m:sSup\b[^>]*>[\s\S]*?<m:e\b[^>]*>([\s\S]*?)<\/m:e>[\s\S]*?<m:sup\b[^>]*>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSup>/g,
    (_, baseXml, supXml) => {
      const base = decodeXmlEntities(baseXml.replace(/<[^>]+>/g, '')).trim();
      const sup = decodeXmlEntities(supXml.replace(/<[^>]+>/g, '')).trim();
      return `${base}^${sup}`;
    }
  );
  out = out.replace(
    /<m:sSub\b[^>]*>[\s\S]*?<m:e\b[^>]*>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub\b[^>]*>([\s\S]*?)<\/m:sub>[\s\S]*?<\/m:sSub>/g,
    (_, baseXml, subXml) => {
      const base = decodeXmlEntities(baseXml.replace(/<[^>]+>/g, '')).trim();
      const sub = decodeXmlEntities(subXml.replace(/<[^>]+>/g, '')).trim();
      return `${base}_${sub}`;
    }
  );

  // Radicals
  out = out.replace(
    /<m:rad\b[^>]*>[\s\S]*?<m:e\b[^>]*>([\s\S]*?)<\/m:e>[\s\S]*?<\/m:rad>/g,
    (_, bodyXml) => {
      const body = decodeXmlEntities(bodyXml.replace(/<[^>]+>/g, '')).trim();
      return `√(${body})`;
    }
  );

  return decodeXmlEntities(out.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractZipEntryBuffer(zipBuffer: Buffer, targetName: string): Buffer | null {
  try {
    // Locate End of Central Directory record (PK\x05\x06) scanning backwards
    let eocdOffset = -1;
    const minOffset = Math.max(0, zipBuffer.length - 65557);
    for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
      if (
        zipBuffer[i] === 0x50 &&
        zipBuffer[i + 1] === 0x4b &&
        zipBuffer[i + 2] === 0x05 &&
        zipBuffer[i + 3] === 0x06
      ) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) return null;

    const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
    const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
    let cursor = centralDirOffset;

    for (let idx = 0; idx < totalEntries && cursor + 46 <= zipBuffer.length; idx++) {
      if (
        zipBuffer[cursor] !== 0x50 ||
        zipBuffer[cursor + 1] !== 0x4b ||
        zipBuffer[cursor + 2] !== 0x01 ||
        zipBuffer[cursor + 3] !== 0x02
      ) {
        break;
      }

      const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
      const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
      const fileNameLen = zipBuffer.readUInt16LE(cursor + 28);
      const extraLen = zipBuffer.readUInt16LE(cursor + 30);
      const commentLen = zipBuffer.readUInt16LE(cursor + 32);
      const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

      const entryName = zipBuffer.toString('utf8', cursor + 46, cursor + 46 + fileNameLen);
      cursor += 46 + fileNameLen + extraLen + commentLen;

      if (entryName === targetName) {
        if (localHeaderOffset + 30 > zipBuffer.length) return null;
        const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
        if (compressionMethod === 0) return compressedData;
        if (compressionMethod === 8) return zlib.inflateRawSync(compressedData);
        return null;
      }
    }
  } catch (err) {
    console.warn('ZIP parse warning:', err);
  }
  return null;
}

function parseNumberingXmlServer(numberingXml: string): {
  numToAbstract: Record<string, string>;
  abstractFormats: Record<string, Record<string, string>>;
} {
  const numToAbstract: Record<string, string> = {};
  const abstractFormats: Record<string, Record<string, string>> = {};

  const abstractMatches = numberingXml.match(/<w:abstractNum\b[\s\S]*?<\/w:abstractNum>/g) || [];
  for (const abs of abstractMatches) {
    const absIdMatch = abs.match(/w:abstractNumId="([^"]+)"/);
    if (!absIdMatch) continue;
    const absId = absIdMatch[1];
    abstractFormats[absId] = {};

    const lvlMatches = abs.match(/<w:lvl\b[\s\S]*?<\/w:lvl>/g) || [];
    for (const lvl of lvlMatches) {
      const ilvlMatch = lvl.match(/w:ilvl="([^"]+)"/);
      const fmtMatch = lvl.match(/<w:numFmt\b[^>]*w:val="([^"]+)"/);
      if (ilvlMatch && fmtMatch) {
        abstractFormats[absId][ilvlMatch[1]] = fmtMatch[1];
      }
    }
  }

  const numMatches = numberingXml.match(/<w:num\b[\s\S]*?<\/w:num>/g) || [];
  for (const num of numMatches) {
    const numIdMatch = num.match(/w:numId="([^"]+)"/);
    const absRefMatch = num.match(/<w:abstractNumId\b[^>]*w:val="([^"]+)"/);
    if (numIdMatch && absRefMatch) {
      numToAbstract[numIdMatch[1]] = absRefMatch[1];
    }
  }

  return { numToAbstract, abstractFormats };
}

function formatNumberingPrefixServer(fmt: string, count: number): string {
  if (fmt === 'upperLetter') {
    const idx = Math.max(0, (count - 1) % 26);
    return `${String.fromCharCode(65 + idx)}. `;
  }
  if (fmt === 'lowerLetter') {
    const idx = Math.max(0, (count - 1) % 26);
    return `${String.fromCharCode(97 + idx)}. `;
  }
  if (fmt === 'decimal' || fmt === 'decimalZero') {
    return `${count}. `;
  }
  return '';
}

function extractRichDocxText(docxBuffer: Buffer): string {
  const xmlBuf = extractZipEntryBuffer(docxBuffer, 'word/document.xml');
  if (!xmlBuf) return '';
  const xml = xmlBuf.toString('utf8');
  const numberingBuf = extractZipEntryBuffer(docxBuffer, 'word/numbering.xml');
  const numberingInfo = numberingBuf
    ? parseNumberingXmlServer(numberingBuf.toString('utf8'))
    : null;

  const listCounters: Record<string, number> = {};
  const paragraphs = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
  const lines: string[] = [];

  for (const pXml of paragraphs) {
    let autoPrefix = '';
    const numPrMatch = pXml.match(/<w:numPr\b[\s\S]*?<\/w:numPr>/);
    if (numPrMatch && numberingInfo) {
      const numIdMatch = numPrMatch[0].match(/<w:numId\b[^>]*w:val="([^"]+)"/);
      const ilvlMatch = numPrMatch[0].match(/<w:ilvl\b[^>]*w:val="([^"]+)"/);
      const numId = numIdMatch?.[1];
      const ilvl = ilvlMatch?.[1] || '0';
      if (numId) {
        const counterKey = `${numId}:${ilvl}`;
        if (ilvl === '0') {
          Object.keys(listCounters).forEach((k) => {
            if (k.startsWith(`${numId}:`) && k !== counterKey) {
              delete listCounters[k];
            }
          });
        }
        listCounters[counterKey] = (listCounters[counterKey] || 0) + 1;
        const absId = numberingInfo.numToAbstract[numId];
        const fmt = (absId && numberingInfo.abstractFormats[absId]?.[ilvl]) || '';
        autoPrefix = formatNumberingPrefixServer(fmt, listCounters[counterKey]);
      }
    }

    // Replace OMML math blocks inside this paragraph with readable math notation first
    let working = pXml.replace(/<m:oMathPara\b[\s\S]*?<\/m:oMathPara>/g, (m) => ` ${convertOmmlToReadableText(m)} `);
    working = working.replace(/<m:oMath\b[\s\S]*?<\/m:oMath>/g, (m) => ` ${convertOmmlToReadableText(m)} `);

    // Detect whether any run in this paragraph uses red color or highlight (answer key marker)
    let hasRedColor = false;
    let hasHighlight = false;
    const runMatches = working.match(/<w:r\b[\s\S]*?<\/w:r>/g) || [];
    for (const rXml of runMatches) {
      const colorMatch = rXml.match(/<w:color\b[^>]*w:val="([^"]+)"/i);
      if (colorMatch && isRedHexColor(colorMatch[1])) {
        hasRedColor = true;
      }
      const highlightMatch = rXml.match(/<w:highlight\b[^>]*w:val="([^"]+)"/i);
      if (highlightMatch && highlightMatch[1].toLowerCase() !== 'none') {
        hasHighlight = true;
      }
    }

    // Preserve line breaks/tabs inside paragraph and decode all text runs
    const normalizedP = working
      .replace(/<w:tab\b[^>]*\/>/g, ' ')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, '');

    const rawLine = decodeXmlEntities(normalizedP)
      .replace(/[ \t]+/g, ' ')
      .trim();

    if (!rawLine) continue;

    const alreadyHasPrefix = /^(\d+[.)]|[A-Ea-e][.)])\s/.test(rawLine);
    const textLine = autoPrefix && !alreadyHasPrefix ? `${autoPrefix}${rawLine}` : rawLine;

    if (hasRedColor) {
      lines.push(`${textLine} [KUNCI_MERAH]`);
    } else if (hasHighlight) {
      lines.push(`${textLine} [KUNCI_TERTANDAI]`);
    } else {
      lines.push(textLine);
    }
  }

  return lines.join('\n').trim();
}

function decodePlainTextBuffer(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le').replace(/^\uFEFF/, '').trim();
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    // Swap bytes for UTF-16BE
    const swapped = Buffer.allocUnsafe(buf.length - 2);
    for (let i = 2; i + 1 < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1];
      swapped[i - 1] = buf[i];
    }
    return swapped.toString('utf16le').replace(/^\uFEFF/, '').trim();
  }
  return buf.toString('utf8').replace(/^\uFEFF/, '').trim();
}

function parseQuestionsJsonWithSalvage(rawText: string): any[] {
  if (!rawText || !rawText.trim()) return [];
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const direct = JSON.parse(cleaned);
    if (Array.isArray(direct?.questions)) return direct.questions;
    if (Array.isArray(direct)) return direct;
  } catch {
    // Continue to regex/salvage below
  }

  const objMatch = cleaned.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try {
      const parsed = JSON.parse(objMatch[0]);
      if (Array.isArray(parsed?.questions)) return parsed.questions;
    } catch {
      // Output may have been truncated mid-array; salvage complete question objects
    }
  }

  const arrayStart = cleaned.indexOf('[');
  if (arrayStart === -1) return [];

  const salvaged: any[] = [];
  let inString = false;
  let escapeNext = false;
  let depth = 0;
  let objStart = -1;

  for (let i = arrayStart + 1; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escapeNext = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (depth === 0) objStart = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && objStart !== -1) {
        const candidate = cleaned.slice(objStart, i + 1);
        try {
          const item = JSON.parse(candidate);
          if (item && typeof item === 'object' && item.text) {
            salvaged.push(item);
          }
        } catch {
          // Skip malformed fragment
        }
        objStart = -1;
      }
    }
  }

  return salvaged;
}

function formatFriendlyGeminiError(err: any): { status: number; message: string } {
  const rawMsg = String(err?.message || err || '');
  const lower = rawMsg.toLowerCase();
  const statusCode = Number(err?.status || err?.code || 0);

  if (statusCode === 503 || lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand')) {
    return {
      status: 503,
      message: 'Server AI pemroses soal sedang mengalami lonjakan trafik sementara (503). Silakan klik Generate kembali beberapa detik lagi.',
    };
  }
  if (statusCode === 429 || lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Batas antrean permintaan AI sementara tercapai (429). Mohon tunggu sebentar lalu coba lagi.',
    };
  }
  if (lower.includes('api key') || lower.includes('permission_denied') || statusCode === 401 || statusCode === 403) {
    return {
      status: 500,
      message: 'Konfigurasi kunci API server belum valid atau izin ditolak.',
    };
  }
  if (lower.includes('too large') || lower.includes('payload') || statusCode === 413) {
    return {
      status: 400,
      message: 'Ukuran dokumen terlalu besar untuk diproses sekaligus. Coba kompres PDF atau bagi dokumen menjadi 2 bagian.',
    };
  }
  return {
    status: 500,
    message: 'Terjadi kendala saat memproses dokumen soal. Pastikan file tidak terenkripsi dan coba lagi.',
  };
}

function isRetryableGeminiError(err: any): boolean {
  const statusCode = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    statusCode === 429 ||
    statusCode === 500 ||
    statusCode === 502 ||
    statusCode === 503 ||
    statusCode === 504 ||
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('timeout') ||
    msg.includes('etimedout') ||
    msg.includes('econnreset')
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // --------------------------------------------------------------------------
  // SUPABASE CONNECTION POOLER (PORT 6543) HIGH-CONCURRENCY API ROUTES
  // --------------------------------------------------------------------------
  app.get('/api/db/health', async (_req, res) => {
    if (!pgPool) {
      return res.json({
        poolerConfigured: false,
        poolerActive: false,
        port: null,
        mode: 'rest_https',
      });
    }
    try {
      const result = await coalesceServerQuery('health::ping', 4000, async () => {
        const t0 = Date.now();
        await pgPool.query('SELECT 1');
        return { latencyMs: Date.now() - t0 };
      });
      return res.json({
        poolerConfigured: true,
        poolerActive: true,
        port: poolerMeta.port || 6543,
        mode: poolerMeta.isTransactionPooler ? 'transaction_pooler_6543' : 'direct_pooler',
        latencyMs: result.latencyMs,
      });
    } catch (err: any) {
      return res.status(503).json({
        poolerConfigured: true,
        poolerActive: false,
        port: poolerMeta.port,
        mode: 'rest_https',
        error: err?.message || 'Pooler unavailable',
      });
    }
  });

  app.post('/api/db/collections/batch', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const rawCols = Array.isArray(req.body?.collections) ? req.body.collections : [];
      const collections = Array.from(
        new Set(rawCols.map((c: any) => String(c || '').trim()).filter((c: string) => SAFE_COL_REGEX.test(c)))
      ).slice(0, 16) as string[];

      if (collections.length === 0) return res.json({ grouped: {} });

      const grouped: Record<string, any[]> = {};
      const missingCols: string[] = [];

      for (const col of collections) {
        const cached = getCachedValue<any[]>(`col::${col}`);
        if (cached !== null) {
          grouped[col] = cached;
        } else {
          missingCols.push(col);
        }
      }

      if (missingCols.length > 0) {
        const batchKey = `batch::${missingCols.slice().sort().join(',')}`;
        const fetchedMap = await coalesceServerQuery<Record<string, any[]>>(batchKey, 0, async () => {
          const out: Record<string, any[]> = {};
          missingCols.forEach((c) => {
            out[c] = [];
          });
          const { rows } = await pgPool.query(
            'SELECT collection_name, id, data FROM public.sias_documents WHERE collection_name = ANY($1::text[]) ORDER BY collection_name ASC, id ASC',
            [missingCols]
          );
          for (const row of rows) {
            const colName = row.collection_name;
            if (!out[colName]) out[colName] = [];
            const payload = row.data && typeof row.data === 'object' ? row.data : {};
            out[colName].push({ ...payload, id: row.id });
          }
          for (const col of missingCols) {
            setCachedValue(`col::${col}`, out[col] || [], getServerCacheTtlMs(col));
          }
          return out;
        });

        for (const col of missingCols) {
          grouped[col] = fetchedMap[col] || [];
        }
      }

      return res.json({ grouped });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Batch query failed' });
    }
  });

  app.get('/api/db/doc/:collection/:id', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const col = String(req.params.collection || '').trim();
      const id = String(req.params.id || '').trim();
      if (!SAFE_COL_REGEX.test(col) || !id || id.length > 200) {
        return res.status(400).json({ error: 'Invalid collection or id' });
      }
      const doc = await coalesceServerQuery(`${col}::doc::${id}`, getServerCacheTtlMs(col), async () => {
        const { rows } = await pgPool.query(
          'SELECT id, data FROM public.sias_documents WHERE collection_name = $1 AND id = $2 LIMIT 1',
          [col, id]
        );
        if (!rows[0]) return null;
        const payload = rows[0].data && typeof rows[0].data === 'object' ? rows[0].data : {};
        return { ...payload, id: rows[0].id };
      });
      return res.json({ doc });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Document lookup failed' });
    }
  });

  app.post('/api/db/query', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const col = String(req.body?.collection || '').trim();
      const field = String(req.body?.field || '').trim();
      const rawValues = Array.isArray(req.body?.values) ? req.body.values : [];
      const values = Array.from(
        new Set(rawValues.map((v: any) => String(v || '').trim()).filter(Boolean))
      ).slice(0, 25) as string[];

      if (!SAFE_COL_REGEX.test(col) || !/^[a-zA-Z0-9_]{1,64}$/.test(field) || values.length === 0) {
        return res.json({ rows: [] });
      }

      const cacheKey = `${col}::q::${field}::${values.slice().sort().join('|')}`;
      const rows = await coalesceServerQuery(cacheKey, getServerCacheTtlMs(col), async () => {
        const indexedExpr = SAFE_FIELD_EXPR[field];
        const sql = indexedExpr
          ? values.length === 1
            ? `SELECT id, data FROM public.sias_documents WHERE collection_name = $1 AND ${indexedExpr} = $2`
            : `SELECT id, data FROM public.sias_documents WHERE collection_name = $1 AND ${indexedExpr} = ANY($2::text[])`
          : values.length === 1
            ? 'SELECT id, data FROM public.sias_documents WHERE collection_name = $1 AND (data->>$2) = $3'
            : 'SELECT id, data FROM public.sias_documents WHERE collection_name = $1 AND (data->>$2) = ANY($3::text[])';

        const params = indexedExpr
          ? [col, values.length === 1 ? values[0] : values]
          : [col, field, values.length === 1 ? values[0] : values];

        const { rows: dbRows } = await pgPool.query(sql, params);
        return dbRows.map((r: any) => ({ ...(r.data || {}), id: r.id }));
      });

      return res.json({ rows });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Query failed' });
    }
  });

  app.get('/api/db/count/:collection', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const col = String(req.params.collection || '').trim();
      if (!SAFE_COL_REGEX.test(col)) return res.json({ count: 0 });
      const count = await coalesceServerQuery(`cnt::${col}`, 20000, async () => {
        const { rows } = await pgPool.query(
          'SELECT COUNT(*)::int AS cnt FROM public.sias_documents WHERE collection_name = $1',
          [col]
        );
        return Number(rows[0]?.cnt || 0);
      });
      return res.json({ count });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Count failed' });
    }
  });

  app.get('/api/db/public-stats', async (_req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const stats = await coalesceServerQuery('public::stats', 12000, async () => {
        const [studentRes, metaRes, teacherCountRes] = await Promise.all([
          pgPool.query(
            `SELECT
              id,
              data->>'nisn' AS nisn,
              data->>'classId' AS class_id,
              data->>'gender' AS gender,
              (LOWER(COALESCE(data->>'isKjpRecipient', 'false')) = 'true') AS is_kjp,
              (COALESCE(data->>'password', '') <> '') AS has_password,
              (COALESCE(data->>'phone', '') <> '') AS has_phone,
              (COALESCE(data->>'parentPhone', '') <> '') AS has_parent_phone,
              (COALESCE(data->>'address', '') <> '') AS has_address
            FROM public.sias_documents
            WHERE collection_name = 'students'`
          ),
          pgPool.query(
            'SELECT collection_name, id, data FROM public.sias_documents WHERE collection_name = ANY($1::text[])',
            [['classes', 'bos_bop_reports', 'alumni']]
          ),
          pgPool.query(
            "SELECT COUNT(*)::int AS cnt FROM public.sias_documents WHERE collection_name = 'teachers'"
          ),
        ]);

        const rawStudents = (studentRes.rows || []).map((r: any) => ({
          id: String(r.id),
          nisn: r.nisn ? String(r.nisn) : '',
          classId: r.class_id ? String(r.class_id) : '',
          gender: r.gender ? String(r.gender) : '',
          isKjpRecipient: Boolean(r.is_kjp),
          hasPassword: Boolean(r.has_password),
          hasPhone: Boolean(r.has_phone),
          hasParentPhone: Boolean(r.has_parent_phone),
          hasAddress: Boolean(r.has_address),
        }));

        const classes: any[] = [];
        const bosBopReports: any[] = [];
        const alumni: any[] = [];
        for (const row of metaRes.rows || []) {
          const payload = row.data && typeof row.data === 'object' ? row.data : {};
          const item = { ...payload, id: row.id };
          if (row.collection_name === 'classes') classes.push(item);
          else if (row.collection_name === 'bos_bop_reports') bosBopReports.push(item);
          else if (row.collection_name === 'alumni') {
            alumni.push({
              id: row.id,
              destinationType: payload.destinationType,
              destinationLevel: payload.destinationLevel,
              graduationYear: payload.graduationYear,
            });
          }
        }

        const teachersCount = Number(teacherCountRes.rows?.[0]?.cnt || 0);
        return computePublicSchoolStats({
          rawStudents,
          classes,
          teachersCount,
          bosBopReports,
          alumni,
        });
      });

      return res.json({ stats });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Public stats query failed' });
    }
  });

  app.post('/api/db/delta', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const rawCols = Array.isArray(req.body?.collections) ? req.body.collections : [];
      const collections = Array.from(
        new Set(rawCols.map((c: any) => String(c || '').trim()).filter((c: string) => SAFE_COL_REGEX.test(c)))
      ).slice(0, 20) as string[];
      const since = String(req.body?.since || new Date(Date.now() - 60000).toISOString());

      if (collections.length === 0) return res.json({ rows: [] });

      const { rows } = await pgPool.query(
        'SELECT collection_name, id, data, updated_at FROM public.sias_documents WHERE collection_name = ANY($1::text[]) AND updated_at >= $2::timestamptz ORDER BY updated_at ASC LIMIT 500',
        [collections, since]
      );
      return res.json({ rows });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Delta fetch failed' });
    }
  });

  app.post('/api/db/upsert', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const col = String(req.body?.collection || '').trim();
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      if (!SAFE_COL_REGEX.test(col) || items.length === 0) {
        return res.status(400).json({ error: 'Invalid upsert payload' });
      }

      const nowIso = new Date().toISOString();
      const chunkSize = 250;
      for (let i = 0; i < items.length; i += chunkSize) {
        const chunk = items.slice(i, i + chunkSize).filter((x: any) => x && x.id && x.data);
        if (chunk.length === 0) continue;
        const cols: string[] = [];
        const ids: string[] = [];
        const payloads: string[] = [];
        const timestamps: string[] = [];

        for (const item of chunk) {
          cols.push(col);
          ids.push(String(item.id));
          payloads.push(JSON.stringify(item.data));
          timestamps.push(nowIso);
        }

        await pgPool.query(
          `INSERT INTO public.sias_documents (collection_name, id, data, updated_at)
           SELECT * FROM UNNEST($1::text[], $2::text[], $3::jsonb[], $4::timestamptz[])
           ON CONFLICT (collection_name, id)
           DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
          [cols, ids, payloads, timestamps]
        );
      }

      invalidateCollectionCache(col);
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Upsert failed' });
    }
  });

  app.post('/api/db/delete', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const col = String(req.body?.collection || '').trim();
      const ids = Array.isArray(req.body?.ids)
        ? req.body.ids.map((x: any) => String(x || '').trim()).filter(Boolean)
        : [];
      if (!SAFE_COL_REGEX.test(col) || ids.length === 0) {
        return res.status(400).json({ error: 'Invalid delete payload' });
      }

      const chunkSize = 250;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        await pgPool.query(
          'DELETE FROM public.sias_documents WHERE collection_name = $1 AND id = ANY($2::text[])',
          [col, chunk]
        );
      }

      invalidateCollectionCache(col);
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Delete failed' });
    }
  });

  app.post('/api/db/clear', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const rawCols = Array.isArray(req.body?.collections) ? req.body.collections : [];
      const collections = Array.from(
        new Set(rawCols.map((c: any) => String(c || '').trim()).filter((c: string) => SAFE_COL_REGEX.test(c)))
      ) as string[];
      if (collections.length === 0) return res.json({ ok: true });

      await pgPool.query(
        'DELETE FROM public.sias_documents WHERE collection_name = ANY($1::text[])',
        [collections]
      );
      collections.forEach((c) => invalidateCollectionCache(c));
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Clear failed' });
    }
  });

  app.post('/api/db/attendance', async (req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const dateFilter = req.body?.dateFilter ? String(req.body.dateFilter).trim() : '';
      const limitCount = Math.min(Math.max(Number(req.body?.limitCount) || 50, 1), 500);
      const cacheKey = `att::${dateFilter || 'month'}::${limitCount}`;

      const items = await coalesceServerQuery(cacheKey, 4000, async () => {
        if (dateFilter) {
          const { rows } = await pgPool.query(
            "SELECT id, data FROM public.sias_documents WHERE collection_name = 'attendance' AND (data->>'date') = $1 LIMIT $2",
            [dateFilter, limitCount]
          );
          return rows.map((r: any) => ({ ...(r.data || {}), id: r.id }));
        }
        const currentMonth = new Date().toISOString().substring(0, 7);
        const { rows } = await pgPool.query(
          "SELECT id, data FROM public.sias_documents WHERE collection_name = 'attendance' AND (data->>'date') >= $1 AND (data->>'date') <= $2 LIMIT $3",
          [`${currentMonth}-01`, `${currentMonth}-31`, limitCount]
        );
        return rows.map((r: any) => ({ ...(r.data || {}), id: r.id }));
      });
      return res.json({ items });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Attendance fetch failed' });
    }
  });

  app.post('/api/db/test', async (_req, res) => {
    if (!pgPool) return res.status(503).json({ error: 'Pooler not configured' });
    try {
      const t0 = Date.now();
      await pgPool.query(
        "SELECT id FROM public.sias_documents WHERE collection_name = 'settings' AND id = 'headmaster' LIMIT 1"
      );
      const readMs = Date.now() - t0;

      const testPayload = {
        id: 'connection-test',
        timestamp: new Date().toISOString(),
        message: 'Tes diagnosa mandiri Supabase Pooler Port 6543 dari server',
        test: true,
      };
      await pgPool.query(
        `INSERT INTO public.sias_documents (collection_name, id, data, updated_at)
         VALUES ('system_diagnostics', 'connection-test', $1::jsonb, TIMEZONE('utc', NOW()))
         ON CONFLICT (collection_name, id)
         DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
        [JSON.stringify(testPayload)]
      );
      return res.json({ readMs, totalMs: Date.now() - t0 });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Pooler read/write test failed' });
    }
  });

  app.post('/api/cbt/generate-questions', async (req, res) => {
    try {
      const {
        fileName = 'dokumen-soal',
        mimeType = '',
        fileBase64 = '',
        extractedText = '',
        subject = 'Mata Pelajaran',
        bankTitle = '',
        defaultWeight = 10,
      } = req.body || {};

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY belum tersedia di server environment.',
        });
      }

      const lowerName = String(fileName).toLowerCase();
      const cleanBase64 = String(fileBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
      let documentText = String(extractedText || '').trim();

      const isPdf = mimeType === 'application/pdf' || lowerName.endsWith('.pdf');
      const isDocx =
        mimeType.includes('wordprocessingml') ||
        lowerName.endsWith('.docx');
      const isPlainText =
        mimeType.startsWith('text/') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.csv');

      if (!documentText && cleanBase64 && isDocx) {
        try {
          const buf = Buffer.from(cleanBase64, 'base64');
          const richXmlText = extractRichDocxText(buf);
          let mammothText = '';
          try {
            const result = await mammoth.extractRawText({ buffer: buf });
            mammothText = (result.value || '').trim();
          } catch {
            /* richXmlText already extracted */
          }
          documentText = richXmlText && richXmlText.length >= Math.floor(mammothText.length * 0.7)
            ? richXmlText
            : mammothText || richXmlText;
        } catch (docErr) {
          console.error('DOCX extract error:', docErr);
          return res.status(400).json({
            error: 'Gagal membaca isi file DOCX. Pastikan file DOCX valid dan tidak terkunci password.',
          });
        }
      } else if (!documentText && cleanBase64 && isPlainText) {
        const buf = Buffer.from(cleanBase64, 'base64');
        documentText = decodePlainTextBuffer(buf);
      } else if (!documentText && cleanBase64 && lowerName.endsWith('.doc')) {
        return res.status(400).json({
          error: 'Format .doc (Word lama) belum didukung langsung. Simpan file sebagai .docx atau .pdf terlebih dahulu.',
        });
      }

      if (!isPdf && !documentText) {
        return res.status(400).json({
          error: 'Dokumen kosong atau format belum didukung. Gunakan file PDF, DOCX, atau TXT.',
        });
      }

      const promptInstruction = [
        `Anda adalah sistem konversi Bank Soal CBT Kurikulum Merdeka untuk SMPN 50 Jakarta.`,
        `Mata pelajaran: ${subject}.`,
        bankTitle ? `Judul Bank Soal: ${bankTitle}.` : '',
        `Tugas Anda: Baca dan ekstrak SELURUH butir soal dari dokumen yang diberikan tanpa terlewat satu nomor pun, lalu ubah ke format JSON terstruktur untuk Bank Soal CBT.`,
        `Aturan ketat:`,
        `1. Pertahankan makna, angka, satuan, pecahan, pangkat, dan teks asli soal secara akurat dalam Bahasa Indonesia. Tulis pecahan/pangkat dengan jelas (misal 18/24, 4 2/3, 2^3, √16).`,
        `2. Klasifikasikan tipe soal menjadi salah satu dari:`,
        `   - "pilihan_ganda": soal pilihan ganda 1 jawaban benar (wajib memiliki opsi berawalan "A. ", "B. ", "C. ", "D. ", dst.).`,
        `   - "pilihan_ganda_kompleks": pilihan ganda dengan lebih dari 1 jawaban benar.`,
        `   - "campuran": isian singkat / menjodohkan dengan jawaban ringkas.`,
        `   - "essay": soal uraian / essay terbuka.`,
        `3. DETEKSI KUNCI JAWABAN: Jika pada PDF terdapat opsi jawaban yang berwarna MERAH / dicetak tebal berbeda / digarisbawahi, atau pada teks DOCX terdapat penanda [KUNCI_MERAH] / [KUNCI_TERTANDAI], atau ada daftar kunci jawaban di dokumen, WAJIB gunakan opsi bertanda tersebut sebagai "correctAnswers". Isi "correctAnswers" menggunakan teks opsi PERSIS seperti yang tercantum di "options" (misal ["B. 45 cm"]), tanpa menyertakan label [KUNCI_MERAH]. Jika kunci tidak ditandai, tentukan jawaban paling tepat secara akademis.`,
        `4. Jika soal mengandung rumus matematika/kimia/fisika terpisah, isi field "formula" secara ringkas (opsional).`,
        `5. Jangan sertakan nomor urut soal (misal "1. " atau "12.") di awal teks pertanyaan karena sistem CBT menomori otomatis.`,
      ]
        .filter(Boolean)
        .join('\n');

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const parts: any[] = [];

      if (isPdf && cleanBase64) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: cleanBase64,
          },
        });
      }
      if (documentText) {
        parts.push({
          text: `ISI DOKUMEN SOAL (${fileName}):\n\n${documentText.slice(0, 120000)}`,
        });
      }
      parts.push({ text: promptInstruction });

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: {
                  type: Type.STRING,
                  description: 'pilihan_ganda, pilihan_ganda_kompleks, campuran, atau essay',
                },
                text: {
                  type: Type.STRING,
                  description: 'Teks pertanyaan lengkap tanpa nomor soal di depan',
                },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Daftar opsi jawaban (A., B., C., D., dst.) untuk pilihan ganda; kosong untuk isian/essay',
                },
                correctAnswers: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Kunci jawaban sesuai opsi persis atau jawaban referensi essay/isian',
                },
                weight: {
                  type: Type.NUMBER,
                  description: 'Bobot poin soal (default 10)',
                },
                formula: {
                  type: Type.STRING,
                  description: 'Rumus matematika terpisah jika ada',
                },
              },
              required: ['type', 'text', 'options', 'correctAnswers'],
            },
          },
        },
        required: ['questions'],
      };

      const attempts: Array<{ model: string; useLowThinking: boolean; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 0 },
        { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 900 },
        { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayMs: 500 },
        { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayMs: 1400 },
      ];

      let response: any = null;
      let lastErr: any = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await sleep(attempt.delayMs);
        }
        try {
          const config: any = {
            responseMimeType: 'application/json',
            responseSchema,
            maxOutputTokens: 32768,
          };
          if (attempt.useLowThinking) {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }
          response = await ai.models.generateContent({
            model: attempt.model,
            contents: [{ role: 'user', parts }],
            config,
          });
          if (response?.text) break;
        } catch (err: any) {
          lastErr = err;
          console.warn(`Gemini generate-questions attempt failed (${attempt.model}):`, err?.message || err);
          if (!isRetryableGeminiError(err)) {
            throw err;
          }
        }
      }

      if (!response?.text) {
        throw lastErr || new Error('503 UNAVAILABLE');
      }

      const rawText = response.text || '{}';
      const rawQuestions = parseQuestionsJsonWithSalvage(rawText);
      if (rawQuestions.length === 0) {
        return res.status(422).json({
          error: 'Tidak ada butir soal yang berhasil dikenali dari dokumen tersebut. Pastikan file berisi teks atau PDF soal yang jelas terbaca.',
        });
      }

      const timestamp = Date.now();
      const normalizedQuestions: GeneratedQuestionPayload[] = rawQuestions
        .map((q, idx) => {
          const type = normalizeQuestionType(q?.type);
          const cleanedText = String(q?.text || '')
            .replace(/\[KUNCI_(?:MERAH|TERTANDAI)\]/gi, '')
            .trim()
            .replace(/^\d+[.)]\s+/, '')
            .trim();
          if (!cleanedText) return null;

          const options =
            type === 'pilihan_ganda' || type === 'pilihan_ganda_kompleks'
              ? normalizeOptionList(q?.options)
              : [];

          if ((type === 'pilihan_ganda' || type === 'pilihan_ganda_kompleks') && options.length < 2) {
            return null;
          }

          const correctAnswers = alignCorrectAnswers(type, options, q?.correctAnswers);
          const weightNum = Number(q?.weight);
          const weight = Number.isFinite(weightNum) && weightNum > 0 ? Math.round(weightNum) : Number(defaultWeight) || 10;
          const formula = typeof q?.formula === 'string' && q.formula.trim() ? q.formula.trim() : undefined;

          return {
            id: `q-doc-${timestamp}-${idx}`,
            type,
            text: cleanedText,
            options,
            correctAnswers,
            weight,
            ...(formula ? { formula } : {}),
          } as GeneratedQuestionPayload;
        })
        .filter((item): item is GeneratedQuestionPayload => item !== null);

      if (normalizedQuestions.length === 0) {
        return res.status(422).json({
          error: 'Format butir soal dalam dokumen belum memenuhi struktur pilihan ganda/isian/essay.',
        });
      }

      return res.json({
        questions: normalizedQuestions,
        count: normalizedQuestions.length,
      });
    } catch (err: any) {
      console.error('Error generating CBT questions from document:', err);
      const friendly = formatFriendlyGeminiError(err);
      return res.status(friendly.status).json({
        error: friendly.message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });

    app.use((req, _res, next) => {
      if (req.url === '/login') {
        req.url = '/login.html';
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));

    app.get('/login', (_req, res) => {
      res.sendFile(path.join(distDir, 'login.html'));
    });

    app.get('/login.html', (_req, res) => {
      res.sendFile(path.join(distDir, 'login.html'));
    });

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
