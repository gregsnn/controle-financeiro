import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ApiUser } from '../../../shared/api/contract';
import { ApiRequestError } from '../../../shared/persistence/rest/apiClient';
import { Icon } from '../../../shared/ui/icons/Icon';
import { t } from '../i18n';
import { authenticate } from '../session';

type Mode = 'login' | 'signup';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD = 10;
const MAX_PASSWORD = 128;

interface LoginScreenProps {
  onEnter: (user: ApiUser) => void;
  /** Aviso no topo (sessão expirada, saiu da conta). */
  notice?: string;
  /** Troca a chamada ao servidor (testes). */
  submit?: typeof authenticate;
}

function validate(mode: Mode, email: string, password: string): string | null {
  if (!EMAIL.test(email)) return t('error.email');
  if (!password) return t('error.password');
  if (mode === 'signup' && password.length < MIN_PASSWORD) return t('error.short');
  if (password.length > MAX_PASSWORD) return t('error.long');
  return null;
}

/** Mensagem para a pessoa: as do servidor já vêm em português e não expõem nada. */
function errorText(error: unknown): string {
  if (!(error instanceof ApiRequestError)) return t('error.generic');
  if (error.code === 'network') return t('error.network');
  if (error.status >= 500 || error.code === 'invalid_request') return t('error.generic');
  return error.message;
}

export function LoginScreen({ onEnter, notice, submit = authenticate }: LoginScreenProps) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const ids = { email: useId(), password: useId(), hint: useId(), error: useId() };

  useEffect(() => {
    document.title = `${t(mode === 'login' ? 'login.title' : 'signup.title')} · Controle Financeiro`;
  }, [mode]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    const invalid = validate(mode, cleanEmail, password);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await submit(mode, { email: cleanEmail, password });
      setPassword('');
      onEnter(user);
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(mode === 'login' ? 'signup' : 'login');
    setError(null);
    emailRef.current?.focus();
  };

  return (
    <main className="auth">
      <div className="auth-card">
        <div className="wordmark">
          <span className="mark" aria-hidden="true"></span>
          Controle Financeiro
        </div>
        <div className="auth-head">
          <h1>{t(mode === 'login' ? 'login.title' : 'signup.title')}</h1>
          <p>{t(mode === 'login' ? 'login.lead' : 'signup.lead')}</p>
        </div>
        {notice ? (
          <p className="auth-notice" role="status">
            {notice}
          </p>
        ) : null}
        <form className="auth-form" noValidate onSubmit={onSubmit} aria-busy={busy}>
          <div className="field">
            <label htmlFor={ids.email}>{t('field.email')}</label>
            <input
              ref={emailRef}
              id={ids.email}
              type="email"
              name="email"
              inputMode="email"
              autoComplete={mode === 'login' ? 'username' : 'email'}
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={error === t('error.email') || undefined}
              aria-describedby={error ? ids.error : undefined}
            />
          </div>
          <div className="field">
            <label htmlFor={ids.password}>{t('field.password')}</label>
            <div className="auth-password">
              <input
                id={ids.password}
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={MAX_PASSWORD}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-describedby={
                  [mode === 'signup' ? ids.hint : '', error ? ids.error : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                }
              />
              <button
                type="button"
                className="auth-reveal"
                aria-label={t(showPassword ? 'password.hide' : 'password.show')}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((value) => !value)}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} />
              </button>
            </div>
            {mode === 'signup' ? (
              <span className="field-hint" id={ids.hint}>
                {t('field.passwordHint')}
              </span>
            ) : null}
          </div>
          <p className="form-error" id={ids.error} role="alert">
            {error ?? ''}
          </p>
          <button type="submit" className="btn-save auth-submit" disabled={busy}>
            {busy ? t('submit.busy') : t(mode === 'login' ? 'login.submit' : 'signup.submit')}
          </button>
        </form>
        <p className="auth-switch">
          {t(mode === 'login' ? 'login.switch' : 'signup.switch')}{' '}
          <button type="button" onClick={switchMode}>
            {t(mode === 'login' ? 'login.switchAction' : 'signup.switchAction')}
          </button>
        </p>
      </div>
    </main>
  );
}
