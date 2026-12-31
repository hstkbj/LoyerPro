import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { getSupabase, getSupabaseConfig, setCustomSupabaseConfig } from '../services/supabase/client';
import { emailService } from '../services/email/emailService';
import type { Profile, UserRole, VerificationDocument, VerificationStatus } from '../types';

interface AuthContextType {
  user: { id: string; email: string } | null;
  profile: Profile | null;
  role: UserRole;
  isSuperAdmin: boolean;
  isManager: boolean;
  isAgent: boolean;
  isTenant: boolean;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  loading: boolean;
  isSupabaseConfigured: boolean;
  signIn: (email: string, password: string) => Promise<{ error?: string; mfaRequired?: boolean }>;
  verifyMfa: (code: string) => Promise<{ error?: string }>;
  signUp: (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    role: UserRole;
    agencyName?: string;
    country?: string;
    city?: string;
    verificationDocuments?: VerificationDocument[];
    referredBy?: string;
  }) => Promise<{ error?: string; requiresEmailConfirmation?: boolean }>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<{ error?: string }>;
  submitVerificationDocuments: (documents: VerificationDocument[]) => Promise<{ error?: string }>;
  adminVerifyUser: (userId: string, status: VerificationStatus, reason?: string) => Promise<{ error?: string }>;
  adminToggleSuspend: (userId: string, suspend: boolean) => Promise<{ error?: string }>;
  configureSupabase: (url: string, key: string) => void;
}

/**
 * Double authentification : une session obtenue avec le seul mot de passe (aal1)
 * ne donne pas accès à l'application quand l'utilisateur a activé un code (TOTP).
 * Lecture synchrone du jeton, sans appel réseau (compatible avec onAuthStateChange).
 */
function mfaGap(session: { access_token?: string; user?: { factors?: Array<{ status?: string }> | null } } | null | undefined): boolean {
  try {
    if (!session?.access_token) return false;
    // Entrée du super admin dans un compte : la session vient d'un accès serveur contrôlé, pas d'un mot de passe.
    if (localStorage.getItem('daheemo_impersonation')) return false;
    const hasFactor = !!session.user?.factors?.some((f) => f.status === 'verified');
    if (!hasFactor) return false;
    const payload = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.aal !== 'aal2';
  } catch {
    return false;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PENDING_DOCS_PREFIX = 'loyerpro_pending_docs:';

function stashPendingDocuments(email: string, docs?: VerificationDocument[]) {
  if (!docs || docs.length === 0) return;
  try {
    localStorage.setItem(PENDING_DOCS_PREFIX + email.toLowerCase(), JSON.stringify(docs));
  } catch {
    // Stockage plein ou indisponible : l'utilisateur pourra renvoyer ses documents depuis Paramètres > Vérification.
  }
}

// Envoie au profil les documents saisis à l'inscription lorsque l'email n'était
// pas encore confirmé (pas de session à ce moment-là).
async function flushPendingDocuments(supabase: any, prof: Profile, email: string): Promise<Profile | null> {
  const key = PENDING_DOCS_PREFIX + email.toLowerCase();
  let docs: VerificationDocument[] = [];
  try {
    docs = JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    docs = [];
  }
  if (!docs.length) return null;
  const updates = {
    verification_documents: [...(prof.verification_documents || []), ...docs],
    verification_status: 'pending' as VerificationStatus,
  };
  const { error } = await supabase.from('profiles').update(updates).eq('id', prof.id);
  if (error) return null;
  try { localStorage.removeItem(key); } catch { /* ignore */ }
  return { ...prof, ...updates };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSupabaseConfigured, setIsSupabaseConfigured] = useState(false);

  // Check Supabase configuration and initial session
  useEffect(() => {
    // IMPORTANT : ce useEffect ne doit s'exécuter qu'UNE SEULE FOIS au montage.
    // Bug corrigé ici : il dépendait auparavant de `isSupabaseConfigured`,
    // qu'il modifiait lui-même via setIsSupabaseConfigured() — ce qui le
    // redéclenchait en boucle, créant à chaque fois un nouvel écouteur
    // onAuthStateChange jamais nettoyé (voir plus bas). Ces écouteurs
    // s'accumulaient et chacun refaisait ses propres requêtes Supabase en
    // parallèle, provoquant la tempête de requêtes identiques et les erreurs
    // ERR_CONNECTION_RESET / ERR_HTTP2_PROTOCOL_ERROR observées.
    let unsubscribeAuthListener: (() => void) | undefined;
    let isMounted = true;

    async function initAuth() {
      setLoading(true);
      const config = getSupabaseConfig();
      if (isMounted) setIsSupabaseConfigured(config.isConfigured);

      const supabase = getSupabase();

      if (supabase && config.isConfigured) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.user && !mfaGap(session)) {
            setUser({ id: session.user.id, email: session.user.email || '' });
            // Fetch profile
            try {
              const { data: prof, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', session.user.id)
                .single();

              if (prof && !error) {
                if (prof.is_suspended) {
                  // Compte suspendu entre-temps par le SuperAdmin : on force la déconnexion.
                  await supabase.auth.signOut();
                  if (isMounted) {
                    setUser(null);
                    setProfile(null);
                  }
                } else if (isMounted) {
                  setProfile(prof as Profile);
                }
              } else if (isMounted) {
                // fallback profile from metadata
                const newProf: Profile = {
                  id: session.user.id,
                  email: session.user.email || '',
                  full_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Utilisateur',
                  phone: session.user.user_metadata?.phone || '',
                  role: (session.user.user_metadata?.role as UserRole) || 'owner',
                  agency_name: session.user.user_metadata?.agency_name,
                  city: session.user.user_metadata?.city || 'Cotonou',
                };
                setProfile(newProf);
              }
            } catch (err) {
              console.warn('[AuthContext] Impossible de joindre profiles, profil de secours activé:', err);
              if (isMounted) {
                setProfile({
                  id: session.user.id,
                  email: session.user.email || '',
                  full_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Utilisateur',
                  phone: session.user.user_metadata?.phone || '',
                  role: (session.user.user_metadata?.role as UserRole) || 'owner',
                  agency_name: session.user.user_metadata?.agency_name,
                  city: session.user.user_metadata?.city || 'Cotonou',
                });
              }
            }
          } else if (isMounted) {
            setUser(null);
            setProfile(null);
          }

          // Listener — un SEUL, car ce useEffect ne s'exécute plus qu'une fois.
          const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
            if (!isMounted) return;
            if (session?.user && !mfaGap(session)) {
              setUser({ id: session.user.id, email: session.user.email || '' });
              try {
                const { data: prof, error } = await supabase
                  .from('profiles')
                  .select('*')
                  .eq('id', session.user.id)
                  .single();
                if (prof?.is_suspended) {
                  await supabase.auth.signOut();
                  if (isMounted) {
                    setUser(null);
                    setProfile(null);
                  }
                } else if (prof && !error) {
                  if (isMounted) setProfile(prof as Profile);
                } else if (isMounted) {
                  setProfile({
                    id: session.user.id,
                    email: session.user.email || '',
                    full_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Utilisateur',
                    phone: session.user.user_metadata?.phone || '',
                    role: (session.user.user_metadata?.role as UserRole) || 'owner',
                    agency_name: session.user.user_metadata?.agency_name,
                    city: session.user.user_metadata?.city || 'Cotonou',
                  });
                }
              } catch (err) {
                if (isMounted) {
                  setProfile({
                    id: session.user.id,
                    email: session.user.email || '',
                    full_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Utilisateur',
                    phone: session.user.user_metadata?.phone || '',
                    role: (session.user.user_metadata?.role as UserRole) || 'owner',
                    agency_name: session.user.user_metadata?.agency_name,
                    city: session.user.user_metadata?.city || 'Cotonou',
                  });
                }
              }
            } else if (isMounted) {
              setUser(null);
              setProfile(null);
            }
          });

          unsubscribeAuthListener = () => subscription.unsubscribe();
          setLoading(false);
        } catch (err) {
          console.error('Supabase Auth init error:', err);
          setLoading(false);
        }
      } else {
        // Fallback local session for development / first launch before Supabase connection
        const localUserStr = localStorage.getItem('loyerpro_local_user');
        const localProfStr = localStorage.getItem('loyerpro_local_profile');
        if (localUserStr && localProfStr) {
          try {
            setUser(JSON.parse(localUserStr));
            setProfile(JSON.parse(localProfStr));
          } catch {
            localStorage.removeItem('loyerpro_local_user');
            localStorage.removeItem('loyerpro_local_profile');
          }
        }
        setLoading(false);
      }
    }

    initAuth();

    // Nettoyage RÉELLEMENT exécuté par React cette fois : plus de fuite
    // d'écouteur, donc plus de requêtes dupliquées qui s'accumulent.
    return () => {
      isMounted = false;
      unsubscribeAuthListener?.();
    };
  }, []);

  const signIn = async (email: string, password: string): Promise<{ error?: string; mfaRequired?: boolean }> => {
    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return { error: error.message };
      if (mfaGap(data.session)) return { mfaRequired: true };
      if (data.user) {
        const { data: prof } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();

        // Un compte suspendu par le SuperAdmin ne doit plus pouvoir accéder
        // à l'application, même si son mot de passe est correct.
        if (prof?.is_suspended) {
          await supabase.auth.signOut();
          return { error: "Ce compte a été suspendu par l'administration. Contactez le support pour plus d'informations." };
        }

        setUser({ id: data.user.id, email: data.user.email || '' });
        if (prof) {
          setProfile(prof as Profile);
          flushPendingDocuments(supabase, prof as Profile, data.user.email || email)
            .then((updated) => { if (updated) setProfile(updated); })
            .catch(() => {});
        }
      }
      return {};
    } else {
      // Local auth storage
      const usersStr = localStorage.getItem('loyerpro_registered_users') || '[]';
      const users = JSON.parse(usersStr) as Array<{ id: string; email: string; password: string; profile: Profile }>;
      const found = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
      if (!found) {
        return { error: "Email ou mot de passe incorrect (ou compte non trouvé)." };
      }
      const u = { id: found.id, email: found.email };
      setUser(u);
      setProfile(found.profile);
      localStorage.setItem('loyerpro_local_user', JSON.stringify(u));
      localStorage.setItem('loyerpro_local_profile', JSON.stringify(found.profile));
      return {};
    }
  };

  const signUp = async (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    role: UserRole;
    agencyName?: string;
    country?: string;
    city?: string;
    verificationDocuments?: VerificationDocument[];
    referredBy?: string;
  }): Promise<{ error?: string; requiresEmailConfirmation?: boolean }> => {
    const status: VerificationStatus = params.verificationDocuments && params.verificationDocuments.length > 0 
      ? 'pending' 
      : 'unverified';

    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: params.email,
        password: params.password,
        options: {
          // Sans ce paramètre, Supabase utilise la "Site URL" configurée
          // dans le tableau de bord (Authentication > URL Configuration),
          // qui pointe par défaut sur localhost:3000. On force ici l'URL
          // réelle du domaine sur lequel l'app tourne (Vercel en prod,
          // localhost en dev), pour que le lien de confirmation reçu par
          // email renvoie toujours au bon endroit.
          emailRedirectTo: `${window.location.origin}/auth/login`,
          data: {
            full_name: params.fullName,
            phone: params.phone,
            role: params.role,
            agency_name: params.agencyName || null,
            country: params.country,
            city: params.city,
            referred_by: params.referredBy ? params.referredBy.slice(0, 20) : undefined,
            // Les pièces d'identité ne doivent JAMAIS être placées dans ces
            // métadonnées : elles sont recopiées dans le jeton de connexion
            // (JWT) envoyé à chaque requête. Quelques centaines de Ko suffisent
            // à faire refuser toutes les requêtes ("header too large"),
            // c'est-à-dire un site inutilisable. Les documents sont enregistrés
            // dans la table "profiles" (voir plus bas et flushPendingDocuments).
            verification_status: 'unverified',
          },
        },
      });
      if (error) return { error: error.message };

      // Pas de session = confirmation d'email requise avant de pouvoir se
      // connecter. Il ne faut surtout pas considérer l'utilisateur comme
      // connecté ni le renvoyer vers /dashboard dans ce cas : la session
      // n'existe pas encore, aucune requête authentifiée ne fonctionnera.
      if (!data.session) {
        // Les documents sont conservés sur cet appareil et envoyés au profil
        // à la première connexion, une fois l'email confirmé.
        stashPendingDocuments(params.email, params.verificationDocuments);
        return { requiresEmailConfirmation: true };
      }

      if (data.user) {
        const newProf: Profile = {
          id: data.user.id,
          email: params.email,
          full_name: params.fullName,
          phone: params.phone,
          role: params.role,
          agency_name: params.agencyName,
          country: params.country,
          city: params.city,
          verification_status: status,
          verification_documents: params.verificationDocuments || [],
        };
        // Une session active existe déjà (confirmation d'email désactivée
        // sur ce projet) : on peut écrire immédiatement sans attendre.
        await supabase.from('profiles').upsert(newProf);
        setUser({ id: data.user.id, email: params.email });
        setProfile(newProf);

        // Email de bienvenue - non bloquant, ne doit jamais empêcher l'inscription
        emailService.sendWelcome(params.email, { fullName: params.fullName, role: params.role }).catch(() => {});
      }
      return {};
    } else {
      // Local fallback
      const usersStr = localStorage.getItem('loyerpro_registered_users') || '[]';
      const users = JSON.parse(usersStr) as Array<{ id: string; email: string; password: string; profile: Profile }>;
      if (users.some(u => u.email.toLowerCase() === params.email.toLowerCase())) {
        return { error: "Un compte avec cette adresse email existe déjà." };
      }
      const newId = 'user_' + Math.random().toString(36).substring(2, 9);
      const newProf: Profile = {
        id: newId,
        email: params.email,
        full_name: params.fullName,
        phone: params.phone,
        role: params.role,
        agency_name: params.agencyName,
        country: params.country,
        city: params.city,
        verification_status: status,
        verification_documents: params.verificationDocuments || [],
      };
      users.push({ id: newId, email: params.email, password: params.password, profile: newProf });
      localStorage.setItem('loyerpro_registered_users', JSON.stringify(users));

      const u = { id: newId, email: params.email };
      setUser(u);
      setProfile(newProf);
      localStorage.setItem('loyerpro_local_user', JSON.stringify(u));
      localStorage.setItem('loyerpro_local_profile', JSON.stringify(newProf));
      emailService.sendWelcome(params.email, { fullName: params.fullName, role: params.role }).catch(() => {});
      return {};
    }
  };

  const submitVerificationDocuments = async (documents: VerificationDocument[]): Promise<{ error?: string }> => {
    if (!profile) return { error: 'Non connecté' };
    const currentDocs = profile.verification_documents || [];
    const updatedDocs = [...currentDocs, ...documents];
    const updates: Partial<Profile> = {
      verification_documents: updatedDocs,
      verification_status: 'pending',
    };
    return updateProfile(updates);
  };

  const adminVerifyUser = async (userId: string, status: VerificationStatus, reason?: string): Promise<{ error?: string }> => {
    const supabase = getSupabase();
    const verifiedAt = status === 'verified' ? new Date().toISOString() : undefined;

    if (supabase) {
      let targetProfile: { email?: string; full_name?: string } | null = null;
      if (profile?.role === 'gestionnaire') {
        // Le gestionnaire ne modifie pas les profils directement : il passe par une fonction sécurisée.
        const { error: rpcError } = await supabase.rpc('review_owner_verification', { p_user: userId, p_status: status, p_reason: reason || null });
        if (rpcError) return { error: rpcError.message };
        const { data } = await supabase.from('profiles').select('email, full_name').eq('id', userId).maybeSingle();
        targetProfile = data;
      } else {
        const { data, error } = await supabase
          .from('profiles')
          .update({
            verification_status: status,
            verified_at: verifiedAt,
            rejection_reason: reason || null,
          })
          .eq('id', userId)
          .select('email, full_name')
          .single();
        if (error) return { error: error.message };
        targetProfile = data;
      }

      // Notifie le propriétaire/l'agence du résultat de la vérification - non bloquant
      if (targetProfile?.email) {
        if (status === 'verified') {
          emailService.sendAccountVerified(targetProfile.email, { fullName: targetProfile.full_name }).catch(() => {});
        } else if (status === 'rejected') {
          emailService.sendAccountRejected(targetProfile.email, { fullName: targetProfile.full_name, reason }).catch(() => {});
        }
      }
    }

    // Update local users list if present
    const usersStr = localStorage.getItem('loyerpro_registered_users');
    if (usersStr) {
      try {
        const users = JSON.parse(usersStr) as Array<{ id: string; email: string; password: string; profile: Profile }>;
        const idx = users.findIndex(u => u.id === userId || u.profile.id === userId);
        if (idx !== -1) {
          users[idx].profile.verification_status = status;
          if (verifiedAt) users[idx].profile.verified_at = verifiedAt;
          if (reason) users[idx].profile.rejection_reason = reason;
          localStorage.setItem('loyerpro_registered_users', JSON.stringify(users));
        }
      } catch (e) {
        console.error('Error updating local registered users:', e);
      }
    }

    if (profile && profile.id === userId) {
      const updated: Profile = {
        ...profile,
        verification_status: status,
        verified_at: verifiedAt,
        rejection_reason: reason,
      };
      setProfile(updated);
      localStorage.setItem('loyerpro_local_profile', JSON.stringify(updated));
    }

    return {};
  };

  const adminToggleSuspend = async (userId: string, suspend: boolean): Promise<{ error?: string }> => {
    const supabase = getSupabase();
    if (supabase) {
      const { error } = await supabase
        .from('profiles')
        .update({ is_suspended: suspend })
        .eq('id', userId);
      if (error) return { error: error.message };
    }

    const usersStr = localStorage.getItem('loyerpro_registered_users');
    if (usersStr) {
      try {
        const users = JSON.parse(usersStr) as Array<{ id: string; email: string; password: string; profile: Profile }>;
        const idx = users.findIndex(u => u.id === userId || u.profile.id === userId);
        if (idx !== -1) {
          users[idx].profile.is_suspended = suspend;
          localStorage.setItem('loyerpro_registered_users', JSON.stringify(users));
        }
      } catch (e) {
        console.error('Error updating local registered users:', e);
      }
    }

    return {};
  };

  const signOut = async () => {
    const supabase = getSupabase();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    localStorage.removeItem('loyerpro_local_user');
    localStorage.removeItem('loyerpro_local_profile');
  };

  const verifyMfa = async (code: string): Promise<{ error?: string }> => {
    const supabase = getSupabase();
    if (!supabase) return { error: 'Indisponible.' };
    const { data: factors, error: fErr } = await supabase.auth.mfa.listFactors();
    if (fErr) return { error: fErr.message };
    const factor = factors?.totp?.find((f) => f.status === 'verified');
    if (!factor) return { error: 'Aucune double authentification active sur ce compte.' };
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.replace(/\s/g, '') });
    if (error) return { error: 'Code incorrect ou expiré. Réessayez.' };
    const { data: u } = await supabase.auth.getUser();
    if (u.user) {
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', u.user.id).single();
      if (prof?.is_suspended) {
        await supabase.auth.signOut();
        return { error: "Ce compte a été suspendu par l'administration." };
      }
      setUser({ id: u.user.id, email: u.user.email || '' });
      if (prof) setProfile(prof as Profile);
    }
    return {};
  };

  const updateProfile = async (updates: Partial<Profile>): Promise<{ error?: string }> => {
    if (!profile) return { error: "Non connecté" };
    const updated = { ...profile, ...updates };
    const supabase = getSupabase();
    if (supabase) {
      const { error } = await supabase.from('profiles').update(updates).eq('id', profile.id);
      if (error) return { error: error.message };
    } else {
      localStorage.setItem('loyerpro_local_profile', JSON.stringify(updated));
    }
    setProfile(updated);
    return {};
  };

  const configureSupabase = (url: string, key: string) => {
    setCustomSupabaseConfig(url, key);
    const config = getSupabaseConfig();
    setIsSupabaseConfigured(config.isConfigured);
  };

  // Les anciens comptes « agence » sont traités comme des propriétaires.
  const role: UserRole = profile?.role === 'superadmin' ? 'superadmin' : profile?.role === 'gestionnaire' ? 'gestionnaire' : profile?.role === 'agent' ? 'agent' : profile?.role === 'tenant' ? 'tenant' : 'owner';
  const isSuperAdmin = role === 'superadmin';
  const isManager = role === 'gestionnaire';
  const isAgent = role === 'agent';
  const isTenant = role === 'tenant';
  const verificationStatus: VerificationStatus = profile?.verification_status || 'unverified';
  const isVerified = verificationStatus === 'verified';

  const value = useMemo(() => ({
    user,
    profile,
    role,
    isSuperAdmin,
    isManager,
    isAgent,
    isTenant,
    isVerified,
    verificationStatus,
    loading,
    isSupabaseConfigured,
    signIn,
    verifyMfa,
    signUp,
    signOut,
    updateProfile,
    submitVerificationDocuments,
    adminVerifyUser,
    adminToggleSuspend,
    configureSupabase,
  }), [user, profile, role, isSuperAdmin, isManager, isAgent, isTenant, isVerified, verificationStatus, loading, isSupabaseConfigured]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}