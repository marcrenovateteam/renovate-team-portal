'use client';

import { useState } from 'react';
import { EXPENSE_CATEGORIES } from '@/lib/expense-categories';
import { submitEntry } from './actions';
import ExpensePayment from './expense-payment';
import ProjectField from './project-field';

export default function ExpenseForm({ today, projects }: { today: string; projects: string[] }) {
  const [revision, setRevision] = useState(0);
  const [category, setCategory] = useState('');
  const needsProject = category === 'project';
  const noProjects = needsProject && projects.length === 0;

  function clearEntry() {
    setCategory('');
    setRevision(value => value + 1);
  }

  return (
    <form key={revision} action={submitEntry} onReset={clearEntry} className="formCard">
      <input type="hidden" name="kind" value="expense" />
      <div className="formGrid">
        <label>Purchase date<input required type="date" name="date" defaultValue={today} /></label>
        <label>Amount ($)<input required type="number" name="amount" min="0.01" max="100000" step="0.01" placeholder="0.00" /></label>
        <label className="wide">
          Expense category
          <select required name="expenseCategory" value={category} onChange={event => setCategory(event.target.value)}>
            <option value="" disabled>Select a category</option>
            {Object.entries(EXPENSE_CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {needsProject && <label className="wide">Project<ProjectField projects={projects} disabled={noProjects} /></label>}
        {noProjects && <p className="wide timeWarning">Ask an administrator to upload the active project list.</p>}
        <label className="wide">Purchased from / Store<input name="merchant" maxLength={200} placeholder="e.g. Lowe’s — Owasso, or an online retailer" /></label>
        <ExpensePayment />
        <label className="wide">Receipt (PDF or image, up to 10 MB)<input type="file" name="receipt" accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
        <label className="wide">Details<textarea name="note" rows={3} maxLength={2000} placeholder="What was purchased?" /></label>
      </div>
      <div className="entryFormActions">
        <button className="primary" type="submit" disabled={noProjects}>Submit expense</button>
        <button className="secondary" type="button" onClick={clearEntry}>Clear entry</button>
      </div>
    </form>
  );
}
