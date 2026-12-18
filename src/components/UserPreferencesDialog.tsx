import { useState } from 'react';
import { Bell, SlidersHorizontal } from 'lucide-react';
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
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { isValidDiscordWebhookUrl } from '@/domain/userPreferences';
import { useToast } from '@/hooks/use-toast';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const QUICK_HIDE_GENRES = ['Horror', 'Ecchi', 'Harem', 'Boys Love', 'Girls Love', 'Gore', 'Tragedy', 'Mecha'];

export function UserPreferencesDialog({ open, onOpenChange }: Props) {
  const { preferences, updatePreferences } = useUserPreferences();
  const [webhookDraft, setWebhookDraft] = useState(preferences.discordWebhookUrl || '');
  const { toast } = useToast();

  const toggleLanguage = (lang: string) => {
    const exists = preferences.preferredLanguages.includes(lang);
    const next = exists
      ? preferences.preferredLanguages.filter((item) => item !== lang)
      : [...preferences.preferredLanguages, lang];
    if (next.length === 0) return;
    updatePreferences({ preferredLanguages: next });
  };

  const toggleHiddenGenre = (genre: string) => {
    const exists = preferences.hiddenGenres.includes(genre);
    const next = exists
      ? preferences.hiddenGenres.filter((item) => item !== genre)
      : [...preferences.hiddenGenres, genre];
    updatePreferences({ hiddenGenres: next });
  };

  const handleSaveWebhook = () => {
    if (!isValidDiscordWebhookUrl(webhookDraft)) {
      toast({
        variant: 'destructive',
        title: 'Webhook Discord invalide',
        description: 'Utilise une URL HTTPS commençant par https://discord.com/api/webhooks/…',
      });
      return;
    }
    updatePreferences({ discordWebhookUrl: webhookDraft.trim() || null });
    toast({ title: 'Préférences enregistrées', description: 'Synchronisées sur tes appareils.' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-[var(--mw-border)] bg-[var(--mw-surface)] text-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-editorial text-xl">
            <SlidersHorizontal className="h-5 w-5 text-[var(--mw-accent-coral)]" />
            Mes préférences synchronisées
          </DialogTitle>
          <DialogDescription className="text-[var(--mw-text-secondary)]">
            Langues prioritaires, genres masqués et alertes Discord synchronisés sur tous tes appareils.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/60">Langues préférées</p>
            <div className="flex gap-2">
              {[{ code: 'fr', label: 'Français (FR)' }, { code: 'en', label: 'Anglais (EN)' }].map((item) => {
                const active = preferences.preferredLanguages.includes(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLanguage(item.code)}
                    className={`min-h-10 rounded-lg border px-4 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/15 text-white'
                        : 'border-white/15 bg-black/20 text-white/60 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/60">Genres masqués du catalogue</p>
            <div className="flex flex-wrap gap-2">
              {QUICK_HIDE_GENRES.map((genre) => {
                const hidden = preferences.hiddenGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={hidden}
                    onClick={() => toggleHiddenGenre(genre)}
                    className={`min-h-9 rounded-full border px-3 text-xs transition-colors ${
                      hidden
                        ? 'border-rose-400/50 bg-rose-500/20 text-rose-200 line-through'
                        : 'border-white/15 bg-black/20 text-white/70 hover:text-white'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm">
            <span>Autoriser l’affichage du contenu adulte (18+)</span>
            <input
              type="checkbox"
              checked={preferences.adultContentEnabled}
              onChange={(event) => updatePreferences({ adultContentEnabled: event.target.checked })}
              className="h-4 w-4 accent-[#ff4d5a]"
            />
          </label>

          <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4">
            <Label htmlFor="discord-webhook" className="flex items-center gap-1.5 text-xs font-semibold">
              <Bell className="h-3.5 w-3.5 text-[var(--mw-accent-blue)]" />
              Webhook Discord pour les nouveaux chapitres (optionnel)
            </Label>
            <div className="flex gap-2">
              <Input
                id="discord-webhook"
                type="url"
                value={webhookDraft}
                onChange={(event) => setWebhookDraft(event.target.value)}
                placeholder="https://discord.com/api/webhooks/…"
                className="h-10 border-white/15 bg-white/5 text-xs"
              />
              <Button type="button" size="sm" className="btn-gradient h-10 shrink-0" onClick={handleSaveWebhook}>
                Enregistrer
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
