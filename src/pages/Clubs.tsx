import { readerAlias } from '@/domain/readerAlias';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Plus, Send, Users } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import {
  generateClubJoinCode,
  isClubNoteVisible,
  type ReadingClub,
  type ReadingClubMember,
  type ReadingClubNote,
} from '@/domain/friendsCircle';

const dbUntyped = supabase as unknown as {
  from: (table: string) => {
    select: (cols: string) => {
      order: (col: string, opts: { ascending: boolean }) => Promise<{ data: Record<string, unknown>[] | null; error: unknown }>;
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: unknown }>;
        order: (col2: string, opts: { ascending: boolean }) => Promise<{ data: Record<string, unknown>[] | null; error: unknown }>;
      };
    };
    insert: (row: Record<string, unknown>) => {
      select: () => {
        single: () => Promise<{ data: Record<string, unknown> | null; error: { message?: string } | null }>;
      };
    };
    upsert: (row: Record<string, unknown>) => Promise<{ error: { message?: string } | null }>;
  };
};

const Clubs = () => {
  useDocumentMetadata(formatDocumentTitle('Clubs de lecture'));
  const { user } = useAuth();
  const { toast } = useToast();
  const [clubs, setClubs] = useState<ReadingClub[]>([]);
  const [activeClub, setActiveClub] = useState<ReadingClub | null>(null);
  const [members, setMembers] = useState<ReadingClubMember[]>([]);
  const [notes, setNotes] = useState<ReadingClubNote[]>([]);
  const [clubName, setClubName] = useState('');
  const [mangaTitle, setMangaTitle] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [myChapter, setMyChapter] = useState(0);
  const [noteBody, setNoteBody] = useState('');

  const loadClubs = useCallback(async () => {
    if (!user) return;
    const { data } = await dbUntyped
      .from('reading_clubs')
      .select('id, name, join_code, canonical_manga_id, manga_title, created_by, created_at')
      .order('created_at', { ascending: false });
    const mapped: ReadingClub[] = (data || []).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      joinCode: String(row.join_code),
      canonicalMangaId: typeof row.canonical_manga_id === 'number' ? row.canonical_manga_id : null,
      mangaTitle: String(row.manga_title),
      createdBy: String(row.created_by),
      createdAt: String(row.created_at),
    }));
    setClubs(mapped);
  }, [user]);

  const loadClubDetails = useCallback(async (club: ReadingClub) => {
    setActiveClub(club);
    const [membersRes, notesRes] = await Promise.all([
      dbUntyped.from('reading_club_members').select('club_id, user_id, display_name, current_chapter, updated_at').eq('club_id', club.id).order('current_chapter', { ascending: false }),
      dbUntyped.from('reading_club_notes').select('id, club_id, user_id, author_label, chapter_number, body, created_at').eq('club_id', club.id).order('created_at', { ascending: false }),
    ]);
    const roster: ReadingClubMember[] = (membersRes.data || []).map((row) => ({
      clubId: String(row.club_id),
      userId: String(row.user_id),
      displayName: String(row.display_name),
      currentChapter: Number(row.current_chapter) || 0,
      updatedAt: String(row.updated_at),
    }));
    setMembers(roster);
    const me = roster.find((m) => m.userId === user?.id);
    setMyChapter(me?.currentChapter ?? 0);
    setNotes((notesRes.data || []).map((row) => ({
      id: String(row.id),
      clubId: String(row.club_id),
      userId: String(row.user_id),
      authorLabel: String(row.author_label),
      chapterNumber: Number(row.chapter_number) || 0,
      body: String(row.body),
      createdAt: String(row.created_at),
    })));
  }, [user?.id]);

  useEffect(() => {
    void loadClubs();
  }, [loadClubs]);

  const handleCreateClub = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !clubName.trim() || !mangaTitle.trim()) return;
    const joinCode = generateClubJoinCode();
    const { data, error } = await dbUntyped.from('reading_clubs').insert({
      name: clubName.trim(),
      join_code: joinCode,
      manga_title: mangaTitle.trim(),
      created_by: user.id,
    }).select().single();
    if (error || !data) {
      toast({ variant: 'destructive', title: 'Création impossible', description: error?.message || 'Vérifie la migration V4.4.' });
      return;
    }
    await dbUntyped.from('reading_club_members').upsert({
      club_id: String(data.id),
      user_id: user.id,
      display_name: readerAlias(user.id),
      current_chapter: 1,
    });
    setClubName('');
    setMangaTitle('');
    toast({ title: 'Club créé !', description: `Partage le code ${joinCode} à tes amis.` });
    await loadClubs();
  };

  const handleJoinClub = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !joinCodeInput.trim()) return;
    const { data } = await dbUntyped
      .from('reading_clubs')
      .select('id, name, join_code, canonical_manga_id, manga_title, created_by, created_at')
      .eq('join_code', joinCodeInput.trim().toUpperCase())
      .maybeSingle();
    if (!data) {
      toast({ variant: 'destructive', title: 'Code club introuvable' });
      return;
    }
    await dbUntyped.from('reading_club_members').upsert({
      club_id: String(data.id),
      user_id: user.id,
      display_name: readerAlias(user.id),
      current_chapter: 1,
    });
    setJoinCodeInput('');
    toast({ title: `Tu as rejoint « ${String(data.name)} » !` });
    await loadClubs();
  };

  const handleUpdateChapter = async (nextChapter: number) => {
    if (!user || !activeClub) return;
    setMyChapter(nextChapter);
    await dbUntyped.from('reading_club_members').upsert({
      club_id: activeClub.id,
      user_id: user.id,
      display_name: readerAlias(user.id),
      current_chapter: nextChapter,
      updated_at: new Date().toISOString(),
    });
    await loadClubDetails(activeClub);
  };

  const handlePostNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !activeClub || !noteBody.trim()) return;
    await dbUntyped.from('reading_club_notes').insert({
      club_id: activeClub.id,
      user_id: user.id,
      author_label: readerAlias(user.id),
      chapter_number: myChapter,
      body: noteBody.trim().slice(0, 500),
    }).select().single();
    setNoteBody('');
    await loadClubDetails(activeClub);
  };

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-white">
      <Header />
      <main className="flex-1 section-padding py-10 md:py-14">
        <div className="container mx-auto space-y-8">
          <section>
            <p className="text-manga-electric font-semibold text-sm mb-2">Cercle d’amis</p>
            <h1 className="font-editorial text-3xl md:text-5xl">
              Clubs de <span className="text-[var(--mw-accent-coral)]">lecture</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/60">
              Suis l’avancement de tes amis sur le même manga et échange des réactions garanties sans spoiler.
            </p>
          </section>

          {!user ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center">
              <Users className="mx-auto mb-3 h-10 w-10 text-[var(--mw-accent-coral)]" />
              <p className="text-sm text-white/65 mb-4">Connecte-toi pour créer ou rejoindre un club de lecture entre amis.</p>
              <Button asChild className="btn-gradient rounded-full px-6">
                <Link to="/auth?redirect=/clubs">Se connecter</Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
              <div className="space-y-4">
                <form onSubmit={handleCreateClub} className="space-y-3 rounded-2xl border border-white/10 bg-[#1d1b21]/80 p-4">
                  <h2 className="text-sm font-bold first-letter:uppercase text-white/80">Créer un club</h2>
                  <Input value={clubName} onChange={(e) => setClubName(e.target.value)} placeholder="Nom du club (ex. Team OP)" className="bg-black/25 border-white/15" />
                  <Input value={mangaTitle} onChange={(e) => setMangaTitle(e.target.value)} placeholder="Manga lu ensemble" className="bg-black/25 border-white/15" />
                  <Button type="submit" size="sm" className="btn-gradient w-full">
                    <Plus className="mr-1.5 h-4 w-4" /> Créer le club
                  </Button>
                </form>

                <form onSubmit={handleJoinClub} className="flex gap-2 rounded-2xl border border-white/10 bg-[#1d1b21]/80 p-4">
                  <Input value={joinCodeInput} onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())} placeholder="Code CLUB-XXXXXX" className="bg-black/25 border-white/15 font-mono text-xs uppercase" />
                  <Button type="submit" size="sm" variant="outline" className="border-white/20">Rejoindre</Button>
                </form>

                <div className="space-y-2">
                  {clubs.map((club) => (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => void loadClubDetails(club)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                        activeClub?.id === club.id
                          ? 'border-[var(--mw-accent-coral)] bg-[var(--mw-accent-coral)]/10'
                          : 'border-white/10 bg-[#1d1b21]/60 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{club.name}</span>
                        <Badge variant="outline" className="font-mono text-xs border-white/15">{club.joinCode}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-white/55">{club.mangaTitle}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#1d1b21]/80 p-5">
                {!activeClub ? (
                  <p className="py-16 text-center text-sm text-white/60">
                    Sélectionne ou crée un club pour voir l’avancement et les discussions anti-spoiler.
                  </p>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div>
                        <h2 className="font-editorial text-2xl">{activeClub.name}</h2>
                        <p className="text-xs text-white/55">{activeClub.mangaTitle} · Code : <span className="font-mono text-white">{activeClub.joinCode}</span></p>
                      </div>
                      <label className="flex items-center gap-2 text-xs">
                        <span>Mon chapitre atteint :</span>
                        <Input
                          type="number"
                          min="0"
                          value={myChapter}
                          onChange={(e) => void handleUpdateChapter(Number.parseInt(e.target.value, 10) || 0)}
                          className="h-9 w-20 bg-black/30 border-white/20 text-center"
                        />
                      </label>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold first-letter:uppercase text-white/55">Avancement du groupe</h3>
                      {members.map((member) => (
                        <div key={member.userId} className="flex items-center justify-between rounded-lg bg-black/25 px-3 py-2 text-xs">
                          <span className="font-medium text-white">{member.displayName}{member.userId === user?.id && ' (toi)'}</span>
                          <span className="font-mono text-[var(--mw-accent-blue)]">Chapitre {member.currentChapter}</span>
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handlePostNote} className="flex gap-2">
                      <Input
                        value={noteBody}
                        onChange={(e) => setNoteBody(e.target.value)}
                        placeholder={`Ta réaction au chapitre ${myChapter}…`}
                        className="bg-black/25 border-white/15 text-sm"
                      />
                      <Button type="submit" size="sm" className="btn-gradient shrink-0">
                        <Send className="h-4 w-4" />
                      </Button>
                    </form>

                    <div className="space-y-2.5">
                      {notes.map((note) => {
                        const visible = isClubNoteVisible(note, myChapter);
                        return (
                          <div key={note.id} className="rounded-xl border border-white/10 bg-black/20 p-3 text-xs">
                            <div className="mb-1 flex items-center justify-between text-white/60">
                              <span className="font-semibold text-white">{note.authorLabel}{note.userId === user?.id && ' (toi)'}</span>
                              <span>Ch. {note.chapterNumber}</span>
                            </div>
                            {visible ? (
                              <p className="text-sm text-white/85">{note.body}</p>
                            ) : (
                              <p className="inline-flex items-center gap-1.5 text-amber-300/80">
                                <Lock className="h-3.5 w-3.5" />
                                Verrouillé anti-spoiler (débloqué au chapitre {note.chapterNumber})
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Clubs;
