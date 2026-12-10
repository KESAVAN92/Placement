import { useEffect, useMemo, useState } from 'react';
import { Eye, Mail, Save, Send, ShieldCheck } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, FormField, formatDate, Loading, PageHeader, StatusBadge } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

const defaultMessage = 'Hello {{name}},\n\nYour application for {{role}} at {{company}} has been approved for the placement shortlist by your placement coordinator.\n\nThis notification was prepared by PlaceMate AI. Please contact your placement office if you have questions.';

export default function EmailsPage() {
  const [tasks, setTasks] = useState([]);
  const [taskId, setTaskId] = useState('');
  const [task, setTask] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [history, setHistory] = useState([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState(defaultMessage);
  const [templateName, setTemplateName] = useState('');
  const [preview, setPreview] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { notify } = useToast();

  async function loadInitial() {
    setLoading(true);
    setError('');
    try {
      const [taskResponse, templateResponse, emailResponse] = await Promise.all([
        api.get('/agent/tasks'),
        api.get('/emails/templates'),
        api.get('/emails'),
      ]);
      const completed = taskResponse.data.data.items.filter((item) => item.status === 'COMPLETED');
      setTasks(completed);
      setTemplates(templateResponse.data.data.items);
      setHistory(emailResponse.data.data.items);
      if (!taskId && completed.length) setTaskId(completed[0].id);
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  async function loadTask(id) {
    setPreview([]);
    if (!id) { setTask(null); return; }
    try {
      const [{ data: taskResponse }, { data: emailResponse }] = await Promise.all([
        api.get(`/agent/tasks/${id}`),
        api.get(`/emails?taskId=${encodeURIComponent(id)}`),
      ]);
      setTask(taskResponse.data);
      setHistory((current) => [...emailResponse.data.items, ...current.filter((item) => item.taskId !== id)]);
      setSubject(`Placement shortlist update — ${taskResponse.data.drive?.company ?? 'your placement drive'}`);
    } catch (requestError) { setError(apiError(requestError)); }
  }

  useEffect(() => { loadInitial(); }, []);
  useEffect(() => { if (taskId) loadTask(taskId); }, [taskId]);

  const approvedIds = useMemo(() =>
    (task?.approvals ?? []).filter((approval) => approval.status === 'APPROVED').map((approval) => approval.applicationId),
  [task]);

  async function createPreview() {
    if (!taskId || !approvedIds.length) return;
    setBusy(true);
    try {
      const { data } = await api.post('/emails/preview', { taskId, applicationIds: approvedIds, subject, message });
      setPreview(data.data.items);
      notify(`Preview generated for ${data.data.items.length} approved recipient(s).`);
    } catch (requestError) { notify(apiError(requestError), 'error'); }
    finally { setBusy(false); }
  }

  async function sendEmails() {
    if (!preview.length || !window.confirm(`Continue with ${preview.length} approved recipient(s)? The coordinator approval is required by the backend. Demo mode records simulated actions only.`)) return;
    setBusy(true);
    try {
      await api.post('/emails/send', { taskId, applicationIds: preview.map((item) => item.applicationId), subject, message });
      notify('Email actions processed. Check each recipient status below.');
      setPreview([]);
      await loadInitial();
      await loadTask(taskId);
    } catch (requestError) { notify(apiError(requestError), 'error'); }
    finally { setBusy(false); }
  }

  async function saveTemplate() {
    if (!templateName.trim()) { notify('Enter a template name first.', 'error'); return; }
    try {
      const { data } = await api.post('/emails/templates', { name: templateName, subject, message });
      setTemplates((current) => [data.data, ...current.filter((item) => item.id !== data.data.id)]);
      notify('Email template saved.');
    } catch (requestError) { notify(apiError(requestError), 'error'); }
  }

  function chooseTemplate(id) {
    const template = templates.find((item) => item.id === id);
    if (template) { setTemplateName(template.name); setSubject(template.subject); setMessage(template.message); setPreview([]); }
  }

  return (
    <>
      <PageHeader eyebrow="COORDINATOR COMMUNICATIONS" title="Email Notifications" description="Preview messages for approved shortlist entries. Demo mode never sends real email." />
      {error && <ErrorState error={error} onRetry={loadInitial} />}
      <div className="notice-banner notice-neutral"><ShieldCheck size={16} /><span>Every send request is checked against the application’s saved human-approval decision on the backend. Synthetic <code>.test</code> recipients are blocked from live Gmail delivery.</span></div>
      <div className="email-layout">
        <Card>
          <CardHeading title="Compose an approved notification" description="Choose only a completed agent task. Recipient addresses come from approved application records." />
          {loading && !tasks.length ? <Loading /> : (
            <div className="email-form">
              <FormField label="Completed agent task"><select value={taskId} onChange={(event) => setTaskId(event.target.value)}><option value="">Select a completed task</option>{tasks.map((item) => <option key={item.id} value={item.id}>{item.drive?.company} — {item.drive?.role} · {item.id.slice(0, 8)}</option>)}</select></FormField>
              <div className="template-tools"><FormField label="Saved template"><select value="" onChange={(event) => chooseTemplate(event.target.value)}><option value="">Choose template</option>{templates.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></FormField><FormField label="Template name"><input value={templateName} maxLength={80} onChange={(event) => setTemplateName(event.target.value)} placeholder="Shortlist update" /></FormField></div>
              <FormField label="Email subject"><input value={subject} onChange={(event) => { setSubject(event.target.value); setPreview([]); }} maxLength={160} /></FormField>
              <FormField label="Message"><textarea rows="7" value={message} onChange={(event) => { setMessage(event.target.value); setPreview([]); }} maxLength={2000} /></FormField>
              <p className="form-footnote">Personalization supported: <code>{'{{name}}'}</code>, <code>{'{{company}}'}</code>, and <code>{'{{role}}'}</code>.</p>
              <div className="email-actions"><button className="button button-quiet" type="button" onClick={saveTemplate} disabled={!message.trim()}><Save size={14} /> Save template</button><button className="button button-primary" type="button" onClick={createPreview} disabled={busy || !taskId || !approvedIds.length}><Eye size={14} /> {busy ? 'Preparing…' : `Preview ${approvedIds.length} approved`}</button></div>
              {!approvedIds.length && taskId && <p className="form-footnote">This task has no approved candidate records available for notification.</p>}
            </div>
          )}
        </Card>
        <Card className="email-preview-card">
          <CardHeading title="Message preview" description={preview.length ? `${preview.length} approved recipient(s)` : 'No recipients loaded'} />
          {preview.length ? <>
            <div className="preview-meta"><span>To</span><strong>{preview.map((item) => item.to).join(', ')}</strong></div>
            <div className="preview-subject">{preview[0]?.subject}</div>
            <pre className="preview-body">{preview[0]?.body}</pre>
            {preview.length > 1 && <p className="form-footnote">Preview shows the first personalized message. Each recipient will get their own name and placement details.</p>}
            <button type="button" className="button button-primary send-button" onClick={sendEmails} disabled={busy}><Send size={14} /> {busy ? 'Processing…' : `Send / simulate ${preview.length} notification(s)`}</button>
          </> : <EmptyState title="Preview before sending" description="Build a preview for approved recipients. No message is sent by creating a preview." />}
        </Card>
      </div>
      <Card className="table-card">
        <CardHeading title="Delivery history" description="Sent, failed, and demo-simulated notifications are recorded per recipient." />
        {history.length ? <div className="table-scroll"><table><thead><tr><th>Recipient</th><th>Subject</th><th>Task</th><th>Status</th><th>Timestamp</th></tr></thead><tbody>{history.map((item) => <tr key={item.id}><td>{item.recipientEmail}</td><td>{item.subject}</td><td>{item.taskId?.slice(0, 8) ?? '—'}</td><td><StatusBadge value={item.status} /></td><td>{formatDate(item.sentAt ?? item.createdAt, true)}</td></tr>)}</tbody></table></div> : <EmptyState title="No notifications recorded" description="After a shortlist is approved, safe delivery outcomes will appear here." />}
      </Card>
    </>
  );
}
