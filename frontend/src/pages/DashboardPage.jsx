import { useEffect, useState } from 'react';
import { Activity, ArrowRight, BellRing, Bot, BriefcaseBusiness, CheckCircle2, Clock3, Mail, ShieldCheck, UsersRound } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, formatDate, Loading, PageHeader, StatusBadge } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

const colors = ['#9299ac', '#7772ed', '#ed7e79', '#38a477', '#e3a23b'];

export default function DashboardPage() {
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
    } catch (requestError) {
      setError(apiError(requestError));
      notify(apiError(requestError), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const totals = summary?.totals;
  const cards = [
    { label: 'Total students', value: totals?.students ?? 0, icon: UsersRound, tone: 'purple', detail: 'In the student directory' },
    { label: 'Applications', value: totals?.applications ?? 0, icon: BriefcaseBusiness, tone: 'blue', detail: 'Across active placement drives' },
    { label: 'Eligible candidates', value: totals?.eligible ?? 0, icon: CheckCircle2, tone: 'green', detail: 'Passed deterministic rules' },
    { label: 'Pending approvals', value: totals?.pendingApprovals ?? 0, icon: BellRing, tone: 'amber', detail: 'Coordinator decision needed', href: '/approvals' },
  ];

  return (
    <>
      <PageHeader
        eyebrow="PLACEMENT OPERATIONS"
        title="Good to see you"
        description="A live view of student applications, screening, and coordinator actions."
        action={<button className="button button-quiet" type="button" onClick={load} disabled={loading}><Activity size={14} /> Refresh data</button>}
      />
      {summary?.mode === 'demo' && <div className="mode-banner"><ShieldCheck size={16} /><span><strong>Demo mode is on.</strong> Google Sheets and student emails are simulated; no external messages are sent.</span><Link to="/settings">Integration status <ArrowRight size={13} /></Link></div>}
      {error && <ErrorState error={error} onRetry={load} />}
      {loading && !summary ? <Loading label="Loading placement metrics…" /> : (
        <>
          <div className="metric-grid">
            {cards.map(({ label, value, icon: Icon, tone, detail, href }) => {
              const content = <><span className={`metric-icon metric-${tone}`}><Icon size={18} /></span><span className="metric-value">{Number(value).toLocaleString()}</span><strong>{label}</strong><small>{detail}</small></>;
              return href ? <Link to={href} className="metric-card" key={label}>{content}</Link> : <article className="metric-card" key={label}>{content}</article>;
            })}
          </div>

          <div className="metric-grid metric-grid-secondary">
            <article className="mini-metric"><span className="mini-metric-icon icon-slate"><Activity size={15} /></span><div><span>Ineligible</span><strong>{totals?.ineligible ?? 0}</strong></div></article>
            <article className="mini-metric"><span className="mini-metric-icon icon-purple"><Bot size={15} /></span><div><span>Agent tasks running</span><strong>{totals?.agentTasksRunning ?? 0}</strong></div></article>
            <article className="mini-metric"><span className="mini-metric-icon icon-blue"><Mail size={15} /></span><div><span>Emails sent</span><strong>{totals?.emailsSent ?? 0}</strong></div></article>
            <article className="mini-metric"><span className="mini-metric-icon icon-green"><ShieldCheck size={15} /></span><div><span>Demo notifications</span><strong>{totals?.emailsSimulated ?? 0}</strong></div></article>
          </div>

          <div className="dashboard-chart-grid">
            <Card>
              <CardHeading title="Application outcomes" description="Current status across all placement drives." />
              {(summary?.applicationsByStatus?.some((item) => item.count > 0)) ? (
                <div className="chart-wrap chart-pie">
                  <ResponsiveContainer width="100%" height={230}>
                    <PieChart>
                      <Pie data={summary.applicationsByStatus.filter((item) => item.count > 0)} dataKey="count" nameKey="status" innerRadius={62} outerRadius={88} paddingAngle={3}>
                        {summary.applicationsByStatus.filter((item) => item.count > 0).map((item) => <Cell key={item.status} fill={colors[['PENDING', 'ELIGIBLE', 'INELIGIBLE', 'APPROVED', 'REJECTED'].indexOf(item.status)]} />)}
                      </Pie>
                      <Tooltip formatter={(value, name) => [value, String(name).replaceAll('_', ' ')]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="chart-legend">
                    {summary.applicationsByStatus.map((item, index) => <span key={item.status}><i style={{ background: colors[index] }} />{item.status.toLowerCase().replaceAll('_', ' ')} <b>{item.count}</b></span>)}
                  </div>
                </div>
              ) : <EmptyState title="No applications yet" description="Import a student CSV with a placement drive to see application outcomes." />}
            </Card>
            <Card>
              <CardHeading title="Drive activity" description="Application volume by company." />
              {summary?.driveStats?.length ? (
                <div className="chart-wrap">
                  <ResponsiveContainer width="100%" height={275}>
                    <BarChart data={summary.driveStats} margin={{ top: 8, right: 12, left: -20, bottom: 4 }}>
                      <CartesianGrid stroke="#edf0f5" vertical={false} />
                      <XAxis dataKey="company" tick={{ fontSize: 10, fill: '#798394' }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#9098a6' }} tickLine={false} axisLine={false} />
                      <Tooltip cursor={{ fill: '#f5f6fb' }} />
                      <Bar dataKey="total" fill="#7974ed" radius={[5, 5, 0, 0]} barSize={30} name="Applications" />
                      <Bar dataKey="eligible" fill="#45ad7b" radius={[5, 5, 0, 0]} barSize={30} name="Eligible" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <EmptyState title="No placement drives" description="Create a placement drive to begin organizing applications." />}
            </Card>
          </div>

          <div className="dashboard-bottom-grid">
            <Card>
              <CardHeading title="Recent agent activity" description="Tool actions recorded by the backend." action={<Link to="/logs" className="text-link">View logs <ArrowRight size={13} /></Link>} />
              {summary?.recentActivity?.length ? (
                <div className="activity-list">
                  {summary.recentActivity.map((item) => (
                    <div className="activity-row" key={item.id}>
                      <span className="activity-dot"><Activity size={13} /></span>
                      <div className="activity-copy"><strong>{item.action}</strong><span>{item.toolName}</span></div>
                      <StatusBadge value={item.status} />
                      <time>{formatDate(item.createdAt, true)}</time>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No activity recorded" description="Run a screening task to see its real tool execution log." />}
            </Card>
            <Card className="quick-actions-card">
              <CardHeading title="Quick actions" description="Continue your placement workflow." />
              <Link to="/agent" className="quick-action"><span className="quick-action-icon"><Bot size={16} /></span><span><strong>Screen applications</strong><small>Start a multi-step agent task</small></span><ArrowRight size={15} /></Link>
              <Link to="/approvals" className="quick-action"><span className="quick-action-icon quick-action-amber"><ShieldCheck size={16} /></span><span><strong>Review shortlist</strong><small>{totals?.pendingApprovals ?? 0} pending coordinator decisions</small></span><ArrowRight size={15} /></Link>
              <Link to="/reports" className="quick-action"><span className="quick-action-icon quick-action-green"><Clock3 size={16} /></span><span><strong>Open placement reports</strong><small>Measured workflow outcomes</small></span><ArrowRight size={15} /></Link>
            </Card>
          </div>
        </>
      )}
      {!loading && !error && !totals && <EmptyState title="Metrics are unavailable" description="Refresh the dashboard to retry the summary request." />}
    </>
  );
}
