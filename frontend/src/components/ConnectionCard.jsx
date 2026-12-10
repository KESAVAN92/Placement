import { AlertCircle, Check, LoaderCircle, RefreshCw, Server } from 'lucide-react';

export function ConnectionCard({ health, error, loading, onRefresh }) {
  const connected = health?.status === 'ok';

  return (
    <section className={`connection-card${connected ? ' connection-card-online' : ''}`} aria-live="polite">
      <div className={`connection-symbol${connected ? ' connection-symbol-online' : ''}`}>
        {loading ? <LoaderCircle size={23} className="spin" /> : error ? <AlertCircle size={23} /> : <Server size={23} />}
      </div>
      <div className="connection-copy">
        <div className="connection-kicker">BACKEND SERVICE</div>
        <h2>{loading ? 'Checking your connection…' : connected ? 'Your API is up and running' : 'Could not reach the API'}</h2>
        <p>
          {error
            ? error
            : connected
              ? `Express API is responding at ${health?.service ?? 'PlaceMate API'}.`
              : 'Start the backend server and refresh to check the connection.'}
        </p>
      </div>
      <div className="connection-actions">
        <span className={`connection-status${connected ? ' connection-status-online' : error ? ' connection-status-error' : ''}`}>
          <span /> {loading ? 'CHECKING' : connected ? 'ONLINE' : 'NOT CONNECTED'}
        </span>
        <button className="refresh-button" type="button" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>
      {connected && <div className="connection-check"><Check size={14} /></div>}
    </section>
  );
}
