import { useEffect, useState } from 'react';
import { Activity, RotateCw } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, formatDate, Loading, PageHeader, SearchBox, StatusBadge } from '../components/ui.jsx';

export default function LogsPage() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/logs');
      setItems(data.data.items);
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);
  const filtered = items.filter((item) => `${item.action} ${item.toolName} ${item.status} ${item.taskId ?? ''}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <PageHeader eyebrow="OBSERVABILITY" title="Activity Logs" description="Coordinator actions and real agent-tool outcomes. Sensitive resume contents and credentials are excluded." />
      <Card className="table-card">
        <CardHeading title="Execution timeline" description={`${filtered.length} safe audit events`} action={<button className="button button-quiet button-small" type="button" onClick={load}><RotateCw size={13} /> Refresh</button>} />
        <div className="table-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Filter action, tool, or task ID" /></div>
        {error && <ErrorState error={error} onRetry={load} />}
        {loading ? <Loading /> : filtered.length ? <div className="table-scroll"><table><thead><tr><th>Agent action</th><th>Tool</th><th>Task ID</th><th>Status</th><th>Input summary</th><th>Output summary</th><th>Timestamp</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td><span className="log-action"><Activity size={13} />{item.action}</span></td><td><code>{item.toolName}</code></td><td>{item.taskId?.slice(0, 8) ?? '—'}</td><td><StatusBadge value={item.status} /></td><td>{item.inputSummary || '—'}</td><td>{item.outputSummary || '—'}{item.errorDetails && <small className="log-error">{item.errorDetails}</small>}</td><td>{formatDate(item.createdAt, true)}</td></tr>)}</tbody></table></div> : <EmptyState title="No matching activity" description="Adjust the search or run a placement task to record tool outcomes." />}
      </Card>
      <div className="notice-banner notice-neutral"><Activity size={15} /><span>Logs contain short summaries only. Student profile details are available to coordinators through the authenticated application screens, not included in the agent trace.</span></div>
    </>
  );
}
