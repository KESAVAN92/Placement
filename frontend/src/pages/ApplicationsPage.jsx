import { useEffect, useMemo, useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, formatDate, Loading, PageHeader, SearchBox, StatusBadge } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function ApplicationsPage() {
  const [drives, setDrives] = useState([]);
  const [applications, setApplications] = useState([]);
  const [driveId, setDriveId] = useState('');
  const [status, setStatus] = useState('');
  const [department, setDepartment] = useState('');
  const [query, setQuery] = useState('');
  const [uploadMode, setUploadMode] = useState('applications');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [importResult, setImportResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const { notify } = useToast();

  async function loadDrives() {
    const { data } = await api.get('/drives');
    setDrives(data.data.items);
    if (!driveId && data.data.items.length) setDriveId(data.data.items[0].id);
  }

  async function loadApplications() {
    setLoading(true);
    setError('');
    try {
      const [driveResponse] = await Promise.all([api.get('/drives')]);
      setDrives(driveResponse.data.data.items);
      const params = new URLSearchParams();
      if (driveId) params.set('driveId', driveId);
      if (status) params.set('status', status);
      if (query.trim()) params.set('q', query.trim());
      const { data } = await api.get(`/applications?${params.toString()}`);
      setApplications(data.data.items.filter((application) =>
        !department || application.student.department === department,
      ));
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadApplications(); }, [driveId, status, query, department]);
  const departments = useMemo(() => [...new Set(applications.map((item) => item.student.department))].sort(), [applications]);

  async function uploadCsv(event) {
    event.preventDefault();
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    if (uploadMode === 'applications') body.append('driveId', driveId);
    setUploading(true);
    setImportResult(null);
    try {
      const endpoint = uploadMode === 'applications' ? '/applications/upload' : '/students/upload';
      const { data } = await api.post(endpoint, body, { timeout: 120000 });
      setImportResult(data.data);
      setFile(null);
      event.target.reset();
      notify('CSV import completed. Review the counts and row errors below.');
      await loadApplications();
    } catch (requestError) { notify(apiError(requestError), 'error'); }
    finally { setUploading(false); }
  }

  const departmentsWithAny = departments.length > 0;
  return (
    <>
      <PageHeader eyebrow="STUDENT RECORDS" title="Student Applications" description="Search, filter, and import student records for an open placement drive." />
      <Card className="import-card">
        <CardHeading title="Import CSV data" description="Duplicate student profiles are updated; duplicate student–drive applications are detected and skipped." />
        <form className="import-form" onSubmit={uploadCsv}>
          <label className="select-wrap"><span>Import type</span><select value={uploadMode} onChange={(event) => setUploadMode(event.target.value)}><option value="applications">Applications for a drive</option><option value="students">Student directory only</option></select></label>
          {uploadMode === 'applications' && <label className="select-wrap"><span>Placement drive</span><select required value={driveId} onChange={(event) => setDriveId(event.target.value)}><option value="">Select a drive</option>{drives.map((drive) => <option key={drive.id} value={drive.id}>{drive.company} — {drive.role}</option>)}</select></label>}
          <label className="file-input"><FileUp size={15} /><span>{file?.name ?? 'Choose CSV file'}</span><input type="file" accept=".csv,text/csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required /></label>
          <button className="button button-primary" type="submit" disabled={uploading || !file}>{uploading ? 'Importing…' : 'Upload CSV'}</button>
        </form>
        <p className="form-footnote">Required headers: <code>student_id,name,email,department,cgpa</code>. Optional: phone, degree, active_backlogs, skills.</p>
        {importResult && <div className="import-result"><strong>Import finished</strong><span>{importResult.createdApplications ?? importResult.inserted ?? 0} created</span><span>{importResult.duplicateApplications ?? importResult.duplicates ?? 0} duplicates</span><span>{importResult.invalidRows ?? 0} invalid rows</span>{importResult.errors?.length > 0 && <details><summary>View {importResult.errors.length} row errors</summary><ul>{importResult.errors.map((item) => <li key={`${item.row}-${item.message}`}>Row {item.row}: {item.message}</li>)}</ul></details>}</div>}
      </Card>

      <Card className="table-card">
        <CardHeading title="Applications" description={`${applications.length} record${applications.length === 1 ? '' : 's'} match the current filters.`} />
        <div className="table-toolbar">
          <SearchBox value={query} onChange={setQuery} placeholder="Search name, student ID, or email" />
          <label className="compact-select"><span>Drive</span><select value={driveId} onChange={(event) => setDriveId(event.target.value)}><option value="">All drives</option>{drives.map((drive) => <option key={drive.id} value={drive.id}>{drive.company}</option>)}</select></label>
          <label className="compact-select"><span>Department</span><select value={department} onChange={(event) => setDepartment(event.target.value)}><option value="">All departments</option>{departmentsWithAny && departments.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="compact-select"><span>Eligibility</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="ELIGIBLE">Eligible</option><option value="INELIGIBLE">Ineligible</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></label>
          <button className="button button-quiet button-small" type="button" onClick={async () => { try { const response = await api.get('/reports/export', { responseType: 'blob' }); const url = URL.createObjectURL(response.data); const link = document.createElement('a'); link.href = url; link.download = 'placemate-placement-report.csv'; link.click(); URL.revokeObjectURL(url); } catch (requestError) { notify(apiError(requestError), 'error'); } }}><Download size={14} /> Export</button>
        </div>
        {error && <ErrorState error={error} onRetry={loadApplications} />}
        {loading ? <Loading /> : applications.length === 0 ? <EmptyState title="No applications match" description="Upload an application CSV or change the search and filters." /> : (
          <div className="table-scroll"><table><thead><tr><th>Student</th><th>Department</th><th>CGPA</th><th>Backlogs</th><th>Skills</th><th>Drive</th><th>Status</th><th /></tr></thead><tbody>
            {applications.map((application) => <tr key={application.id}>
              <td><button className="student-link" type="button" onClick={() => setSelected(application)}><strong>{application.student.name}</strong><small>{application.student.studentId} · {application.student.email}</small></button></td>
              <td>{application.student.department}</td>
              <td><strong>{Number(application.student.cgpa).toFixed(1)}</strong></td>
              <td>{application.student.activeBacklogs}</td>
              <td><span className="skill-cell">{application.student.skills.slice(0, 3).join(', ') || '—'}</span></td>
              <td>{application.drive.company}</td>
              <td><StatusBadge value={application.status} /></td>
              <td><button type="button" className="text-link" onClick={() => setSelected(application)}>Details</button></td>
            </tr>)}
          </tbody></table></div>
        )}
      </Card>

      {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><div className="modal-card detail-modal"><div className="modal-heading"><div><span className="eyebrow">STUDENT PROFILE</span><h2>{selected.student.name}</h2><p>{selected.student.studentId} · {selected.student.email}</p></div><button className="icon-button" type="button" onClick={() => setSelected(null)} aria-label="Close">×</button></div><div className="detail-grid"><span>Department<strong>{selected.student.department}</strong></span><span>Degree<strong>{selected.student.degree || '—'}</strong></span><span>CGPA<strong>{Number(selected.student.cgpa).toFixed(1)}</strong></span><span>Active backlogs<strong>{selected.student.activeBacklogs}</strong></span><span>Phone<strong>{selected.student.phone || '—'}</strong></span><span>Resume<strong>{selected.student.hasResume ? 'Private file attached' : 'Not uploaded'}</strong></span></div><div className="detail-section"><strong>Eligibility screening</strong>{selected.eligibilityReasons?.length ? <ul>{selected.eligibilityReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : <p>No screening results yet.</p>}</div><div className="detail-section"><strong>Skills</strong><p>{selected.student.skills.join(', ') || 'No skills listed'}</p></div><div className="modal-actions"><span className="muted-copy">Applied {formatDate(selected.createdAt)}</span><button className="button button-quiet" type="button" onClick={() => setSelected(null)}>Close</button></div></div></div>}
    </>
  );
}
