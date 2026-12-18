export type UserPreferences = {
  preferredLanguages: string[];
  hiddenGenres: string[];
  adultContentEnabled: boolean;
  discordWebhookUrl: string | null;
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  preferredLanguages: ['fr', 'en'],
  hiddenGenres: [],
  adultContentEnabled: false,
  discordWebhookUrl: null,
};

export function isValidDiscordWebhookUrl(raw: string | null | undefined): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (host === 'discord.com' || host === 'discordapp.com' || host.endsWith('.discord.com'))
      && parsed.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

export function normalizeUserPreferences(input: Partial<UserPreferences> | null | undefined): UserPreferences {
  const languages = Array.isArray(input?.preferredLanguages) && input.preferredLanguages.length > 0
    ? [...new Set(input.preferredLanguages.map((lang) => lang.trim().toLowerCase()).filter(Boolean))]
    : DEFAULT_USER_PREFERENCES.preferredLanguages;

  const hiddenGenres = Array.isArray(input?.hiddenGenres)
    ? [...new Set(input.hiddenGenres.map((genre) => genre.trim()).filter(Boolean))]
    : [];

  const webhook = input?.discordWebhookUrl?.trim() || null;

  return {
    preferredLanguages: languages,
    hiddenGenres,
    adultContentEnabled: Boolean(input?.adultContentEnabled),
    discordWebhookUrl: webhook && isValidDiscordWebhookUrl(webhook) ? webhook : null,
  };
}

export function isWorkHiddenByPreferences(
  genres: readonly string[] | null | undefined,
  hiddenGenres: readonly string[],
): boolean {
  if (!genres?.length || hiddenGenres.length === 0) return false;
  const hiddenSet = new Set(hiddenGenres.map((genre) => genre.toLowerCase()));
  return genres.some((genre) => hiddenSet.has(genre.toLowerCase()));
}
