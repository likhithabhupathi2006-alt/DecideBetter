import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api';
import { newId } from '../utils/objectId';
import { rankOptions, weightTotal } from '../utils/scoring';
import { inDays } from '../utils/dates';
import ScoreChart from '../components/ScoreChart';
import { CATEGORIES } from './CreateDecision';

const editable = (d) => ({ title: d.title, description: d.description, category: d.category, options: d.options, criteria: d.criteria });
const lines = (s) => s.split('\n');

export default function DecisionDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [decision, setDecision] = useState(null); // last saved copy from the server
  const [form, setForm] = useState(null); // what is on screen
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState({ selectedOptionId: '', reasoning: '', assumptions: '', reviewOn: '' });

  const load = (d) => {
    setDecision(d);
    setForm(editable(d));
    setChoice({ selectedOptionId: d.selectedOptionId || '', reasoning: d.reasoning || '', assumptions: (d.assumptions || []).join('\n'), reviewOn: d.reviewOn ? d.reviewOn.slice(0, 10) : '' });
  };

  useEffect(() => {
    api.getDecision(id).then((r) => load(r.decision)).catch((e) => setError(e.message));
  }, [id]);

  const results = useMemo(() => (form ? rankOptions(form.options, form.criteria) : []), [form]);
  if (error && !form) return <p className="error" role="alert">{error} <Link to="/dashboard">Back to dashboard</Link></p>;
  if (!form) return <p className="page-note">Loading decision…</p>;

  const total = weightTotal(form.criteria);
  const dirty = JSON.stringify(editable(decision)) !== JSON.stringify(form);
  const missing = results.reduce((n, r) => n + r.missing, 0);
  const rankById = Object.fromEntries(results.map((r) => [r.optionId, r]));

  const patch = (p) => { setNotice(''); setForm({ ...form, ...p }); };
  const setOpt = (oid, p) => patch({ options: form.options.map((o) => (o._id === oid ? { ...o, ...p } : o)) });
  const setCrit = (cid, p) => patch({ criteria: form.criteria.map((c) => (c._id === cid ? { ...c, ...p } : c)) });
  const setRating = (oid, cid, value) => {
    const option = form.options.find((o) => o._id === oid);
    const rest = (option.ratings || []).filter((r) => String(r.criterionId) !== cid);
    if (value === '') return setOpt(oid, { ratings: rest });
    const n = Math.min(10, Math.max(1, Math.round(Number(value))));
    setOpt(oid, { ratings: [...rest, { criterionId: cid, score: n }] });
  };
  const ratingOf = (o, cid) => (o.ratings || []).find((r) => String(r.criterionId) === cid)?.score ?? '';

  const save = async () => {
    setError(''); setNotice(''); setBusy(true);
    try {
      const r = await api.updateDecision(id, form);
      load(r.decision);
      setNotice('Changes saved.');
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const saveChoice = async () => {
    setError(''); setNotice(''); setBusy(true);
    try {
      const r = await api.chooseOption(id, {
        selectedOptionId: choice.selectedOptionId,
        reasoning: choice.reasoning,
        assumptions: choice.assumptions.split('\n'),
        reviewOn: choice.reviewOn || null,
      });
      load(r.decision);
      setNotice('Your choice is recorded.');
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const remove = async () => {
    if (!window.confirm('Delete this decision? This cannot be undone.')) return;
    try { await api.deleteDecision(id); navigate('/dashboard'); } catch (e) { setError(e.message); }
  };

  const canChoose = !dirty && total === 100 && choice.selectedOptionId;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{form.title || 'Untitled decision'}</h1>
          <p className="muted"><span className={`badge badge-${decision.status}`}>{decision.status}</span></p>
        </div>
        <div className="row">
          <Link className="btn btn-ghost" to={`/decisions/${id}/compare`}>Compare</Link>
          <Link className="btn btn-ghost" to={`/decisions/${id}/review`}>Journal</Link>
        </div>
      </div>

      <div className="two-col">
        <div className="stack">
          <section className="panel stack">
            <h2>The decision</h2>
            <label>Title<input value={form.title} maxLength={200} onChange={(e) => patch({ title: e.target.value })} /></label>
            <label>Context<textarea rows={3} value={form.description} onChange={(e) => patch({ description: e.target.value })} /></label>
            <label>Category
              <select value={form.category} onChange={(e) => patch({ category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
              </select>
            </label>
          </section>

          <section className="panel stack">
            <h2>Criteria</h2>
            <p className="muted small">Weight shows how much each criterion matters. Weights must total 100.</p>
            {form.criteria.map((c) => (
              <div className="row" key={c._id}>
                <input aria-label="Criterion name" value={c.name} onChange={(e) => setCrit(c._id, { name: e.target.value })} />
                <input aria-label={`Weight for ${c.name}`} className="num" type="number" min="0" max="100" value={c.weight} onChange={(e) => setCrit(c._id, { weight: e.target.value })} />
                {form.criteria.length > 1 && <button className="btn btn-ghost btn-sm" onClick={() => patch({ criteria: form.criteria.filter((x) => x._id !== c._id) })}>Remove</button>}
              </div>
            ))}
            <div className="row">
              <button className="btn btn-ghost btn-sm" onClick={() => patch({ criteria: [...form.criteria, { _id: newId(), name: '', weight: 0 }] })}>Add criterion</button>
              <span className={total === 100 ? 'ok' : 'warn'} role="status">Weights total {total} of 100</span>
            </div>
          </section>

          <section className="panel stack">
            <h2>Rate each option</h2>
            <p className="muted small">Rate from 1 to 10, where 10 is best for you. For cost, give the cheaper option the higher rating.</p>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Option</th>{form.criteria.map((c) => <th key={c._id}>{c.name || 'Unnamed'}<span className="th-sub">{Number(c.weight) || 0}%</span></th>)}<th></th></tr>
                </thead>
                <tbody>
                  {form.options.map((o) => (
                    <tr key={o._id}>
                      <td><input aria-label="Option name" value={o.name} onChange={(e) => setOpt(o._id, { name: e.target.value })} /></td>
                      {form.criteria.map((c) => (
                        <td key={c._id}>
                          <input aria-label={`${o.name} rating for ${c.name}`} className="num" type="number" min="1" max="10" step="1" placeholder="1–10" value={ratingOf(o, c._id)} onChange={(e) => setRating(o._id, c._id, e.target.value)} />
                        </td>
                      ))}
                      <td>{form.options.length > 2 && <button className="btn btn-ghost btn-sm" onClick={() => patch({ options: form.options.filter((x) => x._id !== o._id) })}>Remove</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => patch({ options: [...form.options, { _id: newId(), name: '', pros: [], cons: [], ratings: [] }] })}>Add option</button>
          </section>

          <section className="panel stack">
            <h2>Pros and cons</h2>
            <p className="muted small">One point per line.</p>
            {form.options.map((o) => (
              <div key={o._id} className="pros-cons">
                <h3>{o.name || 'Unnamed option'}</h3>
                <label>Pros<textarea rows={3} value={(o.pros || []).join('\n')} onChange={(e) => setOpt(o._id, { pros: lines(e.target.value) })} /></label>
                <label>Cons<textarea rows={3} value={(o.cons || []).join('\n')} onChange={(e) => setOpt(o._id, { cons: lines(e.target.value) })} /></label>
              </div>
            ))}
          </section>
        </div>

        <aside className="stack sticky">
          <section className="panel stack">
            <h2>Live scores</h2>
            {total !== 100 && <p className="warn">Weights total {total}. Adjust them to 100 for a final result.</p>}
            {missing > 0 && <p className="muted small">{missing} rating{missing > 1 ? 's' : ''} still empty. Empty ratings count as 0.</p>}
            <ScoreChart results={results} />
            <p className="muted small">Score = sum of (weight ÷ 100) × (rating ÷ 10) × 10, out of 10.</p>
            <Link to={`/decisions/${id}/compare`} className="small">See the full breakdown</Link>
          </section>

          <section className="panel stack">
            <button className="btn" onClick={save} disabled={!dirty || busy}>{busy ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button>
            {error && <p className="error" role="alert">{error}</p>}
            {notice && <p className="ok" role="status">{notice}</p>}
          </section>

          <section className="panel stack">
            <h2>Record your choice</h2>
            <label>Chosen option
              <select value={choice.selectedOptionId} onChange={(e) => setChoice({ ...choice, selectedOptionId: e.target.value })}>
                <option value="">Select an option</option>
                {decision.options.map((o) => <option key={o._id} value={o._id}>{o.name}{rankById[o._id] ? ` (${rankById[o._id].score.toFixed(2)})` : ''}</option>)}
              </select>
            </label>
            <label>Why this one?
              <textarea rows={3} value={choice.reasoning} onChange={(e) => setChoice({ ...choice, reasoning: e.target.value })} />
            </label>
            <label>Assumptions <span className="hint">(one per line)</span>
              <textarea rows={3} value={choice.assumptions} onChange={(e) => setChoice({ ...choice, assumptions: e.target.value })} />
            </label>
            <div className="stack-sm">
              <label>Remind me to review this
                <input type="date" value={choice.reviewOn} onChange={(e) => setChoice({ ...choice, reviewOn: e.target.value })} />
              </label>
              <div className="row">
                {[['1 week', 7], ['1 month', 30], ['3 months', 90], ['6 months', 180]].map(([label, n]) => (
                  <button key={label} type="button" className="chip" onClick={() => setChoice({ ...choice, reviewOn: inDays(n) })}>{label}</button>
                ))}
              </div>
            </div>
            {dirty && <p className="muted small">Save your changes before recording the choice.</p>}
            <button className="btn" onClick={saveChoice} disabled={!canChoose || busy}>Save choice</button>
            {decision.selectedOptionId && <Link to={`/decisions/${id}/review`} className="small">Write the reflection later</Link>}
          </section>

          <button className="btn btn-danger" onClick={remove}>Delete decision</button>
        </aside>
      </div>
    </>
  );
}
