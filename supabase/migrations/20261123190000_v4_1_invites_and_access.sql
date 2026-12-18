-- Manga Wave V4.1 — Invite-only access & friends allowlist (V4-103)
-- Protects private circle accounts and the dedicated Playwright worker.

CREATE TABLE IF NOT EXISTS public.member_access (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invite_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  allowed_email TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 25),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  note TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT invite_code_uppercase CHECK (code = upper(trim(code)))
);

CREATE INDEX IF NOT EXISTS idx_invite_codes_created_by ON public.invite_codes (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_member_access_role_status ON public.member_access (role, status);

-- Backfill existing users so nobody is locked out when applying V4.1
INSERT INTO public.member_access (user_id, role, status)
SELECT
  u.id,
  CASE
    WHEN row_number() OVER (ORDER BY u.created_at ASC) = 1
      AND NOT EXISTS (SELECT 1 FROM public.member_access WHERE role = 'admin' AND status = 'active')
    THEN 'admin'
    ELSE 'member'
  END,
  'active'
FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

-- Helper: check if current caller is an active admin
CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.member_access
    WHERE user_id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

ALTER TABLE public.member_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view own access" ON public.member_access;
CREATE POLICY "Members can view own access"
  ON public.member_access
  FOR SELECT
  USING (auth.uid() = user_id OR public.is_active_admin());

DROP POLICY IF EXISTS "Admins manage member access" ON public.member_access;
CREATE POLICY "Admins manage member access"
  ON public.member_access
  FOR ALL
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Admins manage invite codes" ON public.invite_codes;
CREATE POLICY "Admins manage invite codes"
  ON public.invite_codes
  FOR ALL
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- Public/anon pre-validation RPC (never leaks table rows)
CREATE OR REPLACE FUNCTION public.validate_invite_code(
  p_code TEXT,
  p_email TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.invite_codes ic
    WHERE ic.code = upper(trim(coalesce(p_code, '')))
      AND ic.revoked_at IS NULL
      AND (ic.expires_at IS NULL OR ic.expires_at > now())
      AND ic.uses_count < ic.max_uses
      AND (
        ic.allowed_email IS NULL
        OR trim(ic.allowed_email) = ''
        OR lower(trim(ic.allowed_email)) = lower(trim(coalesce(p_email, '')))
      )
  );
$$;

-- Authenticated atomic redemption RPC
CREATE OR REPLACE FUNCTION public.redeem_invite_code(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email TEXT := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_invite public.invite_codes%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Already an active member? Succeed idempotently.
  IF EXISTS (
    SELECT 1 FROM public.member_access
    WHERE user_id = v_user_id AND status = 'active'
  ) THEN
    RETURN TRUE;
  END IF;

  SELECT *
  INTO v_invite
  FROM public.invite_codes
  WHERE code = upper(trim(coalesce(p_code, '')))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF v_invite.revoked_at IS NOT NULL
     OR (v_invite.expires_at IS NOT NULL AND v_invite.expires_at <= now())
     OR v_invite.uses_count >= v_invite.max_uses
     OR (
       v_invite.allowed_email IS NOT NULL
       AND trim(v_invite.allowed_email) <> ''
       AND lower(trim(v_invite.allowed_email)) <> v_email
     ) THEN
    RETURN FALSE;
  END IF;

  UPDATE public.invite_codes
  SET uses_count = uses_count + 1
  WHERE id = v_invite.id;

  INSERT INTO public.member_access (user_id, role, status, invited_by)
  VALUES (v_user_id, 'member', 'active', v_invite.created_by)
  ON CONFLICT (user_id)
  DO UPDATE SET status = 'active', invited_by = EXCLUDED.invited_by;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated;

REVOKE ALL ON FUNCTION public.validate_invite_code(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_invite_code(TEXT, TEXT) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.redeem_invite_code(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_invite_code(TEXT) TO authenticated;
