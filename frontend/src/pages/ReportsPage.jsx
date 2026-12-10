import { useEffect, useState } from 'react';
import { Download, RefreshCw, TimerReset } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, Loading, PageHeader } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

const chartColors = ['#7b76ec', '#e48079', '#36a477'];

async function downloadReport() {
  const response = await api.get('/reports/export', { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'placemate-placement-report.csv';
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { notify } = useToast();

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/reports/summary');
      setSummary(data.data);
    } catch (requestError) { setError(apiError(requestError)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);
  const totals = summary?.totals;

  return (
    <>
      <PageHeader eyebrow="MEASURABLE OUTCOMES" title="Placement Reports" description="Application, eligibility, approval, email, and processing metrics from persisted workflow data." action={<><button className="button button-quiet" type="button" onClick={load} disabled={loading}><RefreshCw size={14} /> Refresh</button><button className="button button-primary" type="button" onClick={() => downloadReport().catch((requestError) => notify(apiError(requestError), 'error'))}><Download size={14} /> Export CSV</button></>} />
      {error && <ErrorState error={error} onRetry={load} />}
      {loading && !summary ? <Loading /> : summary && <>
        <div className="report-grid">
          <article className="report-metric"><span>Total applications</span><strong>{totals.applications}</strong><small>Across {summary.driveStats.length} placement drives</small></article>
          <article className="report-metric"><span>Eligible candidates</span><strong>{totals.eligible}</strong><small>Deterministic screening results</small></article>
          <article className="report-metric"><span>Ineligible candidates</span><strong>{totals.ineligible}</strong><small>Rule failure is recorded per application</small></article>
          <article className="report-metric"><span>Pending approvals</span><strong>{totals.pendingApprovals}</strong><small>Waiting for coordinator review</small></article>
          <article className="report-metric"><span>Emails sent</span><strong>{totals.emailsSent}</strong><small>{totals.emailsSimulated} simulated in demo mode</small></article>
          <article className="report-metric"><span>Agent tasks running</span><strong>{totals.agentTasksRunning}</strong><small>Pending, active, or paused for approval</small></article>
        </div>
        <div className="dashboard-chart-grid report-chart-grid">
          <Card>
            <CardHeading title="Processing outcomes" description="Current application status counts." />
            {summary.applicationsByStatus.some((item) => item.count > 0) ? <div className="chart-wrap chart-pie"><ResponsiveContainer width="100%" height={250}><PieChart><Pie data={summary.applicationsByStatus.filter((item) => item.count > 0)} dataKey="count" nameKey="status" innerRadius={65} outerRadius={95} paddingAngle={3}>{summary.applicationsByStatus.filter((item) => item.count > 0).map((item, index) => <Cell key={item.status} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip formatter={(value, name) => [value, String(name).replaceAll('_', ' ')]} /></PieChart></ResponsiveContainer><div className="chart-legend">{summary.applicationsByStatus.map((item) => <span key={item.status}>{item.status.toLowerCase().replaceAll('_', ' ')} <b>{item.count}</b></span>)}</div></div> : <EmptyState title="No report data yet" description="Screen applications to populate this chart." />}
          </Card>
          <Card>
            <CardHeading title="Applications by drive" description="Eligible and ineligible counts for configured placement drives." />
            {summary.driveStats.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height={290}><BarChart data={summary.driveStats} margin={{ top: 8, right: 12, left: -20, bottom: 4 }}><CartesianGrid stroke="#edf0f5" vertical={false} /><XAxis dataKey="company" tick={{ fontSize: 10, fill: '#798394' }} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#9098a6' }} tickLine={false} axisLine={false} /><Tooltip /><Bar dataKey="eligible" fill="#42a578" radius={[4, 4, 0, 0]} name="Eligible" /><Bar dataKey="ineligible" fill="#e78680" radius={[4, 4, 0, 0]} name="Ineligible" /></BarChart></ResponsiveContainer></div> : <EmptyState title="No placement drives" description="Create a drive to compare candidate screening results." />}
          </Card>
        </div>
        <Card>
          <CardHeading title="Time comparison" description="Manual duration is an estimate of five minutes per application. Automated duration is measured from agent task timestamps." />
          <div className="time-comparison"><div className="time-comparison-icon"><TimerReset size={20} /></div><div><span>Estimated manual review</span><strong>{summary.processing.manualMinutesEstimated} minutes</strong></div><div className="time-comparison-divider" /><div><span>Automated execution</span><strong>{summary.processing.automatedMinutes} minutes</strong></div><div className="time-saved"><span>Estimated time saved</span><strong>{summary.processing.minutesSavedEstimated} min</strong></div><div className="time-estimate-note">Based on {summary.processing.completedTasks} completed task(s). Manual duration uses a transparent five-minute-per-application estimate.</div></div>
        </Card>
      </>}
    </>
  );
}
