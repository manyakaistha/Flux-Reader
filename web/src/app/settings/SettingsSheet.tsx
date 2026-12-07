import { useState, useSyncExternalStore } from 'react';
import {
  accountStore,
  accountsAvailable,
  signIn,
  signOut,
  signUp,
  syncNow,
  type SyncStatus,
} from '../../lib/sync/account';
import { orpIndex } from '../../lib/text/words';
import type { Settings } from '../../lib/types';
import { Segmented, Slider, Switch } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { haptic } from '../../ui/motion';
import { toast } from '../../ui/toast';
import { useApp } from '../store';

const FONT_FAMILY: Record<Settings['rsvpFont'], string> = {
  sans: 'var(--font-rsvp-sans)',
  serif: 'var(--font-read)',
  mono: 'var(--font-mono)',
};

const PREVIEW_WORD = 'Velocity';

function statusText(status: SyncStatus): { label: string; tone: 'muted' | 'ok' | 'warn' } {
  switch (status.state) {
    case 'local':
      return { label: 'Local device only', tone: 'muted' };
    case 'idle':
      return {
        label: status.lastSyncedAt
          ? `Synced · ${new Date(status.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : 'Synced',
        tone: 'ok',
      };
    case 'syncing':
      return { label: 'Syncing…', tone: 'muted' };
    case 'offline':
      return { label: 'Offline — will sync later', tone: 'warn' };
    case 'error':
      return { label: status.message, tone: 'warn' };
  }
}

export function SettingsSheet() {
  const { settings, settingsOpen, openSettings, updateSettings } = useApp();
  const { account, status } = useSyncExternalStore(accountStore.subscribe, accountStore.getSnapshot);
  const avail = accountsAvailable();

  const orp = orpIndex(PREVIEW_WORD);
  const before = PREVIEW_WORD.slice(0, orp);
  const pivot = PREVIEW_WORD.slice(orp, orp + 1);
  const after = PREVIEW_WORD.slice(orp + 1);

  return (
    <Sheet open={settingsOpen} onClose={() => openSettings(false)} title="Settings" testId="settings-sheet">
      <div className="settings-stack">
        <section className="settings-group">
          <h3 className="settings-heading">Appearance</h3>
          <div className="settings-card">
            <div className="setting-col">
              <span className="setting-label">Theme</span>
              <Segmented<Settings['theme']>
                label="Theme"
                value={settings.theme}
                testId="setting-theme"
                onChange={(theme) => updateSettings({ theme })}
                options={[
                  { value: 'midnight', label: 'Midnight' },
                  { value: 'sepia', label: 'Sepia' },
                  { value: 'paper', label: 'Paper' },
                ]}
              />
            </div>
            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Reduce visual effects</span>
                <span className="setting-sub">Use calm static gradients instead of animated shaders</span>
              </div>
              <Switch
                checked={settings.reduceEffects}
                label="Reduce visual effects"
                testId="setting-reduce-effects"
                onChange={(reduceEffects) => updateSettings({ reduceEffects })}
              />
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h3 className="settings-heading">RSVP reader</h3>
          <div className="settings-card">
            <div className="rsvp-preview" aria-hidden="true">
              <span className="rsvp-preview-tick top" />
              <div
                className="rsvp-preview-word"
                style={{
                  fontFamily: FONT_FAMILY[settings.rsvpFont],
                  fontSize: `${Math.min(settings.rsvpSize, 56)}px`,
                }}
              >
                <span className="rsvp-pivot">
                  <span className="rsvp-before">{before}</span>
                  <span className="rsvp-orp">{pivot}</span>
                  <span className="rsvp-after">{after}</span>
                </span>
              </div>
              <span className="rsvp-preview-tick bottom" />
            </div>

            <div className="setting-col">
              <span className="setting-label">RSVP font</span>
              <Segmented<Settings['rsvpFont']>
                label="RSVP font"
                value={settings.rsvpFont}
                testId="setting-rsvp-font"
                onChange={(rsvpFont) => updateSettings({ rsvpFont })}
                options={[
                  { value: 'sans', label: 'Sans' },
                  { value: 'serif', label: 'Serif' },
                  { value: 'mono', label: 'Mono' },
                ]}
              />
            </div>

            <div className="setting-col">
              <div className="setting-head">
                <span className="setting-label">Word size</span>
                <span className="setting-val">{settings.rsvpSize} px</span>
              </div>
              <Slider
                min={28}
                max={76}
                step={2}
                value={settings.rsvpSize}
                label="Word size"
                testId="setting-rsvp-size"
                onChange={(rsvpSize) => updateSettings({ rsvpSize })}
              />
            </div>

            <div className="setting-col">
              <div className="setting-head">
                <span className="setting-label">Default speed</span>
                <span className="setting-val">{settings.wpm} wpm</span>
              </div>
              <Slider
                min={150}
                max={900}
                step={25}
                value={settings.wpm}
                label="Default speed"
                testId="setting-wpm"
                onChange={(wpm) => updateSettings({ wpm })}
              />
            </div>

            <div className="setting-row">
              <div className="setting-info">
                <span className="setting-label">Smart pacing</span>
                <span className="setting-sub">Pause briefly on punctuation, numbers, and long words</span>
              </div>
              <Switch
                checked={settings.smartPacing}
                label="Smart pacing"
                testId="setting-smart-pacing"
                onChange={(smartPacing) => updateSettings({ smartPacing })}
              />
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h3 className="settings-heading">Daily goal</h3>
          <div className="settings-card">
            <div className="setting-col">
              <div className="setting-head">
                <span className="setting-label">Minutes per day</span>
                <span className="setting-val">{settings.dailyGoalMinutes} min</span>
              </div>
              <Slider
                min={5}
                max={90}
                step={5}
                value={settings.dailyGoalMinutes}
                label="Daily reading goal"
                testId="setting-daily-goal"
                onChange={(dailyGoalMinutes) => updateSettings({ dailyGoalMinutes })}
              />
            </div>
          </div>
        </section>

        <section className="settings-group" data-testid="account-section">
          <h3 className="settings-heading">Library &amp; sync</h3>
          <div className="settings-card">
            {!avail ? (
              <div className="account-local">
                <span className="account-icon">
                  <Icon name="device" size={20} />
                </span>
                <div>
                  <p className="setting-label">Your library is stored on this device</p>
                  <p className="setting-sub">Books, reading positions, and stats are saved locally in your browser.</p>
                </div>
              </div>
            ) : account ? (
              <AccountSignedIn email={account.email} name={account.name} status={status} />
            ) : (
              <AccountAuthForm />
            )}
          </div>
        </section>
      </div>
    </Sheet>
  );
}

function AccountSignedIn({ email, name, status }: { email: string; name?: string; status: SyncStatus }) {
  const [busy, setBusy] = useState(false);
  const info = statusText(status);

  return (
    <div className="account-signed">
      <div className="account-row">
        <span className="account-icon">
          <Icon name="user" size={20} />
        </span>
        <div className="account-id">
          <strong>{name || email}</strong>
          {name && <span className="muted">{email}</span>}
          <span className={`sync-pill sync-${info.tone}`}>
            <Icon name="cloud" size={14} /> {info.label}
          </span>
        </div>
      </div>
      <div className="account-actions">
        <button
          className="btn btn-secondary btn-sm"
          disabled={busy || status.state === 'syncing'}
          onClick={async () => {
            haptic();
            setBusy(true);
            try {
              await syncNow();
              toast({ kind: 'success', title: 'Library synced' });
            } catch (e) {
              toast({ kind: 'error', title: 'Sync failed', body: e instanceof Error ? e.message : String(e) });
            } finally {
              setBusy(false);
            }
          }}
        >
          <Icon name="refresh" size={16} /> Sync now
        </button>
        <button
          className="btn btn-secondary btn-sm"
          disabled={busy}
          onClick={async () => {
            haptic();
            setBusy(true);
            try {
              await signOut();
              toast({ kind: 'info', title: 'Signed out' });
            } finally {
              setBusy(false);
            }
          }}
        >
          <Icon name="logout" size={16} /> Sign out
        </button>
      </div>
    </div>
  );
}

function AccountAuthForm() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'in') await signIn(email.trim(), password);
      else await signUp(email.trim(), password, name.trim() || undefined);
      toast({ kind: 'success', title: mode === 'in' ? 'Signed in' : 'Account created' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="account-form" onSubmit={submit}>
      <Segmented<'in' | 'up'>
        label="Account action"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { value: 'in', label: 'Sign in' },
          { value: 'up', label: 'Create account' },
        ]}
      />
      {mode === 'up' && (
        <input
          className="text-input"
          type="text"
          placeholder="Name (optional)"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      )}
      <input
        className="text-input"
        type="email"
        placeholder="Email address"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        className="text-input"
        type="password"
        placeholder="Password"
        autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
        required
        minLength={6}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
        {busy ? <span className="spinner" /> : mode === 'in' ? 'Sign in' : 'Create account'}
      </button>
    </form>
  );
}
