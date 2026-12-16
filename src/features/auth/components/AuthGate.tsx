import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ApiUser } from '../../../shared/api/contract';
import type { FinanceStore } from '../../../shared/state/financeStore';
import { t } from '../i18n';
import {
  fetchCurrentUser,
  logout as endSession,
  onUnauthorized,
  openSession,
  type Session,
} from '../session';
import { LoginScreen } from './LoginScreen';
import { SessionContext } from './SessionContext';
import '../auth.css';

type Phase =
  | { kind: 'checking' }
  | { kind: 'offline' }
  | { kind: 'out'; notice?: string }
  | { kind: 'in'; session: Session };

interface AuthGateProps {
  children: (store: FinanceStore) => ReactNode;
}

/** Antes do app: confere a sessão e mostra a tela de entrar quando não há conta logada. */
export function AuthGate({ children }: AuthGateProps) {
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' });
  const sessionRef = useRef<Session | null>(null);

  const enter = useCallback((user: ApiUser) => {
    sessionRef.current?.close();
    const session = openSession(user);
    sessionRef.current = session;
    setPhase({ kind: 'in', session });
  }, []);

  const leave = useCallback((notice?: string) => {
    sessionRef.current?.close();
    sessionRef.current = null;
    setPhase({ kind: 'out', notice });
  }, []);

  const check = useCallback(() => {
    setPhase({ kind: 'checking' });
    fetchCurrentUser().then(
      (user) => (user ? enter(user) : setPhase({ kind: 'out' })),
      () => setPhase({ kind: 'offline' })
    );
  }, [enter]);

  useEffect(check, [check]);

  // Sessão expirada no meio do uso: o pendente vai para o diário da conta e volta ao entrar.
  useEffect(() => {
    onUnauthorized(() => {
      if (sessionRef.current) leave(t('session.expired'));
    });
    return () => onUnauthorized(null);
  }, [leave]);

  // Fora do app ainda não há tema escolhido: segue o do aparelho.
  useEffect(() => {
    if (phase.kind === 'in') return;
    const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [phase.kind]);

  const session = phase.kind === 'in' ? phase.session : null;
  const info = useMemo(
    () =>
      session && {
        user: session.user,
        logout: () => {
          sessionRef.current = null;
          void endSession(session).then(() =>
            setPhase({ kind: 'out', notice: t('session.loggedOut') })
          );
        },
      },
    [session]
  );

  if (phase.kind === 'checking') {
    return (
      <div className="app-fallback" role="status">
        <span className="app-spinner" aria-hidden="true"></span>
        <p>{t('session.checking')}</p>
      </div>
    );
  }
  if (phase.kind === 'offline') {
    return (
      <div className="app-fallback">
        <h1>{t('offline.title')}</h1>
        <p role="alert">{t('offline.message')}</p>
        <button type="button" className="btn-save" onClick={check}>
          {t('offline.retry')}
        </button>
      </div>
    );
  }
  if (phase.kind === 'out' || !info) {
    return <LoginScreen notice={phase.kind === 'out' ? phase.notice : undefined} onEnter={enter} />;
  }
  return (
    <SessionContext.Provider value={info}>
      <Fragment key={phase.session.id}>{children(phase.session.store)}</Fragment>
    </SessionContext.Provider>
  );
}
