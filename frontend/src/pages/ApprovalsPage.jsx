import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCheck, ShieldCheck, X } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, Loading, PageHeader, StatusBadge } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const { notify } = useToast();

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/approvals');
      setApprovals(data.data.items);
      setSelected([]);
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);
  const allSelected = approvals.length > 0 && selected.length === approvals.length;
  const groups = useMemo(() => approvals.reduce((result, approval) => {
    const key = approval.taskId;
    result[key] ??= { task: approval.task, drive: approval.application.drive, items: [] };
    result[key].items.push(approval);
    return result;
  }, {}), [approvals]);

  function toggle(id) {
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  async function decide(id, action) {
    const label = action === 'approve' ? 'approve this candidate and authorize the approved workflow to continue?' : 'reject this candidate from the final shortlist?';
    if (!window.confirm(`Are you sure you want to ${label}\n\nIn demo mode, spreadsheet and email actions are simulated.`)) return;
    setBusyId(id);
    try {
      await api.post(`/approvals/${id}/${action}`, { notes: '' });
      notify(action === 'approve' ? 'Candidate approved.' : 'Candidate rejected.');
      await load();
    } catch (requestError) { notify(apiError(requestError), 'error'); }
    finally { setBusyId(''); }
  }

  async function bulkApprove() {
    if (!selected.length || !window.confirm(`Approve ${selected.length} selected candidate(s)? This authorizes approved shortlist processing. Demo mode never sends real email or updates a real sheet.`)) return;
    setBusyId('bulk');
    try {
      await api.post('/approvals/bulk-approve', { ids: selected, notes: 'Bulk approved by coordinator.' });
      notify('Selected candidates approved. Any fully reviewed agent task has resumed.');
      await load();
    } catch (requestError) { notify(apiError(requestError), 'error'); }
    finally { setBusyId(''); }
  }

  return (
    <>
      <PageHeader eyebrow="HUMAN-IN-THE-LOOP" title="Approval Center" description="Review every eligible candidate before the agent can finalize a shortlist or run external tools." action={selected.length > 0 && <button className="button button-primary" type="button" onClick={bulkApprove} disabled={busyId === 'bulk'}><CheckCheck size={15} /> Approve {selected.length} selected</button>} />
      <div className="notice-banner notice-warning"><ShieldCheck size={17} /><span><strong>Approval is enforced by the backend.</strong> Each candidate decision is persisted. The agent resumes only when every candidate in its task has a decision.</span></div>
      {error && <ErrorState error={error} onRetry={load} />}
      {loading ? <Loading label="Loading pending shortlist decisions…" /> : approvals.length === 0 ? <Card><EmptyState title="Nothing waiting for review" description="When the agent finds eligible candidates, their screening results will appear here before any external actions." /></Card> : (
        <div className="approval-groups">
          {Object.entries(groups).map(([taskId, group]) => (
            <Card key={taskId} className="approval-group">
              <CardHeading title={`${group.drive.company} · ${group.drive.role}`} description={`${group.items.length} eligible candidate${group.items.length === 1 ? '' : 's'} · Task ${taskId.slice(0, 8)}`} action={<label className="bulk-select"><input type="checkbox" checked={group.items.every((item) => selected.includes(item.id))} onChange={(event) => setSelected((current) => event.target.checked ? [...new Set([...current, ...group.items.map((item) => item.id)])] : current.filter((id) => !group.items.some((item) => item.id === id)))} /> Select group</label>} />
              <div className="approval-list">
                {group.items.map((approval) => {
                  const student = approval.application.student;
                  return (
                    <article className={`approval-row${selected.includes(approval.id) ? ' approval-row-selected' : ''}`} key={approval.id}>
                      <input type="checkbox" aria-label={`Select ${student.name}`} checked={selected.includes(approval.id)} onChange={() => toggle(approval.id)} />
                      <div className="approval-student-avatar">{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div>
                      <div className="approval-student"><strong>{student.name}</strong><span>{student.studentId} · {student.department} · {student.degree || 'B.Tech'}</span><span>{student.email} {student.hasResume ? '· Resume on file' : ''}</span></div>
                      <div className="approval-metric"><span>CGPA</span><strong>{Number(student.cgpa).toFixed(1)} <small>/ 10</small></strong></div>
                      <div className="approval-metric"><span>Backlogs</span><strong>{student.activeBacklogs}</strong></div>
                      <div className="approval-reasons"><StatusBadge value="ELIGIBLE" /><span>{approval.application.eligibilityReasons?.length ? approval.application.eligibilityReasons.join(' ') : `Meets ${group.drive.minimumCgpa.toFixed(1)} CGPA, backlog, and department requirements.`}</span></div>
                      <div className="approval-actions"><button className="button button-approve" type="button" disabled={Boolean(busyId)} onClick={() => decide(approval.id, 'approve')}><Check size={14} /> Approve</button><button className="button button-reject" type="button" disabled={Boolean(busyId)} onClick={() => decide(approval.id, 'reject')}><X size={14} /> Reject</button></div>
                    </article>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
