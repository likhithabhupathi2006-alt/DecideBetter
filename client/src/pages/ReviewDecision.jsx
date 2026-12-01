import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api';

const today = () => new Date().toISOString().slice(0, 10);

export default function ReviewDecision() {
  const { id } = useParams();
  const [decision, setDecision] = useState(null);
  const [form, setForm] = useState({ reviewDate: today(), actualOutcome: '', lessonsLearned: '', rating: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = (d) => {
    setDecision(d);
    if (d.outcome?.actualOutcome) {
      setForm({
        reviewDate: d.outcome.reviewDate ? d.outcome.reviewDate.slice(0, 10) : today(),
        actualOutcome: d.outcome.actualOutcome,
        lessonsLearned: d.outcome.lessonsLearned || '',
        rating: d.outcome.rating || '',
      });
    }
  };

  useEffect(() => {
    api.getDecision(id).then((r) => load(r.decision)).catch((e) => setError(e.message));
  }, [id]);

  if (error && !decision) return <p className="error" role="alert">{error}</p>;
  if (!decision) return <p className="page-note">Loading journal…</p>;

  const chosen = decision.options.find((o) => o._id === decision.selectedOptionId);

  const save = async (e) => {
    e.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    try {
      const r = await api.saveReview(id, form);
      load(r.decision);
      setNotice('Reflection saved.');
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Journal: {decision.title}</h1>
          <p className="muted"><span className={`badge badge-${decision.status}`}>{decision.status}</span></p>
        </div>
        <Link className="btn btn-ghost" to={`/decisions/${id}`}>Back to workspace</Link>
      </div>

      {!chosen ? (
        <div className="empty">
          <p>You have not recorded a choice yet. Choose an option first, then come back to reflect.</p>
          <Link className="btn" to={`/decisions/${id}`}>Record your choice</Link>
        </div>
      ) : (
        <div className="two-col">
          <section className="panel stack">
            <h2>What you decided</h2>
            <p className="big">{chosen.name}</p>
            {decision.reasoning && <><h3>Reasoning</h3><p>{decision.reasoning}</p></>}
            {decision.assumptions?.length > 0 && (
              <><h3>Assumptions</h3><ul>{decision.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul></>
            )}
            <div className="split">
              <div><h3>Pros</h3>{chosen.pros?.length ? <ul>{chosen.pros.map((p, i) => <li key={i}>{p}</li>)}</ul> : <p className="muted">None listed.</p>}</div>
              <div><h3>Cons</h3>{chosen.cons?.length ? <ul>{chosen.cons.map((p, i) => <li key={i}>{p}</li>)}</ul> : <p className="muted">None listed.</p>}</div>
            </div>
          </section>

          <form className="panel stack" onSubmit={save}>
            <h2>What happened</h2>
            <label>Review date
              <input type="date" value={form.reviewDate} onChange={(e) => setForm({ ...form, reviewDate: e.target.value })} />
            </label>
            <div className="stack-sm">
              <span className="field-label">How did it turn out? <span className="hint">(1 = poorly, 5 = great)</span></span>
              <div className="row" role="group" aria-label="Outcome rating">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" className={`chip ${form.rating === n ? 'is-on' : ''}`} aria-pressed={form.rating === n} onClick={() => setForm({ ...form, rating: n })}>{n}</button>
                ))}
              </div>
            </div>
            <label>Actual outcome
              <textarea rows={4} value={form.actualOutcome} onChange={(e) => setForm({ ...form, actualOutcome: e.target.value })} />
            </label>
            <label>Lessons learned
              <textarea rows={4} value={form.lessonsLearned} onChange={(e) => setForm({ ...form, lessonsLearned: e.target.value })} />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            {notice && <p className="ok" role="status">{notice}</p>}
            <button className="btn" disabled={busy}>{busy ? 'Saving…' : decision.status === 'reviewed' ? 'Update reflection' : 'Save reflection'}</button>
          </form>
        </div>
      )}
    </>
  );
}
