import { CloudCheckIcon, CloudSlashIcon, GoogleLogoIcon, SignOutIcon } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { ALL_LESSONS, DRILL_IDS } from '../content/curriculum';
import { LOCALES, loadLocale, useI18n, useT } from '../i18n';
import { fill, money, percent, signedMoney } from '../lib/format';
import { cloudConfigured, pushNow, signIn, signInWithGoogle, signOut, signUp, syncNow, useAuth, type AuthError } from '../state/cloud';
import { useProgress } from '../state/progress';
import { useSettings } from '../state/settings';
import { SplitHeading } from '../lib/fx';
import { Seg, Sheet } from '../ui/kit';

function AuthForm() {
  const t = useT();
  const a = t.auth;
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);
  const [touched, setTouched] = useState({ email: false, password: false });

  const emailBad = touched.email && !/^\S+@\S+\.\S+$/.test(email);
  const passBad = touched.password && password.length < 8;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return;
    setBusy(true);
    setError(null);
    const err = mode === 'in' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    setError(err);
  };

  const google = async () => {
    setBusy(true);
    const err = await signInWithGoogle();
    if (err) {
      setBusy(false);
      setError(err);
    }
  };

  return (
    <form className="auth" onSubmit={submit} noValidate>
      <Seg
        label={a.title}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { value: 'in', label: a.signIn },
          { value: 'up', label: a.signUp },
        ]}
      />
      <button type="button" className="btn btn-line btn-block" onClick={google} disabled={busy}>
        <GoogleLogoIcon weight="bold" />
        {a.google}
      </button>
      <p className="auth-or">{a.or}</p>
      <div className="input-row">
        <label htmlFor="auth-email">{a.email}</label>
        <input
          id="auth-email"
          className="input"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((x) => ({ ...x, email: true }))}
          aria-invalid={emailBad}
          aria-describedby={emailBad ? 'auth-email-err' : undefined}
        />
        {emailBad && (
          <span id="auth-email-err" className="form-error">
            {a.emailBad}
          </span>
        )}
      </div>
      <div className="input-row">
        <label htmlFor="auth-pass">{a.password}</label>
        <input
          id="auth-pass"
          className="input"
          type="password"
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => setTouched((x) => ({ ...x, password: true }))}
          aria-invalid={passBad}
          aria-describedby={passBad ? 'auth-pass-err' : undefined}
        />
        {passBad && (
          <span id="auth-pass-err" className="form-error">
            {a.passwordShort}
          </span>
        )}
      </div>
      {error && <p className={error === 'confirm' ? 'form-note' : 'form-error'}>{a.errors[error]}</p>}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? a.working : mode === 'in' ? a.signIn : a.createAccount}
      </button>
    </form>
  );
}

export function Profile() {
  const t = useT();
  const p = t.profile;
  const locale = useI18n((s) => s.locale);
  const setLocale = useSettings((s) => s.setLocale);
  const sound = useSettings((s) => s.sound);
  const setSound = useSettings((s) => s.setSound);
  const auth = useAuth();
  const progress = useProgress();
  const [resetOpen, setResetOpen] = useState(false);

  const lessonsDone = ALL_LESSONS.filter((l) => progress.lessons[l.id]).length;
  const drillsTried = DRILL_IDS.filter((d) => progress.drills[d]).length;
  const tb = progress.table;

  const changeLocale = async (code: string) => {
    await loadLocale(code);
    setLocale(code);
  };

  const syncLabel =
    auth.sync === 'syncing' ? p.syncing : auth.sync === 'error' ? p.syncError : auth.sync === 'synced' ? p.synced : p.syncIdle;

  return (
    <div className="page profile">
      <header className="page-head">
        <div>
          <SplitHeading>{p.title}</SplitHeading>
        </div>
      </header>

      <div className="profile-grid">
        <section className="profile-section profile-account" aria-labelledby="pf-account">
          <h2 id="pf-account">{p.account}</h2>
          {!cloudConfigured ? (
            <div className="account-guest">
              <CloudSlashIcon />
              <p>{p.guestOffline}</p>
            </div>
          ) : !auth.ready ? (
            <p className="muted">{t.common.loading}</p>
          ) : auth.userId ? (
            <div className="account-in">
              <div className="row">
                <CloudCheckIcon className="account-icon" />
                <div>
                  <p className="account-email">{auth.email}</p>
                  <p className="muted account-sync">{syncLabel}</p>
                </div>
              </div>
              <div className="row row-wrap">
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => void syncNow()} disabled={auth.sync === 'syncing'}>
                  {p.syncNow}
                </button>
                <button type="button" className="btn btn-line btn-sm" onClick={() => void signOut()}>
                  <SignOutIcon />
                  {t.auth.signOut}
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="muted account-pitch">{p.guestPitch}</p>
              <AuthForm />
            </>
          )}
        </section>

        <section className="profile-section" aria-labelledby="pf-stats">
          <h2 id="pf-stats">{p.stats}</h2>
          <dl className="stats">
            <div>
              <dt>{p.lessons}</dt>
              <dd className="num">
                {lessonsDone}
                <small>/{ALL_LESSONS.length}</small>
              </dd>
            </div>
            <div>
              <dt>{p.drills}</dt>
              <dd className="num">
                {drillsTried}
                <small>/{DRILL_IDS.length}</small>
              </dd>
            </div>
            <div>
              <dt>{p.hands}</dt>
              <dd className="num">{tb.hands.toLocaleString('en-US')}</dd>
            </div>
            <div>
              <dt>{p.playAccuracy}</dt>
              <dd className="num">{tb.decisions ? `${percent(tb.correct, tb.decisions)}%` : '-'}</dd>
            </div>
            <div>
              <dt>{p.countAccuracy}</dt>
              <dd className="num">{tb.countChecks ? `${percent(tb.countCorrect, tb.countChecks)}%` : '-'}</dd>
            </div>
            <div>
              <dt>{p.bankroll}</dt>
              <dd className="num">{money(progress.bankroll)}</dd>
            </div>
            <div>
              <dt>{p.net}</dt>
              <dd className="num" data-tone={tb.net > 0 ? 'pos' : tb.net < 0 ? 'neg' : 'flat'}>
                {signedMoney(tb.net)}
              </dd>
            </div>
            <div>
              <dt>{p.streak}</dt>
              <dd>{fill(p.days, { n: progress.streak.days })}</dd>
            </div>
          </dl>
        </section>

        <section className="profile-section" aria-labelledby="pf-prefs">
          <h2 id="pf-prefs">{p.preferences}</h2>
          <div className="field">
            <span className="field-label">{p.language}</span>
            <Seg label={p.language} value={locale} onChange={changeLocale} options={LOCALES.map((l) => ({ value: l.code, label: l.name }))} />
          </div>
          <div className="field">
            <span className="field-label">{p.sound}</span>
            <Seg label={p.sound} value={sound} onChange={setSound} options={[{ value: true, label: t.common.on }, { value: false, label: t.common.off }]} />
          </div>
          <div className="field">
            <span className="field-label">{p.resetTitle}</span>
            <span className="field-hint">{p.resetHint}</span>
            <div>
              <button type="button" className="btn btn-line btn-sm" onClick={() => setResetOpen(true)}>
                {p.reset}
              </button>
            </div>
          </div>
          <p className="field-hint profile-legal">{p.disclaimer}</p>
        </section>
      </div>

      <Sheet open={resetOpen} onClose={() => setResetOpen(false)} title={p.resetTitle}>
        <div className="stack">
          <p>{auth.userId ? p.resetConfirmCloud : p.resetConfirm}</p>
          <div className="choice-buttons">
            <button type="button" className="btn btn-quiet" onClick={() => setResetOpen(false)}>
              {t.common.cancel}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                progress.reset();
                void pushNow();
                setResetOpen(false);
              }}
            >
              {p.reset}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
