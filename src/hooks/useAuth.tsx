import { createContext, useContext, useEffect, useState } from 'react';
import { AuthError, Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { evaluateSignupInviteGate, normalizeInviteCode } from '@/domain/inviteAccess';

export type MemberRole = 'admin' | 'member' | null;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  memberRole: MemberRole;
  inviteOnlyEnabled: boolean;
  signUp: (email: string, password: string, inviteCode?: string) => Promise<{ error: AuthError | Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<void>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const INVITE_ONLY_ENABLED = import.meta.env.VITE_INVITE_ONLY_SIGNUP === 'true';

// Untyped RPC/table access helper so V4.1 tables degrade gracefully before typegen
const supabaseUntyped = supabase as unknown as {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{ data: { role?: string; status?: string } | null; error: unknown }>;
      };
    };
  };
  rpc: (fn: string, params: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>;
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [memberRole, setMemberRole] = useState<MemberRole>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncMemberAccess = async (activeUser: User | null) => {
      if (!activeUser) {
        setMemberRole(null);
        return;
      }
      const pendingInvite = normalizeInviteCode(
        typeof activeUser.user_metadata?.invite_code === 'string'
          ? activeUser.user_metadata.invite_code
          : '',
      );
      if (pendingInvite) {
        await supabaseUntyped.rpc('redeem_invite_code', { p_code: pendingInvite }).then(undefined, () => undefined);
      }
      try {
        const { data } = await supabaseUntyped
          .from('member_access')
          .select('role, status')
          .eq('user_id', activeUser.id)
          .maybeSingle();
        if (data?.status === 'active' && (data.role === 'admin' || data.role === 'member')) {
          setMemberRole(data.role);
        } else {
          setMemberRole(null);
        }
      } catch {
        setMemberRole(null);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        setLoading(false);
        void syncMemberAccess(nextSession?.user ?? null);
      },
    );

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      setLoading(false);
      void syncMemberAccess(initialSession?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, inviteCode?: string) => {
    const normalizedCode = normalizeInviteCode(inviteCode);
    const gate = evaluateSignupInviteGate({
      inviteOnlyEnabled: INVITE_ONLY_ENABLED,
      inviteCode: normalizedCode,
    });
    if (!gate.valid) {
      const reason = 'reason' in gate ? gate.reason : null;
      return {
        error: new Error(
          reason === 'missing_code'
            ? 'Un code d’invitation est requis pour rejoindre ce cercle Manga Wave.'
            : 'Le format du code d’invitation est invalide (ex. WAVE-ABCD-1234).',
        ),
      };
    }

    if (INVITE_ONLY_ENABLED || normalizedCode) {
      const { data: isValid, error: rpcError } = await supabaseUntyped.rpc('validate_invite_code', {
        p_code: normalizedCode,
        p_email: email.trim(),
      });
      if (rpcError) {
        if (INVITE_ONLY_ENABLED) {
          return { error: new Error('Impossible de vérifier le code d’invitation pour le moment.') };
        }
      } else if (isValid !== true) {
        return { error: new Error('Code d’invitation invalide, expiré ou réservé à un autre email.') };
      }
    }

    const redirectUrl = `${window.location.origin}/`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        ...(normalizedCode ? { data: { invite_code: normalizedCode } } : {}),
      },
    });

    if (!error && normalizedCode && data.session) {
      await supabaseUntyped.rpc('redeem_invite_code', { p_code: normalizedCode }).then(undefined, () => undefined);
    }

    return { error };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setMemberRole(null);
  };

  return (
    <AuthContext.Provider value={{
      user,
      session,
      memberRole,
      inviteOnlyEnabled: INVITE_ONLY_ENABLED,
      signUp,
      signIn,
      signOut,
      loading,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
