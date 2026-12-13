-- Run once in the Supabase SQL Editor after schema.sql.
-- Adds resident privacy-rights requests and the admin actions needed to manage them.

BEGIN;

CREATE TABLE IF NOT EXISTS public.privacy_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.privacy_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    request_type TEXT NOT NULL CHECK (request_type IN ('access', 'correction')),
    description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 5000),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'completed')),
    admin_response TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_privacy_requests_user_date
    ON public.privacy_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_requests_status_date
    ON public.privacy_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_audit_logs_occurred
    ON public.privacy_audit_logs (occurred_at DESC);

ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.privacy_requests FROM anon, authenticated;
REVOKE ALL ON public.privacy_audit_logs FROM anon, authenticated;
GRANT SELECT, INSERT ON public.privacy_requests TO authenticated;
GRANT SELECT ON public.privacy_audit_logs TO authenticated;

DROP POLICY IF EXISTS "Residents and admins can view privacy requests" ON public.privacy_requests;
CREATE POLICY "Residents and admins can view privacy requests"
    ON public.privacy_requests FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Residents can submit privacy requests" ON public.privacy_requests;
CREATE POLICY "Residents can submit privacy requests"
    ON public.privacy_requests FOR INSERT TO authenticated
    WITH CHECK (
        user_id = auth.uid()
        AND status = 'pending'
        AND admin_response IS NULL
    );

DROP POLICY IF EXISTS "Admins can view privacy audit logs" ON public.privacy_audit_logs;
CREATE POLICY "Admins can view privacy audit logs"
    ON public.privacy_audit_logs FOR SELECT TO authenticated
    USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.audit_privacy_request_change()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.privacy_audit_logs (user_id, actor_id, action, details)
    VALUES (
        NEW.user_id,
        auth.uid(),
        CASE WHEN TG_OP = 'INSERT' THEN 'privacy_request_submitted' ELSE 'privacy_request_updated' END,
        jsonb_build_object(
            'request_id', NEW.id,
            'request_type', NEW.request_type,
            'status', NEW.status
        )
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

DROP TRIGGER IF EXISTS audit_privacy_request_changes ON public.privacy_requests;
CREATE TRIGGER audit_privacy_request_changes
    AFTER INSERT OR UPDATE ON public.privacy_requests
    FOR EACH ROW EXECUTE FUNCTION public.audit_privacy_request_change();

CREATE OR REPLACE FUNCTION public.update_privacy_request_status(
    p_request_id UUID,
    p_status TEXT,
    p_admin_response TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_request_id UUID;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only administrators can update privacy requests.';
    END IF;
    IF p_status IS NULL OR p_status NOT IN ('pending', 'in_review', 'completed') THEN
        RAISE EXCEPTION 'Invalid privacy request status.';
    END IF;

    UPDATE public.privacy_requests
    SET status = p_status,
        admin_response = nullif(trim(p_admin_response), ''),
        updated_at = now()
    WHERE id = p_request_id
    RETURNING id INTO v_request_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Privacy request not found.';
    END IF;

    RETURN v_request_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

CREATE OR REPLACE FUNCTION public.log_privacy_admin_activity(
    p_action TEXT,
    p_details JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only administrators can record privacy management activity.';
    END IF;
    IF p_action NOT IN ('privacy_records_viewed', 'privacy_report_exported') THEN
        RAISE EXCEPTION 'Invalid privacy management audit action.';
    END IF;

    INSERT INTO public.privacy_audit_logs (actor_id, action, details)
    VALUES (auth.uid(), p_action, COALESCE(p_details, '{}'::jsonb));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.update_privacy_request_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.log_privacy_admin_activity(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_privacy_request_status(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_privacy_admin_activity(TEXT, JSONB) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
