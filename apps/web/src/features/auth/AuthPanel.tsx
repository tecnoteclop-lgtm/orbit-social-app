import { useMemo, useState } from 'react';
import { ArrowRight, Lock, Mail, UserRound } from 'lucide-react';
import { Button, Card, Input, Tabs } from '@orbit/ui';
import type { AuthResponse } from '../../lib/api';
import { authApi, ApiError } from '../../lib/api';

type Mode = 'login' | 'register';

type AuthPanelProps = {
  onAuthenticated: (response: AuthResponse) => void;
};

export function AuthPanel({ onAuthenticated }: AuthPanelProps) {
  const [mode, setMode] = useState<Mode>('register');
  const [name, setName] = useState('Onur Can');
  const [username, setUsername] = useState('onurcan');
  const [email, setEmail] = useState('onur@example.com');
  const [emailOrUsername, setEmailOrUsername] = useState('onurcan');
  const [password, setPassword] = useState('Orbit1234');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const helperText = useMemo(() => {
    if (mode === 'register') return 'Yeni bir Orbit hesabı oluştur ve access/refresh token akışını test et.';
    return 'Mevcut kullanıcı adı veya e-posta ile gerçek API oturumu aç.';
  }, [mode]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = mode === 'register'
        ? await authApi.register({ name, username, email, password })
        : await authApi.login({ emailOrUsername, password });
      onAuthenticated(response);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Auth isteği başarısız oldu.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="auth-panel" eyebrow="v0.3 · Sprint 2" title="Orbit hesabına gir">
      <Tabs
        ariaLabel="Auth modu"
        activeId={mode}
        onChange={id => setMode(id as Mode)}
        tabs={[
          { id: 'register', label: 'Kayıt' },
          { id: 'login', label: 'Giriş' },
        ]}
      />
      <p className="auth-copy">{helperText}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' ? (
          <>
            <Input label="Ad Soyad" value={name} onChange={event => setName(event.target.value)} leftIcon={<UserRound size={17} />} required />
            <Input label="Kullanıcı adı" value={username} onChange={event => setUsername(event.target.value)} leftIcon={<UserRound size={17} />} required />
            <Input label="E-posta" type="email" value={email} onChange={event => setEmail(event.target.value)} leftIcon={<Mail size={17} />} required />
          </>
        ) : (
          <Input label="E-posta veya kullanıcı adı" value={emailOrUsername} onChange={event => setEmailOrUsername(event.target.value)} leftIcon={<Mail size={17} />} required />
        )}
        <Input label="Şifre" type="password" value={password} onChange={event => setPassword(event.target.value)} leftIcon={<Lock size={17} />} hint="En az 8 karakter." required />
        {error && <p className="auth-error" role="alert">{error}</p>}
        <Button fullWidth type="submit" disabled={loading} rightIcon={<ArrowRight size={17} />}>
          {loading ? 'İşleniyor...' : mode === 'register' ? 'Hesap oluştur' : 'Giriş yap'}
        </Button>
      </form>
    </Card>
  );
}
