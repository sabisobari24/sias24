-- ============================================================================
-- SIAS SMPN 50 JAKARTA - SKRIP SETUP DATABASE SUPABASE PRO (POSTGRESQL)
-- ============================================================================
-- Jalankan skrip ini SATU KALI di:
--   Supabase Dashboard -> SQL Editor -> New Query -> Paste -> Run
--
-- Aman dijalankan berulang kali (idempotent).
-- Mendukung seluruh 36+ koleksi utama & koleksi dinamis (Ekskul, CBT, ECo-Tiket,
-- Izin Siswa, Antrean Pendaftaran, Konseling, Konten Web, & Pengaturan Sekolah).
-- ============================================================================

-- 1. Ekstensi
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Tabel Utama Penyimpanan Terpadu (Mendukung seluruh koleksi statis & dinamis)
CREATE TABLE IF NOT EXISTS public.sias_documents (
    collection_name TEXT NOT NULL,
    id TEXT NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
    PRIMARY KEY (collection_name, id),
    CONSTRAINT chk_collection_name_nonempty CHECK (LENGTH(TRIM(collection_name)) > 0),
    CONSTRAINT chk_id_nonempty CHECK (LENGTH(TRIM(id)) > 0),
    CONSTRAINT chk_data_is_object CHECK (jsonb_typeof(data) = 'object')
);

-- 3. Indexing untuk Kecepatan Tinggi (Query Siswa, NISN, Kelas, Presensi, Antrean)
CREATE INDEX IF NOT EXISTS idx_sias_docs_collection
    ON public.sias_documents (collection_name);

CREATE INDEX IF NOT EXISTS idx_sias_docs_collection_updated
    ON public.sias_documents (collection_name, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_sias_docs_data_gin
    ON public.sias_documents USING GIN (data);

CREATE INDEX IF NOT EXISTS idx_sias_docs_students_nisn
    ON public.sias_documents ((data->>'nisn'))
    WHERE collection_name = 'students';

CREATE INDEX IF NOT EXISTS idx_sias_docs_students_class
    ON public.sias_documents ((data->>'classId'))
    WHERE collection_name = 'students';

CREATE INDEX IF NOT EXISTS idx_sias_docs_pending_reg_ref
    ON public.sias_documents ((data->>'nipOrNisnOrNik'))
    WHERE collection_name = 'pending_registrations';

CREATE INDEX IF NOT EXISTS idx_sias_docs_attendance_date
    ON public.sias_documents ((data->>'date'))
    WHERE collection_name = 'attendance';

CREATE INDEX IF NOT EXISTS idx_sias_docs_submissions_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'student_submissions';

CREATE INDEX IF NOT EXISTS idx_sias_docs_exam_grades_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'exam_grades';

CREATE INDEX IF NOT EXISTS idx_sias_docs_cbt_email_exam
    ON public.sias_documents ((data->>'examId'))
    WHERE collection_name = 'cbt_email_verifications';

CREATE INDEX IF NOT EXISTS idx_sias_docs_attendance_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'attendance';

CREATE INDEX IF NOT EXISTS idx_sias_docs_violations_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'violations';

CREATE INDEX IF NOT EXISTS idx_sias_docs_counselor_notes_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'counselor_notes';

CREATE INDEX IF NOT EXISTS idx_sias_docs_homeroom_notes_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'homeroom_notes';

CREATE INDEX IF NOT EXISTS idx_sias_docs_elearning_progress_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'elearning_progress';

CREATE INDEX IF NOT EXISTS idx_sias_docs_students_parent_phone
    ON public.sias_documents ((data->>'parentPhone'))
    WHERE collection_name = 'students';

CREATE INDEX IF NOT EXISTS idx_sias_docs_students_parent_email
    ON public.sias_documents ((data->>'parentEmail'))
    WHERE collection_name = 'students';

CREATE INDEX IF NOT EXISTS idx_sias_docs_parent_messages_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'parent_messages';

CREATE INDEX IF NOT EXISTS idx_sias_docs_eco_deposits_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'eco_deposits';

CREATE INDEX IF NOT EXISTS idx_sias_docs_eco_redemptions_student
    ON public.sias_documents ((data->>'studentId'))
    WHERE collection_name = 'eco_redemptions';

-- Tingkatkan batas timeout query untuk anon agar paginasi data besar tidak terputus (default Supabase 3s)
DO $$
BEGIN
    EXECUTE 'ALTER ROLE anon SET statement_timeout = ''15s''';
EXCEPTION
    WHEN insufficient_privilege THEN NULL;
END $$;

-- 4. Trigger Auto-Update Timestamp updated_at
CREATE OR REPLACE FUNCTION public.set_sias_documents_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = TIMEZONE('utc', NOW());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sias_documents_updated_at ON public.sias_documents;
CREATE TRIGGER trg_sias_documents_updated_at
    BEFORE UPDATE ON public.sias_documents
    FOR EACH ROW
    EXECUTE FUNCTION public.set_sias_documents_updated_at();

-- 5. Aktifkan Supabase Realtime agar seluruh dashboard sinkron otomatis
ALTER TABLE public.sias_documents REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'sias_documents'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.sias_documents;
    END IF;
END $$;

-- 6. Row Level Security (RLS)
-- Catatan Keamanan:
-- Kebijakan di bawah memungkinkan portal berjalan langsung dari browser untuk
-- registrasi mandiri siswa/orang tua & modul sekolah sebelum integrasi Supabase Auth penuh.
-- Setelah seluruh migrasi stabil, disarankan memperketat policy UPDATE/DELETE per peran
-- atau memindahkan aksi admin sensitif ke Supabase Edge Functions.
ALTER TABLE public.sias_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "SIAS Public Select" ON public.sias_documents;
CREATE POLICY "SIAS Public Select"
    ON public.sias_documents
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "SIAS App Insert" ON public.sias_documents;
CREATE POLICY "SIAS App Insert"
    ON public.sias_documents
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (
        LENGTH(TRIM(collection_name)) > 0
        AND LENGTH(TRIM(id)) > 0
        AND jsonb_typeof(data) = 'object'
    );

DROP POLICY IF EXISTS "SIAS App Update" ON public.sias_documents;
CREATE POLICY "SIAS App Update"
    ON public.sias_documents
    FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (
        LENGTH(TRIM(collection_name)) > 0
        AND LENGTH(TRIM(id)) > 0
        AND jsonb_typeof(data) = 'object'
    );

DROP POLICY IF EXISTS "SIAS App Delete" ON public.sias_documents;
CREATE POLICY "SIAS App Delete"
    ON public.sias_documents
    FOR DELETE
    TO anon, authenticated
    USING (true);

-- 7. Bersihkan View Tambahan yang Memunculkan Label "UNRESTRICTED" di Table Editor
-- Aplikasi SIAS hanya membaca & menulis langsung ke tabel public.sias_documents (yang sudah terlindungi RLS).
-- PostgreSQL Views tidak memiliki RLS mandiri sehingga sering ditandai "UNRESTRICTED" oleh dashboard Supabase.
DROP VIEW IF EXISTS public.v_classes;
DROP VIEW IF EXISTS public.v_teachers;
DROP VIEW IF EXISTS public.v_students;
DROP VIEW IF EXISTS public.v_pending_registrations;
DROP VIEW IF EXISTS public.v_attendance;
DROP VIEW IF EXISTS public.v_eco_deposits;

-- 8. Akun Admin Bawaan (Username/NIP: 20103599 | Password: admin50)
INSERT INTO public.sias_documents (collection_name, id, data)
VALUES (
    'teachers',
    'admin-20103599',
    '{
        "id": "admin-20103599",
        "name": "Administrator SIAS",
        "nip": "20103599",
        "email": "admin50@smpn50jakarta.sch.id",
        "role": "admin",
        "roles": ["admin", "guru", "wali_kelas", "bk", "piket", "guru_wali", "tendik"],
        "password": "admin50",
        "subject": "Administrator Sistem"
    }'::jsonb
)
ON CONFLICT (collection_name, id) DO NOTHING;

