import { useEffect, useState } from 'react';
import { FileSearch, FileUp, ShieldAlert, Sparkles } from 'lucide-react';
import api from '../services/api.js';
import { apiError, Card, CardHeading, EmptyState, ErrorState, FormField, Loading, PageHeader } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';

const fields = [
  ['name', 'Name'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['department', 'Department'],
  ['degree', 'Degree'],
  ['cgpa', 'CGPA'],
];

export default function ResumeAnalyzerPage() {
  const [students, setStudents] = useState([]);
  const [file, setFile] = useState(null);
  const [studentId, setStudentId] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { notify } = useToast();

  useEffect(() => {
    api.get('/students')
      .then(({ data }) => setStudents(data.data.items))
      .catch((requestError) => setError(apiError(requestError)));
  }, []);

  async function analyze(event) {
    event.preventDefault();
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    if (studentId) formData.append('studentId', studentId);
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const { data } = await api.post('/resumes/analyze', formData);
      setResult(data.data);
      notify('Resume fields were extracted and validated.');
    } catch (requestError) {
      const message = apiError(requestError);
      setError(message);
      notify(message, 'error');
    } finally { setBusy(false); }
  }

  const resume = result?.extracted;
  return (
    <>
      <PageHeader eyebrow="DOCUMENT PROCESSING" title="Resume Analyzer" description="Extract structured resume facts with Gemini, then validate the response before displaying it." />
      <div className="notice-banner notice-warning"><ShieldAlert size={17} /><span><strong>Resumes are treated as untrusted documents.</strong> Instructions inside a resume cannot change agent permissions or trigger actions.</span></div>
      <div className="analyzer-layout">
        <Card>
          <CardHeading title="Analyze a PDF resume" description="Text is sent to Gemini only when GEMINI_API_KEY is configured. Scanned-image OCR is not enabled." />
          <form className="analyzer-form" onSubmit={analyze}>
            <FormField label="Resume file"><label className="dropzone"><FileUp size={23} /><strong>{file?.name ?? 'Choose a PDF resume'}</strong><span>PDF only · maximum 10 MB</span><input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required /></label></FormField>
            <FormField label="Attach to student (optional)"><select value={studentId} onChange={(event) => setStudentId(event.target.value)}><option value="">Do not attach</option>{students.map((student) => <option value={student.id} key={student.id}>{student.studentId} — {student.name}</option>)}</select><small>Attached files are stored privately and are not served from a public URL.</small></FormField>
            <button type="submit" className="button button-primary" disabled={busy || !file}>{busy ? <><span className="button-spinner" /> Analyzing…</> : <><Sparkles size={15} /> Analyze resume</>}</button>
          </form>
          {error && <ErrorState error={error} />}
          <div className="privacy-note"><ShieldAlert size={14} /><span>Resume contents are never written to activity logs. Only validated structured fields appear below.</span></div>
        </Card>
        <Card className="analyzer-result-card">
          <CardHeading title="Extracted information" description={resume ? `Source: ${result.source} · ${result.attachedToStudent ? 'File attached to student profile' : 'Not attached'}` : 'Validated fields from the latest analysis appear here.'} />
          {!resume ? <EmptyState title="No analyzed resume" description="Upload a readable text-based PDF and connect Gemini to extract its fields." /> : (
            <div className="resume-result">
              <div className="resume-fields">{fields.map(([key, label]) => <div key={key} className="resume-field"><span>{label}</span><strong>{resume[key] === null ? 'Not found in document' : resume[key]}</strong></div>)}</div>
              {['skills', 'projects', 'certifications', 'experience'].map((key) => (
                <div className="resume-list" key={key}><h3>{key[0].toUpperCase() + key.slice(1)}</h3>{resume[key]?.length ? <div className="tag-list">{resume[key].map((item) => <span key={item}>{item}</span>)}</div> : <p>None found in document</p>}</div>
              ))}
            </div>
          )}
        </Card>
      </div>
      <div className="notice-banner notice-neutral"><FileSearch size={16} /><span>LLM output is validated against a strict schema. Missing facts remain <code>null</code>; the eligibility engine still uses deterministic student records and drive rules.</span></div>
    </>
  );
}
