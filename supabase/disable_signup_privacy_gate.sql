-- Run once in the Supabase SQL Editor to allow signup without a database-published notice.
-- The E-Barangay Data Privacy Notice is now shown after successful login in the application.
DROP TRIGGER IF EXISTS zz_record_signup_privacy_consent ON auth.users;
DROP FUNCTION IF EXISTS public.record_signup_privacy_consent();
