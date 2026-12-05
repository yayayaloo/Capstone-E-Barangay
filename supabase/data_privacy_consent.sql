-- Data Privacy Consent Module
-- Run after schema.sql in the Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.privacy_notices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    consent_applicable BOOLEAN NOT NULL DEFAULT false,
    consent_required BOOLEAN NOT NULL DEFAULT false,
    is_published BOOLEAN NOT NULL DEFAULT false,
    is_current BOOLEAN NOT NULL DEFAULT false,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ,
    CONSTRAINT privacy_notice_consent_basis CHECK (NOT consent_required OR consent_applicable),
    CONSTRAINT privacy_notice_current_published CHECK (NOT is_current OR is_published)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_privacy_notices_current
    ON public.privacy_notices (is_current)
    WHERE is_current = true;

CREATE TABLE IF NOT EXISTS public.privacy_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    notice_version TEXT NOT NULL REFERENCES public.privacy_notices(version) ON DELETE RESTRICT,
    notice_acknowledged BOOLEAN NOT NULL,
    consent_given BOOLEAN,
    consent_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    withdrawn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT privacy_consent_acknowledged CHECK (notice_acknowledged),
    CONSTRAINT privacy_consent_withdrawal_requires_grant CHECK (withdrawn_at IS NULL OR consent_given IS TRUE)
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

CREATE TABLE IF NOT EXISTS public.privacy_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_privacy_consents_user_date
    ON public.privacy_consents (user_id, consent_date DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_consents_notice
    ON public.privacy_consents (notice_version, user_id);
CREATE INDEX IF NOT EXISTS idx_privacy_requests_user_date
    ON public.privacy_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_requests_status_date
    ON public.privacy_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_privacy_audit_logs_occurred
    ON public.privacy_audit_logs (occurred_at DESC);

ALTER TABLE public.privacy_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.privacy_notices FROM anon, authenticated;
REVOKE ALL ON public.privacy_consents FROM anon, authenticated;
REVOKE ALL ON public.privacy_requests FROM anon, authenticated;
REVOKE ALL ON public.privacy_audit_logs FROM anon, authenticated;

GRANT SELECT ON public.privacy_notices TO anon, authenticated;
GRANT INSERT, UPDATE ON public.privacy_notices TO authenticated;
GRANT SELECT ON public.privacy_consents TO authenticated;
GRANT SELECT, INSERT ON public.privacy_requests TO authenticated;
GRANT SELECT ON public.privacy_audit_logs TO authenticated;

DROP POLICY IF EXISTS "Published privacy notices are readable" ON public.privacy_notices;
CREATE POLICY "Published privacy notices are readable"
    ON public.privacy_notices FOR SELECT TO anon, authenticated
    USING (is_published = true);

DROP POLICY IF EXISTS "Admins can view all privacy notices" ON public.privacy_notices;
CREATE POLICY "Admins can view all privacy notices"
    ON public.privacy_notices FOR SELECT TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can create privacy notice drafts" ON public.privacy_notices;
CREATE POLICY "Admins can create privacy notice drafts"
    ON public.privacy_notices FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        AND created_by = auth.uid()
        AND is_published = false
        AND is_current = false
    );

DROP POLICY IF EXISTS "Admins can update privacy notice drafts" ON public.privacy_notices;
CREATE POLICY "Admins can update privacy notice drafts"
    ON public.privacy_notices FOR UPDATE TO authenticated
    USING (public.is_admin() AND is_published = false)
    WITH CHECK (
        public.is_admin()
        AND is_published = false
        AND is_current = false
        AND (NOT consent_required OR consent_applicable)
    );

DROP POLICY IF EXISTS "Residents and admins can view privacy consent records" ON public.privacy_consents;
CREATE POLICY "Residents and admins can view privacy consent records"
    ON public.privacy_consents FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.is_admin());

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

CREATE OR REPLACE FUNCTION public.audit_privacy_notice_draft_change()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.privacy_audit_logs (actor_id, action, details)
    VALUES (
        auth.uid(),
        CASE WHEN TG_OP = 'INSERT' THEN 'privacy_notice_draft_created' ELSE 'privacy_notice_draft_updated' END,
        jsonb_build_object('notice_id', NEW.id, 'notice_version', NEW.version)
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

DROP TRIGGER IF EXISTS audit_privacy_notice_draft_changes ON public.privacy_notices;
CREATE TRIGGER audit_privacy_notice_draft_changes
    AFTER INSERT OR UPDATE ON public.privacy_notices
    FOR EACH ROW
    WHEN (NEW.is_published = false)
    EXECUTE FUNCTION public.audit_privacy_notice_draft_change();

CREATE OR REPLACE FUNCTION public.record_signup_privacy_consent()
RETURNS TRIGGER AS $$
DECLARE
    v_notice public.privacy_notices%ROWTYPE;
    v_acknowledged TEXT;
    v_consent_text TEXT;
    v_consent_given BOOLEAN;
BEGIN
    v_acknowledged := NEW.raw_user_meta_data->>'privacy_notice_acknowledged';
    IF v_acknowledged IS DISTINCT FROM 'true' THEN
        RAISE EXCEPTION 'Privacy notice acknowledgment is required to register.';
    END IF;

    SELECT *
    INTO v_notice
    FROM public.privacy_notices
    WHERE version = NEW.raw_user_meta_data->>'privacy_notice_version'
      AND is_published = true
      AND is_current = true;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The current privacy notice changed. Reload the registration page and try again.';
    END IF;

    v_consent_text := NEW.raw_user_meta_data->>'privacy_consent_given';
    IF v_notice.consent_applicable AND (
        v_consent_text IS NULL OR v_consent_text NOT IN ('true', 'false')
    ) THEN
        RAISE EXCEPTION 'Please record your optional privacy consent decision.';
    END IF;
    IF v_notice.consent_required AND v_consent_text IS DISTINCT FROM 'true' THEN
        RAISE EXCEPTION 'Consent is required for this processing purpose.';
    END IF;

    IF v_notice.consent_applicable THEN
        v_consent_given := v_consent_text::BOOLEAN;
    ELSE
        v_consent_given := NULL;
    END IF;

    INSERT INTO public.privacy_consents (
        user_id, notice_version, notice_acknowledged, consent_given
    )
    VALUES (NEW.id, v_notice.version, true, v_consent_given);

    INSERT INTO public.privacy_audit_logs (user_id, actor_id, action, details)
    VALUES (
        NEW.id,
        NEW.id,
        'registration_privacy_acknowledged',
        jsonb_build_object(
            'notice_version', v_notice.version,
            'consent_given', v_consent_given
        )
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.record_signup_privacy_consent() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zz_record_signup_privacy_consent ON auth.users;
CREATE TRIGGER zz_record_signup_privacy_consent
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.record_signup_privacy_consent();

CREATE OR REPLACE FUNCTION public.acknowledge_current_privacy_notice(
    p_notice_version TEXT,
    p_consent_given BOOLEAN
)
RETURNS UUID AS $$
DECLARE
    v_notice public.privacy_notices%ROWTYPE;
    v_consent_id UUID;
BEGIN
    IF auth.uid() IS NULL OR public.is_admin() THEN
        RAISE EXCEPTION 'Only resident accounts can acknowledge a privacy notice.';
    END IF;

    SELECT *
    INTO v_notice
    FROM public.privacy_notices
    WHERE is_current = true AND is_published = true;

    IF NOT FOUND OR v_notice.version IS DISTINCT FROM p_notice_version THEN
        RAISE EXCEPTION 'The current privacy notice changed. Reload and acknowledge the latest version.';
    END IF;
    IF v_notice.consent_required AND p_consent_given IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Consent is required for this processing purpose.';
    END IF;
    IF v_notice.consent_applicable AND p_consent_given IS NULL THEN
        RAISE EXCEPTION 'Please record your optional privacy consent decision.';
    END IF;
    IF NOT v_notice.consent_applicable AND p_consent_given IS NOT NULL THEN
        RAISE EXCEPTION 'Consent is not applicable to this notice version.';
    END IF;

    INSERT INTO public.privacy_consents (
        user_id, notice_version, notice_acknowledged, consent_given
    )
    VALUES (auth.uid(), v_notice.version, true, p_consent_given)
    RETURNING id INTO v_consent_id;

    INSERT INTO public.privacy_audit_logs (user_id, actor_id, action, details)
    VALUES (
        auth.uid(),
        auth.uid(),
        'privacy_notice_acknowledged',
        jsonb_build_object('notice_version', v_notice.version, 'consent_given', p_consent_given)
    );

    RETURN v_consent_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

CREATE OR REPLACE FUNCTION public.withdraw_privacy_consent(p_consent_id UUID)
RETURNS TIMESTAMPTZ AS $$
DECLARE
    v_withdrawn_at TIMESTAMPTZ;
    v_notice_version TEXT;
BEGIN
    IF auth.uid() IS NULL OR public.is_admin() THEN
        RAISE EXCEPTION 'Only resident accounts can withdraw their own consent.';
    END IF;

    UPDATE public.privacy_consents
    SET withdrawn_at = now()
    WHERE id = p_consent_id
      AND user_id = auth.uid()
      AND consent_given IS TRUE
      AND withdrawn_at IS NULL
    RETURNING withdrawn_at, notice_version
    INTO v_withdrawn_at, v_notice_version;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No active consent record was found for this account.';
    END IF;

    INSERT INTO public.privacy_audit_logs (user_id, actor_id, action, details)
    VALUES (
        auth.uid(),
        auth.uid(),
        'privacy_consent_withdrawn',
        jsonb_build_object('consent_id', p_consent_id, 'notice_version', v_notice_version)
    );

    RETURN v_withdrawn_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

CREATE OR REPLACE FUNCTION public.publish_privacy_notice(p_notice_id UUID)
RETURNS UUID AS $$
DECLARE
    v_notice public.privacy_notices%ROWTYPE;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only administrators can publish privacy notices.';
    END IF;

    SELECT *
    INTO v_notice
    FROM public.privacy_notices
    WHERE id = p_notice_id AND is_published = false
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Only an unpublished privacy notice draft can be published.';
    END IF;
    IF v_notice.consent_required AND NOT v_notice.consent_applicable THEN
        RAISE EXCEPTION 'A consent-required notice must identify consent as applicable.';
    END IF;

    UPDATE public.privacy_notices
    SET is_current = false
    WHERE is_current = true;

    UPDATE public.privacy_notices
    SET is_published = true,
        is_current = true,
        published_at = now()
    WHERE id = p_notice_id;

    INSERT INTO public.privacy_audit_logs (user_id, actor_id, action, details)
    VALUES (
        auth.uid(),
        auth.uid(),
        'privacy_notice_published',
        jsonb_build_object('notice_id', v_notice.id, 'notice_version', v_notice.version)
    );

    RETURN p_notice_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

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
    IF p_status NOT IN ('pending', 'in_review', 'completed') THEN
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

CREATE OR REPLACE FUNCTION public.privacy_management_summary()
RETURNS TABLE (
    total_residents BIGINT,
    acknowledged_notices BIGINT,
    pending_acknowledgments BIGINT,
    consent_records BIGINT,
    withdrawals BIGINT
) AS $$
DECLARE
    v_current_version TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only administrators can view privacy management metrics.';
    END IF;

    SELECT version
    INTO v_current_version
    FROM public.privacy_notices
    WHERE is_current = true AND is_published = true;

    SELECT count(*)
    INTO total_residents
    FROM public.profiles
    WHERE role = 'resident';

    SELECT count(DISTINCT user_id)
    INTO acknowledged_notices
    FROM public.privacy_consents
    WHERE notice_version = v_current_version
      AND notice_acknowledged = true;

    pending_acknowledgments := GREATEST(total_residents - acknowledged_notices, 0);

    SELECT count(*)
    INTO consent_records
    FROM public.privacy_consents
    WHERE consent_given IS NOT NULL;

    SELECT count(*)
    INTO withdrawals
    FROM public.privacy_consents
    WHERE withdrawn_at IS NOT NULL;

    RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp;

REVOKE ALL ON FUNCTION public.acknowledge_current_privacy_notice(TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.withdraw_privacy_consent(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.publish_privacy_notice(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_privacy_request_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.log_privacy_admin_activity(TEXT, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.privacy_management_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acknowledge_current_privacy_notice(TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_privacy_consent(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_privacy_notice(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_privacy_request_status(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_privacy_admin_activity(TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.privacy_management_summary() TO authenticated;

INSERT INTO public.privacy_notices (
    version,
    title,
    content,
    consent_applicable,
    consent_required,
    is_published,
    is_current,
    published_at
)
VALUES (
    '1.0',
    'Data Privacy Notice',
    $notice$DATA PRIVACY NOTICE — E-BARANGAY GORDON HEIGHTS
Version 1.0

PERSONAL INFORMATION WE COLLECT
The barangay may collect your name, contact details, address, birthdate, sex, civil status, sector classification, account and service-request information, complaint details, identity or residency documents you submit, and information needed to secure and audit portal access. Only information relevant to a stated service or purpose should be requested.

WHY AND HOW WE USE IT
Information is used to create and maintain resident accounts, verify eligibility or residency, process document applications and complaints, communicate about transactions you initiate, maintain official records, protect the portal, and meet legal and public-service obligations. Information is handled by authorized personnel and service providers only as needed for those purposes.

LAWFUL BASIS AND OPTIONAL CONSENT
The barangay processes information under the lawful basis applicable to each purpose under the Data Privacy Act of 2012 and other applicable laws. This may include a legal obligation or the performance of a public function; consent is not treated as the basis for every required barangay service. The optional consent choice below applies only to optional, non-transactional barangay program updates when that service is offered. Declining optional consent does not prevent registration or access to core services. You may withdraw optional consent at any time.

WHO MAY RECEIVE OR ACCESS INFORMATION
Access is limited to barangay personnel whose official duties require it. Information may be disclosed to authorized government offices when necessary for a lawful public function or required by law, and to contracted technology providers supporting the portal under appropriate confidentiality and security safeguards. Personal information is not sold.

RETENTION
Records are retained only as long as needed for the stated purposes and applicable government records-retention, archival, and legal requirements. Records that must be retained by law will not be automatically deleted when a request is made. The barangay will follow its applicable records-retention and disposal schedule.

SECURITY
The barangay uses role-based access, account authentication, database access controls, audit records, and safeguards provided by its hosting and service providers to protect information against unauthorized access, alteration, disclosure, or loss. No internet service can guarantee absolute security.

YOUR RIGHTS UNDER RA 10173
Subject to legal conditions and exceptions, you may ask to be informed about processing, access your personal information, request correction of inaccurate or incomplete information, object to or withdraw consent where consent is the applicable basis, request blocking or erasure where legally allowed, seek damages where appropriate, and file a complaint with the National Privacy Commission. Some records cannot be erased while a legal retention obligation applies. Submit access, correction, or consent-withdrawal requests through the Data Privacy section of your resident dashboard.

PRIVACY CONTACT
Designated Privacy Contact, Barangay Gordon Heights
Barangay Gordon Heights Hall, Block 12 Long Road, Olongapo City, Zambales
Telephone: 223-5497
Email: barangaygordonheights2018@gmail.com

This notice should be reviewed by the barangay's designated privacy contact before publication and whenever processing purposes or applicable legal requirements change.$notice$,
    true,
    false,
    true,
    true,
    now()
)
ON CONFLICT (version) DO NOTHING;
