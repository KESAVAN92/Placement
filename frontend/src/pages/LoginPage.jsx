import { useState } from 'react';
import { ArrowRight, LockKeyhole, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { apiError, FormField } from '../components/ui.jsx';

export default function LoginPage() {
  const { signIn, signUp } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: 'admin@placemate.test',
    password: 'PlaceMateAdmin2026!',
  });

  function update(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (registering) await signUp(form);
      else await signIn({ email: form.email, password: form.password });
      navigate('/');
    } catch (error) {
      notify(apiError(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <Link to="/" className="brand auth-brand"><span className="brand-mark"><Sparkles size={18} /></span><span>placemate<span className="brand-ai">.ai</span></span></Link>
        <div className="auth-eyebrow"><LockKeyhole size={13} /> SECURE PLACEMENT WORKSPACE</div>
        <h1>{registering ? 'Create your coordinator account' : 'Welcome back'}</h1>
        <p className="auth-copy">{registering ? 'Register as a placement coordinator to manage your workspace.' : 'Sign in to review applications and run approval-gated placement workflows.'}</p>

        <form className="auth-form" onSubmit={submit}>
          {registering && <FormField label="Full name"><input name="name" autoComplete="name" value={form.name} onChange={update} required minLength={2} maxLength={100} /></FormField>}
          <FormField label="Email address"><input name="email" type="email" autoComplete="username" value={form.email} onChange={update} required /></FormField>
          <FormField label="Password"><input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} value={form.password} onChange={update} required minLength={registering ? 12 : 1} /></FormField>
          {registering && <small className="form-footnote">Use at least 12 characters. New public registrations receive coordinator access.</small>}
          <button type="submit" className="button button-primary auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
            {!busy && <ArrowRight size={15} />}
          </button>
        </form>

        {!registering && (
          <div className="demo-credentials">
            <div className="demo-credentials-top"><span className="demo-chip">DEMO ACCOUNT</span><span>Safe mode · no real emails</span></div>
            <div><span>Email</span><code>admin@placemate.test</code></div>
            <div><span>Password</span><code>PlaceMateAdmin2026!</code></div>
          </div>
        )}
        <button className="auth-toggle" type="button" onClick={() => setRegistering((value) => !value)}>
          {registering ? 'Already have an account? Sign in' : 'New coordinator? Create an account'}
        </button>
        <p className="auth-security"><LockKeyhole size={12} /> Passwords are hashed on the server. Sessions use signed, expiring JWTs.</p>
      </section>
      <aside className="auth-aside">
        <div className="auth-orb"><Sparkles size={26} /></div>
        <div className="auth-aside-label">PLACEMENT OPERATIONS, ON AUTOPILOT</div>
        <h2>Screen fairly.<br />Approve confidently.</h2>
        <p>Let the agent organize the work. Your coordinators stay in control of every shortlist and external action.</p>
        <div className="auth-aside-rule"><span /><span /><span /></div>
        <div className="auth-aside-footer">Human approval is built into the workflow.</div>
      </aside>
    </main>
  );
}
