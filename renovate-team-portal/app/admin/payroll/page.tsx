import type { Metadata } from 'next';
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/db';
import { entries, members } from '@/db/schema';
import { currentMember } from '@/lib/portal';
import { timeTaskLabel } from '@/lib/job-task-types';
import { workweekFor, workweekLabel } from '@/lib/workweek';
import styles from './report.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Payroll report | The Renovate Team' };

const approvedStatuses = ['archived', 'approved'];
const hours = (value: number) => value.toFixed(2);
type TimeRow = {
  id: string;
  date: string;
  project: string | null;
  taskType: string | null;
  note: string | null;
  hours: number | null;
  billingType: string | null;
  status: string;
  reopenedForCorrection: boolean;
};

function reportWeek(value: string | string[] | undefined) {
  if (typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value + 'T00:00:00Z');
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) {
      return workweekFor(value);
    }
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
  const current = workweekFor(today);
  const priorThursday = new Date(current.start + 'T00:00:00Z');
  priorThursday.setUTCDate(priorThursday.getUTCDate() - 1);
  return workweekFor(priorThursday.toISOString().slice(0, 10));
}

function rowStatus(row: TimeRow) {
  if (approvedStatuses.includes(row.status)) return 'Approved';
  return row.reopenedForCorrection ? 'Reopened for correction' : 'Pending review';
}

function EmployeeReport({ name, rows }: { name: string; rows: TimeRow[] }) {
  let approved = 0;
  let awaitingApproval = 0;
  let billable = 0;
  let nonBillable = 0;
  let unclassified = 0;
  const days = new Map<string, { rows: TimeRow[]; approved: number }>();
  const projects = new Map<string, number>();

  for (const row of rows) {
    const day = days.get(row.date) ?? { rows: [], approved: 0 };
    day.rows.push(row);
    days.set(row.date, day);
    const duration = row.hours ?? 0;
    if (!approvedStatuses.includes(row.status)) {
      awaitingApproval += duration;
      continue;
    }
    const project = row.project?.trim() || 'Unassigned';
    approved += duration;
    day.approved += duration;
    projects.set(project, (projects.get(project) ?? 0) + duration);
    if (row.billingType === 'billable') billable += duration;
    else if (row.billingType === 'non-billable') nonBillable += duration;
    else unclassified += duration;
  }

  return (
    <section className={styles.employee}>
      <h2>{name}</h2>
      <dl className={styles.summary}>
        <div><dt>Approved hours</dt><dd>{hours(approved)}</dd></div>
        <div><dt>Billable</dt><dd>{hours(billable)}</dd></div>
        <div><dt>Non-billable</dt><dd>{hours(nonBillable)}</dd></div>
        <div><dt>Unclassified</dt><dd>{hours(unclassified)}</dd></div>
        <div><dt>Awaiting approval</dt><dd>{hours(awaitingApproval)}</dd></div>
      </dl>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption>Daily work entries</caption>
          <thead>
            <tr><th scope="col">Date</th><th scope="col">Project</th><th scope="col">Task</th><th scope="col">Billing</th><th scope="col">Status</th><th scope="col">Hours</th></tr>
          </thead>
          {[...days].map(([date, day]) => (
            <tbody key={date}>
              {day.rows.map(row => (
                <tr key={row.id}>
                  <td>{date}</td>
                  <td>{row.project?.trim() || 'Unassigned'}</td>
                  <td>{timeTaskLabel(row.taskType,row.note,'Unspecified')}</td>
                  <td>{row.billingType === 'billable' ? 'Billable' : row.billingType === 'non-billable' ? 'Non-billable' : 'Unclassified'}</td>
                  <td>{rowStatus(row)}</td>
                  <td>{hours(row.hours ?? 0)}</td>
                </tr>
              ))}
              <tr className={styles.subtotal}><th scope="row" colSpan={5}>Approved daily total</th><td>{hours(day.approved)}</td></tr>
            </tbody>
          ))}
        </table>
      </div>
      {projects.size > 0 && (
        <table className={styles.table}>
          <caption>Approved project allocations</caption>
          <thead><tr><th scope="col">Project</th><th scope="col">Hours</th></tr></thead>
          <tbody>
            {[...projects].sort(([a], [b]) => a.localeCompare(b)).map(([name, total]) => (
              <tr key={name}><th scope="row">{name}</th><td>{hours(total)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default async function PayrollReport({
  searchParams,
}: {
  searchParams: Promise<{ week?: string | string[]; employee?: string | string[] }>;
}) {
  const admin = await currentMember();
  if (!admin) redirect('/login');
  if (admin.role !== 'admin') notFound();

  const params = await searchParams;
  const week = reportWeek(params.week);
  const rows = await getDb()
    .select({
      id: entries.id,
      ownerId: entries.ownerId,
      employeeName: members.name,
      date: entries.date,
      project: entries.project,
      taskType: entries.taskType,
      note: entries.note,
      hours: entries.hours,
      billingType: entries.billingType,
      status: entries.status,
      reopenedForCorrection: entries.reopenedForCorrection,
    })
    .from(entries)
    .leftJoin(members, eq(entries.ownerId, members.id))
    .where(and(
      eq(entries.kind, 'time'),
      gte(entries.date, week.start),
      lte(entries.date, week.end),
      inArray(entries.status, [...approvedStatuses, 'submitted']),
    ))
    .orderBy(asc(members.name), asc(entries.ownerId), asc(entries.date), asc(entries.createdAt), asc(entries.id));

  const reports = new Map<string, { name: string; rows: TimeRow[] }>();
  for (const row of rows) {
    const report = reports.get(row.ownerId) ?? { name: row.employeeName ?? 'Former team member', rows: [] };
    report.rows.push(row);
    reports.set(row.ownerId, report);
  }

  const selected = typeof params.employee === 'string' && reports.has(params.employee) ? params.employee : '';
  const visibleReports = [...reports].filter(([id]) => !selected || id === selected);

  return (
    <main className={styles.report}>
      <a className={styles.back} href="/?view=admin">← Team administration</a>
      <header>
        <p className="eyebrow">THE RENOVATE TEAM</p>
        <h1>Weekly payroll report</h1>
        <p>{workweekLabel(week.start)} to {workweekLabel(week.end)}</p>
        <p>Approved work hours count toward totals. Entries awaiting approval are shown for review.</p>
      </header>
      <form method="get" className={styles.filters}>
        <label>Date in payroll week<input name="week" type="date" defaultValue={week.start} required /></label>
        <label>Employee<select name="employee" defaultValue={selected}>
          <option value="">All employees</option>
          {[...reports].map(([id, report]) => <option key={id} value={id}>{report.name}</option>)}
        </select></label>
        <button className="primary" type="submit">View report</button>
      </form>
      {visibleReports.length === 0 && <p className={styles.empty}>No time entries for this payroll week.</p>}
      {visibleReports.map(([id, report]) => <EmployeeReport key={id} name={report.name} rows={report.rows} />)}
    </main>
  );
}
