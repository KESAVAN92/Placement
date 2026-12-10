import { useEffect, useState } from 'react';
import { ArrowRight, Bot, Check, Circle, Clock3, Play, RotateCw, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, formatDate, FormField, Loading, PageHeader, StatusBadge } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

const steps = [
  'UnderstandTask',
  'CollectApplications',
  'ExtractResumeData',
  'ValidateResumeData',
  'CheckEligibility',
  'PrepareShortlist',
  'HumanApproval',
  'UpdateGoogleSheet',
  'SendEmailNotifications',
  'GenerateFinalReport',
];

const stepLabel = {
  UnderstandTask: 'Understand task',
  CollectApplications: 'Collect applications',
  ExtractResumeData: 'Extract resume data',
  ValidateResumeData: 'Validate records',
  CheckEligibility: 'Check eligibility',
  PrepareShortlist: 'Prepare shortlist',
  HumanApproval: 'Coordinator approval',
  UpdateGoogleSheet: 'Update spreadsheet',
  SendEmailNotifications: 'Notify candidates',
  GenerateFinalReport: 'Generate report',
};

function isActive(task) {
  return ['PENDING', 'RUNNING', 'WAITING_FOR_APPROVAL'].includes(task?.status);
}

export default function AgentPage() {
  const [drives, setDrives] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedTask, setSelectedTask] = useState(null);
  const [driveId, setDriveId] = useState('');
  const [instruction, setInstruction] = useState('Process all applications for ABC Technologies and prepare the eligible student shortlist.');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { notify } = useToast();

  async function loadInitial() {
    setLoading(true);
    setError('');
    try {
      const [driveResponse, taskResponse] = await Promise.all([api.get('/drives'), api.get('/agent/tasks')]);
      setDrives(driveResponse.data.data.items);
      setTasks(taskResponse.data.data.items);
      if (!driveId && driveResponse.data.data.items.length) setDriveId(driveResponse.data.data.items[0].id);
      if (!selectedId && taskResponse.data.data.items.length) setSelectedId(taskResponse.data.data.items[0].id);
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  async function loadTask(id) {
    if (!id) { setSelectedTask(null); return; }
    try {
      const { data } = await api.get(`/agent/tasks/${id}`);
      setSelectedTask(data.data);
      setTasks((current) => current.map((task) => task.id === id ? { ...task, ...data.data } : task));
    } catch (requestError) { setError(apiError(requestError)); }
  }

  useEffect(() => { loadInitial(); }, []);
  useEffect(() => { loadTask(selectedId); }, [selectedId]);
  useEffect(() => {
    if (!isActive(selectedTask)) return undefined;
    const timer = window.setInterval(() => loadTask(selectedTask.id), 1500);
    return () => window.clearInterval(timer);
  }, [selectedTask?.id, selectedTask?.status]);

  async function startTask(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/agent/start', { driveId, instruction });
      setSelectedId(data.data.id);
      setSelectedTask(data.data);
      notify('Agent task started. Screening runs on the backend; approval is required before external actions.');
      await loadInitial();
    } catch (requestError) {
      const message = apiError(requestError);
      setError(message);
      notify(message, 'error');
    } finally { setBusy(false); }
  }

  const completedSteps = new Set((selectedTask?.logs ?? []).map((log) => log.toolName));
  const waiting = selectedTask?.status === 'WAITING_FOR_APPROVAL';
  return (
    <>
      <PageHeader eyebrow="AUTONOMOUS WORKFLOW" title="AI Agent" description="Run a real multi-step placement screening workflow with persistent state and a human approval checkpoint." />
      {error && <ErrorState error={error} onRetry={loadInitial} />}
      <div className="agent-layout">
        <Card className="agent-launch-card">
          <CardHeading title="Start a placement task" description="The agent uses the selected drive's rules. Instructions cannot override eligibility or approval policy." />
          <form className="agent-form" onSubmit={startTask}>
            <FormField label="Placement drive"><select value={driveId} onChange={(event) => setDriveId(event.target.value)} required><option value="">Select a drive</option>{drives.map((drive) => <option key={drive.id} value={drive.id}>{drive.company} — {drive.role}</option>)}</select></FormField>
            <FormField label="Task instructions"><textarea rows="4" maxLength={2000} value={instruction} onChange={(event) => setInstruction(event.target.value)} required minLength={10} placeholder="Describe the screening task…" /></FormField>
            <div className="agent-policy"><ShieldCheck size={16} /><span>Configured CGPA, backlog, and department rules are evaluated deterministically—not guessed by the LLM.</span></div>
            <button className="button button-primary agent-start-button" type="submit" disabled={busy || !driveId || !drives.length}><Play size={14} />{busy ? 'Starting…' : 'Start agent task'}</button>
          </form>
        </Card>
        <Card className="agent-status-card">
          <CardHeading title="Execution status" description={selectedTask ? `Task ${selectedTask.id.slice(0, 8)} · ${selectedTask.drive?.company ?? ''}` : 'Select a task to inspect its current state.'} action={<button className="icon-button" type="button" onClick={() => selectedId && loadTask(selectedId)} title="Refresh task"><RotateCw size={14} /></button>} />
          {!selectedTask ? <EmptyState title="No task selected" description="Start a task to see live execution state and tool results." /> : (
            <>
              <div className="status-overview"><StatusBadge value={selectedTask.status} /><strong>{selectedTask.currentStep || selectedTask.status}</strong><span>{formatDate(selectedTask.startedAt ?? selectedTask.createdAt, true)}</span></div>
              {waiting && <div className="approval-pause"><ShieldCheck size={17} /><div><strong>Agent paused for your approval</strong><span>The backend checkpoint is saved. Review the shortlist before Sheets or email tools run.</span></div><Link to="/approvals">Review candidates <ArrowRight size={13} /></Link></div>}
              <div className="execution-steps">
                {steps.map((step, index) => {
                  const done = completedSteps.has(step) || (selectedTask.status === 'COMPLETED');
                  const active = selectedTask.currentStep?.toLowerCase().includes(stepLabel[step].split(' ')[0].toLowerCase()) || (step === 'HumanApproval' && waiting);
                  return <div key={step} className={`execution-step${done ? ' execution-step-done' : active ? ' execution-step-active' : ''}`}><span className="execution-marker">{done ? <Check size={12} /> : active ? <span className="pulse-dot" /> : <Circle size={12} />}</span><strong>{stepLabel[step]}</strong><span className="step-number">{String(index + 1).padStart(2, '0')}</span></div>;
                })}
              </div>
              {selectedTask.state?.totalApplications !== undefined && <div className="task-metrics"><span><strong>{selectedTask.state.totalApplications}</strong> applications</span><span><strong>{selectedTask.state.eligible}</strong> eligible</span><span><strong>{selectedTask.state.ineligible}</strong> ineligible</span></div>}
              {selectedTask.summary && <div className="task-summary"><strong>Final execution summary</strong><p>{typeof selectedTask.summary === 'string' ? selectedTask.summary : JSON.stringify(selectedTask.summary)}</p></div>}
            </>
          )}
        </Card>
      </div>

      <Card className="tool-history-card">
        <CardHeading title="Tool execution history" description="These entries are emitted by backend workflow nodes and registered tools, not frontend progress placeholders." />
        {!selectedTask ? <EmptyState title="No execution history" description="Task logs will appear here after you start a run." /> : selectedTask.logs?.length ? (
          <div className="tool-history-list">{selectedTask.logs.map((log) => <div className="tool-history-row" key={log.id}><span className="tool-icon"><Bot size={14} /></span><div className="tool-history-copy"><strong>{log.action}</strong><span>{log.toolName} · {log.outputSummary}</span></div><StatusBadge value={log.status} /><time>{formatDate(log.createdAt, true)}</time></div>)}</div>
        ) : <Loading label="Waiting for the first workflow node…" />}
      </Card>

      <Card className="task-history-card">
        <CardHeading title="Recent tasks" description="Saved execution state is retained across server restarts." action={<button className="button button-quiet button-small" type="button" onClick={loadInitial}><RotateCw size={13} /> Refresh</button>} />
        {loading ? <Loading /> : tasks.length ? <div className="task-history-list">{tasks.slice(0, 8).map((task) => <button key={task.id} className={`task-history-item${task.id === selectedId ? ' task-history-selected' : ''}`} type="button" onClick={() => setSelectedId(task.id)}><span><strong>{task.drive?.company ?? task.id}</strong><small>{task.instruction}</small></span><StatusBadge value={task.status} /><time>{formatDate(task.createdAt)}</time></button>)}</div> : <EmptyState title="No previous tasks" description="Your first agent execution will be recorded here." />}
      </Card>
    </>
  );
}
