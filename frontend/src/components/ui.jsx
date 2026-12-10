import { LoaderCircle, Search } from 'lucide-react';

export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="page-title-row">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p className="page-subtitle">{description}</p>}
      </div>
      {action && <div className="page-title-action">{action}</div>}
    </div>
  );
}

export function Card({ children, className = '' }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

export function CardHeading({ title, description, action }) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Loading({ label = 'Loading data…' }) {
  return <div className="loading-state"><LoaderCircle className="spin" size={19} /><span>{label}</span></div>;
}

export function EmptyState({ title, description }) {
  return <div className="empty-state"><span className="empty-mark">—</span><strong>{title}</strong><p>{description}</p></div>;
}

export function ErrorState({ error, onRetry }) {
  return <div className="error-state"><span>{error || 'Something went wrong.'}</span>{onRetry && <button className="button button-quiet" onClick={onRetry} type="button">Try again</button>}</div>;
}

export function StatusBadge({ value }) {
  const status = String(value ?? 'UNKNOWN').toLowerCase().replaceAll('_', '-');
  return <span className={`status-badge status-${status}`}>{String(value ?? 'Unknown').replaceAll('_', ' ')}</span>;
}

export function SearchBox({ value, onChange, placeholder = 'Search…' }) {
  return <label className="search-box"><Search size={15} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}

export function FormField({ label, children, hint }) {
  return <label className="form-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function formatDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date);
}

export function apiError(error) {
  return error.response?.data?.error?.message ?? error.message ?? 'The request could not be completed.';
}
