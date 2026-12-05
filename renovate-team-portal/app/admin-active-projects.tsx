'use client';

import { useActionState } from 'react';
import { importActiveProjects } from './actions';

export default function AdminActiveProjects({ projects }: { projects: string[] | null }) {
  const [state, action, pending] = useActionState(importActiveProjects, { error: '', message: '' });

  return (
    <section className="formCard">
      <h2>Active projects</h2>
      <p>Upload a CSV with one column titled Last Name. Each upload replaces the list. A header-only file clears it.</p>
      <form action={action}>
        <label>Active project CSV<input required type="file" name="projects" accept=".csv,text/csv" /></label>
        <button type="submit" className="primary" disabled={pending}>{pending ? 'Uploading…' : 'Update active projects'}</button>
      </form>
      {state.error && <p role="alert" className="timeWarning">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
      {projects === null ? <p>No list uploaded yet.</p> : projects.length > 0 ? (
        <details>
          <summary>View active projects ({projects.length})</summary>
          <ul>{projects.map(name => <li key={name}>{name}</li>)}</ul>
        </details>
      ) : <p>The active project list is empty.</p>}
    </section>
  );
}
