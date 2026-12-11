import { useEffect, useState } from 'react';
import { BriefcaseBusiness, CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, FormField, formatDate, Loading, PageHeader, StatusBadge } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const blankDrive = {
  company: '',
  role: '',
  minimumCgpa: '7',
  maximumActiveBacklogs: '0',
  allowedDepartments: 'CSE, IT, ECE',
  skillsRequired: '',
  applicationDeadline: '',
  status: 'OPEN',
};

function formatList(value) {
  return Array.isArray(value) ? value.join(', ') : '';
}

export default function DrivesPage() {
  const [drives, setDrives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(blankDrive);
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const { notify } = useToast();

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/drives');
      setDrives(data.data.items);
    } catch (requestError) {
      setError(apiError(requestError));
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  function openForm(drive = null) {
    setEditing(drive);
    setFormOpen(true);
    setForm(drive ? {
      company: drive.company,
      role: drive.role,
      minimumCgpa: String(drive.minimumCgpa),
      maximumActiveBacklogs: String(drive.maximumActiveBacklogs),
      allowedDepartments: formatList(drive.allowedDepartments),
      skillsRequired: formatList(drive.skillsRequired),
      applicationDeadline: drive.applicationDeadline ? new Date(drive.applicationDeadline).toISOString().slice(0, 10) : '',
      status: drive.status,
    } : blankDrive);
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    const body = {
      ...form,
      minimumCgpa: Number(form.minimumCgpa),
      maximumActiveBacklogs: Number(form.maximumActiveBacklogs),
      allowedDepartments: form.allowedDepartments.split(',').map((item) => item.trim()).filter(Boolean),
      skillsRequired: form.skillsRequired.split(',').map((item) => item.trim()).filter(Boolean),
      applicationDeadline: form.applicationDeadline || null,
    };
    try {
      if (editing) await api.put(`/drives/${editing.id}`, body);
      else await api.post('/drives', body);
      notify(editing ? 'Placement drive updated.' : 'Placement drive created.');
      setFormOpen(false);
      await load();
    } catch (requestError) { notify(apiError(requestError), 'error'); }
    finally { setBusy(false); }
  }

  async function remove(drive) {
    if (!window.confirm(`Delete the ${drive.company} drive? This cannot be undone.`)) return;
    try {
      await api.delete(`/drives/${drive.id}`);
      notify('Placement drive deleted.');
      await load();
    } catch (requestError) { notify(apiError(requestError), 'error'); }
  }

  return (
    <>
      <PageHeader eyebrow="OPPORTUNITIES" title="Placement Drives" description="Configure company, role, and deterministic eligibility rules." action={<button className="button button-primary" type="button" onClick={() => openForm()}><Plus size={15} /> New drive</button>} />
      {error && <ErrorState error={error} onRetry={load} />}
      <Card>
        <CardHeading title={`${drives.length} drive${drives.length === 1 ? '' : 's'}`} description="Rules here are applied directly by the eligibility engine; the language model cannot override them." />
        {loading ? <Loading /> : drives.length === 0 ? <EmptyState title="No placement drives yet" description="Create your first drive to attach applications and start screening." /> : (
          <div className="drive-grid">
            {drives.map((drive) => (
              <article className="drive-card" key={drive.id}>
                <div className="drive-card-top"><span className="drive-company-icon"><BriefcaseBusiness size={19} /></span><StatusBadge value={drive.status} /><div className="drive-actions"><button className="icon-button" type="button" onClick={() => openForm(drive)} title="Edit drive"><Pencil size={14} /></button>{user?.role === 'ADMIN' && <button className="icon-button icon-danger" type="button" onClick={() => remove(drive)} title="Delete drive"><Trash2 size={14} /></button>}</div></div>
                <h2>{drive.company}</h2><p className="drive-role">{drive.role}</p>
                <div className="drive-rule-row"><span>Minimum CGPA</span><strong>{Number(drive.minimumCgpa).toFixed(1)}</strong><span>Max backlogs</span><strong>{drive.maximumActiveBacklogs}</strong></div>
                <div className="drive-departments">{drive.allowedDepartments.map((department) => <span key={department}>{department}</span>)}</div>
                <div className="drive-skill-line"><span>Skills</span><strong>{drive.skillsRequired.length ? drive.skillsRequired.join(', ') : 'Not specified'}</strong></div>
                <div className="drive-deadline"><CalendarDays size={13} /><span>Deadline</span><strong>{formatDate(drive.applicationDeadline)}</strong></div>
              </article>
            ))}
          </div>
        )}
      </Card>

      {formOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
          <form className="modal-card" onSubmit={save}>
            <div className="modal-heading"><div><h2>{editing ? 'Edit placement drive' : 'Create placement drive'}</h2><p>Set the rules that every screening run will apply.</p></div><button className="icon-button" type="button" aria-label="Close dialog" onClick={() => setFormOpen(false)}>×</button></div>
            <div className="form-grid">
              <FormField label="Company name"><input name="company" value={form.company} onChange={updateField} required maxLength={120} /></FormField>
              <FormField label="Job role"><input name="role" value={form.role} onChange={updateField} required maxLength={120} /></FormField>
              <FormField label="Minimum CGPA"><input name="minimumCgpa" type="number" step="0.1" min="0" max="10" value={form.minimumCgpa} onChange={updateField} required /></FormField>
              <FormField label="Maximum active backlogs"><input name="maximumActiveBacklogs" type="number" min="0" max="50" value={form.maximumActiveBacklogs} onChange={updateField} required /></FormField>
              <FormField label="Allowed departments" hint="Separate values with commas."><input name="allowedDepartments" value={form.allowedDepartments} onChange={updateField} required placeholder="CSE, IT, ECE" /></FormField>
              <FormField label="Skills required" hint="Optional; these are informational in this phase."><input name="skillsRequired" value={form.skillsRequired} onChange={updateField} placeholder="JavaScript, SQL" /></FormField>
              <FormField label="Application deadline"><input name="applicationDeadline" type="date" value={form.applicationDeadline} onChange={updateField} /></FormField>
              <FormField label="Drive status"><select name="status" value={form.status} onChange={updateField}><option value="OPEN">Open</option><option value="DRAFT">Draft</option><option value="CLOSED">Closed</option></select></FormField>
            </div>
            <div className="modal-actions"><button className="button button-quiet" type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create drive'}</button></div>
          </form>
        </div>
      )}
    </>
  );
}
