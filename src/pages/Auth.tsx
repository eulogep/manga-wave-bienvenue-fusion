import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BookOpen, Eye, EyeOff, Ticket } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useDocumentMetadata } from '@/hooks/useDocumentMetadata';
import { formatDocumentTitle } from '@/domain/documentMetadata';
import { normalizeInviteCode } from '@/domain/inviteAccess';

const Auth = () => {
  const [searchParams] = useSearchParams();
  const initialInvite = normalizeInviteCode(searchParams.get('invite'));
  const initialSignup = searchParams.get('mode') === 'signup' || Boolean(initialInvite);

  const [isLogin, setIsLogin] = useState(!initialSignup);
  useDocumentMetadata(formatDocumentTitle(isLogin ? 'Connexion' : 'Créer un compte'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInvite);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signIn, signUp, inviteOnlyEnabled } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const paramInvite = normalizeInviteCode(searchParams.get('invite'));
    if (paramInvite) {
      setInviteCode(paramInvite);
      setIsLogin(false);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = isLogin
        ? await signIn(email, password)
        : await signUp(email, password, inviteCode);

      if (error) {
        toast({
          variant: 'destructive',
          title: 'Erreur d’authentification',
          description: error.message,
        });
      } else {
        toast({
          title: isLogin ? 'Connexion réussie' : 'Inscription réussie',
          description: isLogin ? 'Bienvenue sur Manga Wave !' : 'Vérifiez votre email pour confirmer votre compte.',
        });
        if (isLogin) {
          const requestedRedirect = searchParams.get('redirect');
          const safeRedirect = requestedRedirect?.startsWith('/') && !requestedRedirect.startsWith('//')
            ? requestedRedirect
            : '/';
          navigate(safeRedirect, { replace: true });
        }
      }
    } catch (error) {
      console.error('Auth error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center section-padding bg-gradient-to-br from-[var(--mw-background)] via-[#040d14] to-[var(--mw-background)]">
      <Card className="w-full max-w-md manga-card border-[var(--mw-border)]">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center space-x-2 mb-4">
            <BookOpen className="h-8 w-8 text-[var(--mw-accent-coral)]" />
            <h1 className="text-2xl font-bold font-editorial uppercase tracking-wider text-white">
              Manga <span className="text-[var(--mw-accent-coral)]">Wave</span>
            </h1>
          </div>
          <CardTitle className="text-xl">
            {isLogin ? 'Connexion' : 'Inscription'}
          </CardTitle>
          <CardDescription>
            {isLogin
              ? 'Connectez-vous pour accéder à votre bibliothèque et vos lectures'
              : inviteOnlyEnabled
                ? 'Accès sur invitation — renseignez votre code d’ami pour créer votre compte'
                : 'Créez votre compte pour commencer à lire'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="bg-white/10 border-white/20"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Mot de passe</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="bg-white/10 border-white/20 pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            {!isLogin && (inviteOnlyEnabled || Boolean(inviteCode)) && (
              <div className="space-y-2">
                <Label htmlFor="invite-code" className="flex items-center gap-1.5">
                  <Ticket className="h-3.5 w-3.5 text-[var(--mw-accent-coral)]" aria-hidden="true" />
                  Code d’invitation {inviteOnlyEnabled ? '' : '(optionnel)'}
                </Label>
                <Input
                  id="invite-code"
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="WAVE-ABCD-1234"
                  required={inviteOnlyEnabled}
                  autoComplete="off"
                  className="bg-white/10 border-white/20 font-mono uppercase tracking-wider"
                />
              </div>
            )}
            <Button
              type="submit"
              className="w-full btn-gradient"
              disabled={loading}
            >
              {loading ? 'Chargement...' : (isLogin ? 'Se connecter' : 'S’inscrire')}
            </Button>
          </form>
          <div className="mt-4 text-center">
            <Button
              variant="ghost"
              onClick={() => setIsLogin(!isLogin)}
              className="text-[var(--mw-accent-coral)] hover:text-[var(--mw-accent-coral-soft)]"
            >
              {isLogin
                ? 'Pas de compte ? S’inscrire'
                : 'Déjà un compte ? Se connecter'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Auth;
