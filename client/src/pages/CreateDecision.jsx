import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { newId } from '../utils/objectId';
import { weightTotal } from '../utils/scoring';

export const CATEGORIES = ['career', 'education', 'personal', 'purchase', 'other'];

const startOption = () => ({ _id: newId(), name: '', pros: [], cons: [], ratings: [] });
const startCriterion = (name = '', weight = 0) => ({ _id: newId(), name, weight });

export default function CreateDecision() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('career');
  const [options, setOptions] = useState([startOption(), startOption()]);
  const [criteria, setCriteria] = useState([startCriterion('Cost', 40), startCriterion('Interest', 30), startCriterion('Long-term value', 30)]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const total = weightTotal(criteria);
  const setOpt = (i, name) => setOptions(options.map((o, k) => (k === i ? { ...o, name } : o)));
  const setCrit = (i, patch) => setCriteria(criteria.map((c, k) => (k === i ? { ...c, ...patch } : c)));

  const spreadEvenly = () => {
    const n = criteria.length;
    const base = Math.floor(100 / n);
    setCriteria(criteria.map((c, i) => ({ ...c, weight: i === n - 1 ? 100 - base * (n - 1) : base })));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) return setError('Write the decision as a question or statement.');
    if (options.filter((o) => o.name.trim()).length < 2) return setError('Add at least two options.');
    if (criteria.filter((c) => c.name.trim()).length < 1) return setError('Add at least one criterion.');
    setBusy(true);
    try {
      const d = await api.createDecision({
        title, description, category,
        options: options.filter((o) => o.name.trim()),
        criteria: criteria.filter((c) => c.name.trim()),
      });
      navigate(`/decisions/${d.decision._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head"><div><h1>New decision</h1><p className="muted">Describe the choice, then list what you are comparing and what matters.</p></div></div>
      <form onSubmit={submit} className="stack wide">
        <label>What are you deciding?
          <input value={title} maxLength={200} placeholder="Which internship should I accept?" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>Context <span className="hint">(optional)</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label>Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
          </select>
        </label>

        <fieldset>
          <legend>Options <span className="hint">(at least two)</span></legend>
          {options.map((o, i) => (
            <div className="row" key={o._id}>
              <input aria-label={`Option ${i + 1}`} value={o.name} placeholder={`Option ${i + 1}`} onChange={(e) => setOpt(i, e.target.value)} />
              {options.length > 2 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOptions(options.filter((_, k) => k !== i))}>Remove</button>}
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOptions([...options, startOption()])}>Add option</button>
        </fieldset>

        <fieldset>
          <legend>Criteria and importance</legend>
          {criteria.map((c, i) => (
            <div className="row" key={c._id}>
              <input aria-label={`Criterion ${i + 1} name`} value={c.name} placeholder="e.g. Salary" onChange={(e) => setCrit(i, { name: e.target.value })} />
              <input aria-label={`Criterion ${i + 1} weight`} className="num" type="number" min="0" max="100" value={c.weight} onChange={(e) => setCrit(i, { weight: e.target.value })} />
              {criteria.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCriteria(criteria.filter((_, k) => k !== i))}>Remove</button>}
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCriteria([...criteria, startCriterion()])}>Add criterion</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={spreadEvenly}>Spread weights evenly</button>
            <span className={total === 100 ? 'ok' : 'warn'} role="status">Weights total {total} of 100</span>
          </div>
        </fieldset>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create and start rating'}</button>
      </form>
    </>
  );
}
