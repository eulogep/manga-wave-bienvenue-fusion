import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Plus, Ticket, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import {
  buildInviteShareUrl,
  generateInviteCode,
  type InviteCodeRecord,
} from '@/domain/inviteAccess';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Untyped access so builds stay green before remote Supabase typegen
const inviteTable = () => (supabase as unknown as {
  from: (name: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => Promise<{ data: InviteCodeRecord[] | null; error: { message: string } | null }>;
    };
    insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    update: (row: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: { message: string } | null }>;
    };
  };
}).from('invite_codes');

export function InviteAdminDialog({ open, onOpenChange }: Props) {
  const { user, memberRole } = useAuth();
  const { toast } = useToast();
  const [invites, setInvites] = useState<InviteCodeRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [allowedEmail, setAllowedEmail] = useState('');
  const [note, setNote] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    if (!open || memberRole !== 'admin') return;
    setLoading(true);
    try {
      const { data, error } = await inviteTable()
        .select('id, code, allowed_email, max_uses, uses_count, expires_at, revoked_at, note, created_at')
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      setInvites(data || []);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Invitations indisponibles',
        description: error instanceof Error ? error.message : 'Vérifiez que la migration V4.1 est appliquée.',
      });
    } finally {
      setLoading(false);
    }
  }, [memberRole, open, toast]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) return;
    const code = generateInviteCode('WAVE');
    const { error } = await inviteTable().insert({
      code,
      allowed_email: allowedEmail.trim().toLowerCase() || null,
      note: note.trim() || null,
      max_uses: 1,
      created_by: user.id,
    });
    if (error) {
      toast({ variant: 'destructive', title: 'Création impossible', description: error.message });
      return;
    }
    setAllowedEmail('');
    setNote('');
    toast({ title: 'Invitation créée', description: `Code ${code} prêt à être partagé.` });
    await loadInvites();
  };

  const handleRevoke = async (id: string) => {
    const { error } = await inviteTable()
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      toast({ variant: 'destructive', title: 'Révocation impossible', description: error.message });
      return;
    }
    await loadInvites();
  };

  const handleCopyLink = async (invite: InviteCodeRecord) => {
    const shareUrl = buildInviteShareUrl(window.location.origin, invite.code);
    await navigator.clipboard.writeText(shareUrl);
    setCopiedId(invite.id);
    setTimeout(() => setCopiedId(null), 2_000);
    toast({ title: 'Lien d’invitation copié', description: invite.code });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-[var(--mw-border)] bg-[var(--mw-surface)] text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-editorial text-xl">
            <Ticket className="h-5 w-5 text-[var(--mw-accent-coral)]" />
            Invitations du cercle
          </DialogTitle>
          <DialogDescription className="text-[var(--mw-text-secondary)]">
            Génère un lien d’invitation personnel pour tes amis et révoque les codes inutilisés.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email" className="text-xs">Email réservé (optionnel)</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="ami@exemple.fr"
                value={allowedEmail}
                onChange={(e) => setAllowedEmail(e.target.value)}
                className="h-9 bg-white/5 border-white/15 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-note" className="text-xs">Note (optionnel)</Label>
              <Input
                id="invite-note"
                type="text"
                placeholder="Ex. Lucas"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-9 bg-white/5 border-white/15 text-sm"
              />
            </div>
          </div>
          <Button type="submit" size="sm" className="w-full btn-gradient">
            <Plus className="mr-1.5 h-4 w-4" />
            Générer un code d’invitation
          </Button>
        </form>

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <p className="py-4 text-center text-xs text-white/60">Chargement des invitations…</p>
          ) : invites.length === 0 ? (
            <p className="py-4 text-center text-xs text-white/60">Aucune invitation créée pour le moment.</p>
          ) : (
            invites.map((invite) => {
              const exhausted = invite.uses_count >= invite.max_uses;
              const inactive = Boolean(invite.revoked_at) || exhausted;
              return (
                <div
                  key={invite.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/15 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold tracking-wider text-white">
                      {invite.code}
                      <span className={`ml-2 font-sans text-xs first-letter:uppercase ${inactive ? 'text-white/60' : 'text-emerald-300'}`}>
                        {invite.revoked_at ? 'Révoqué' : exhausted ? 'Utilisé' : `${invite.uses_count}/${invite.max_uses}`}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-white/55">
                      {[invite.note, invite.allowed_email].filter(Boolean).join(' · ') || 'Ouvert à tout email'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!inactive && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-white/70 hover:text-white"
                        onClick={() => void handleCopyLink(invite)}
                        aria-label={`Copier le lien ${invite.code}`}
                      >
                        {copiedId === invite.id ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                      </Button>
                    )}
                    {!invite.revoked_at && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-white/60 hover:text-rose-400"
                        onClick={() => void handleRevoke(invite.id)}
                        aria-label={`Révoquer ${invite.code}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
