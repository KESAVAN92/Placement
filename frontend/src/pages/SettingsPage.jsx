import { useEffect, useState } from 'react';
import { CheckCircle2, Database, KeyRound, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, ErrorState, Loading, PageHeader } from '../components/ui.jsx';

function IntegrationRow({ name, description, configured }) {
  return <div className="integration-row"><span className={`integration-icon${configured ? ' integration-ready' : ''}`}>{configured ? <CheckCircle2 size={16} /> : <KeyRound size={16} />}</span><div><strong>{name}</strong><span>{description}</span></div><span className={`integration-status${configured ? ' integration-status-ready' : ''}`}>{configured ? 'CONFIGURED' : 'NOT CONFIGURED'}</span></div>;
}

export default function SettingsPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/health');
      setHealth(data.data);
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <PageHeader eyebrow="WORKSPACE CONFIGURATION" title="Settings" description="Review runtime mode and integration readiness without exposing credentials." action={<button className="button button-quiet" type="button" onClick={load}><RefreshCw size={14} /> Refresh status</button>} />
      {error && <ErrorState error={error} onRetry={load} />}
      {loading && !health ? <Loading /> : health && <>
        <div className="settings-summary-grid">
          <article className="settings-summary"><Database size={17} /><span>Storage</span><strong>{health.database === 'connected' ? 'PostgreSQL connected' : health.database === 'demo-file' ? 'Persistent demo file' : 'Unavailable'}</strong><small>{health.storageMode}</small></article>
          <article className="settings-summary"><ShieldCheck size={17} /><span>External actions</span><strong>{health.demoMode ? 'Safe demo mode' : 'Live mode'}</strong><small>{health.demoMode ? 'No real Sheets writes or email sends' : 'Requires configured credentials and approval'}</small></article>
        </div>
        <Card>
          <CardHeading title="Integration readiness" description="Status only; secrets and credential values are never returned by this endpoint." />
          <div className="integration-list">
            <IntegrationRow name="Google Gemini" description="Natural-language task understanding and structured resume extraction." configured={health.integrations?.geminiConfigured} />
            <IntegrationRow name="Google Sheets" description="Approved shortlist updates using a service account." configured={health.integrations?.sheetsConfigured} />
            <IntegrationRow name="Gmail API" description="Approved student notifications using OAuth refresh credentials." configured={health.integrations?.gmailConfigured} />
            <IntegrationRow name="PostgreSQL" description="Application data store. Demo mode uses an isolated persistent local file until configured." configured={health.database === 'connected'} />
          </div>
        </Card>
        <Card className="settings-safety-card">
          <CardHeading title="Safety controls" description="These server-side checks apply independently of the dashboard." />
          <ul className="safety-list"><li><CheckCircle2 size={15} />Passwords are hashed and role claims are checked against persisted users.</li><li><CheckCircle2 size={15} />Resume uploads are size/type checked and stored outside public web paths.</li><li><CheckCircle2 size={15} />Agent execution pauses at a durable approval checkpoint before spreadsheet/email actions.</li><li><CheckCircle2 size={15} />Demo mode disables real Google API calls; synthetic <code>.test</code> recipients are blocked in live mode.</li><li><CheckCircle2 size={15} />Agent logs exclude resume text, API keys, and unnecessary student details.</li></ul>
        </Card>
        <Card className="configuration-card">
          <CardHeading title="Configure production credentials" description="Set these in backend/.env. Never commit the file or place credentials in the frontend." />
          <pre>{`DEMO_MODE=false\nDATABASE_URL=postgresql://…\nJWT_SECRET=<32+ random characters>\nGEMINI_API_KEY=<Google AI key>\nGOOGLE_SHEETS_SPREADSHEET_ID=<spreadsheet id>\nGOOGLE_CLIENT_EMAIL=<service account email>\nGOOGLE_PRIVATE_KEY=<service account private key>\nGMAIL_CLIENT_ID=<OAuth client id>\nGMAIL_CLIENT_SECRET=<OAuth client secret>\nGMAIL_REFRESH_TOKEN=<OAuth refresh token>\nGMAIL_SENDER=<verified sender address>`}</pre>
          <p>Real email delivery and spreadsheet updates cannot be verified until you configure credentials, grant the appropriate Google permissions, and run a test with an authorized account.</p>
        </Card>
      </>}
    </>
  );
}
