// Supabase Edge Function: push-dispatch (V4-401)
// Dispatches new-chapter alerts to a user's validated Discord webhook URL.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function isAllowedDiscordWebhook(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:'
      && (url.hostname === 'discord.com' || url.hostname === 'discordapp.com')
      && url.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await request.json() as {
      webhookUrl?: string;
      mangaTitle?: string;
      chapterNumber?: string;
      url?: string;
    };
    const webhookUrl = String(body.webhookUrl || '').trim();
    if (!isAllowedDiscordWebhook(webhookUrl)) {
      return new Response(JSON.stringify({ error: 'Invalid Discord webhook URL' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const title = String(body.mangaTitle || 'Manga Wave').slice(0, 120);
    const chapter = String(body.chapterNumber || '').slice(0, 24);
    const link = typeof body.url === 'string' && body.url.startsWith('https://') ? body.url : undefined;

    const discordRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Manga Wave',
        embeds: [
          {
            title: chapter ? `${title} — Chapitre ${chapter}` : title,
            description: 'Nouveau chapitre disponible sur Manga Wave.',
            url: link,
            color: 0xff4d5a,
          },
        ],
      }),
    });

    if (!discordRes.ok) {
      return new Response(JSON.stringify({ error: `Discord HTTP ${discordRes.status}` }), {
        status: 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ delivered: true }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Dispatch error' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
