'use client';
import { useActionState, useState } from 'react';
import { reviewSubmission } from './admin-review-actions';
import PtoDecision from './pto-decision';
import { timeTaskLabel } from '@/lib/job-task-types';
import { EXPENSE_CATEGORIES } from '@/lib/expense-categories';
import { formatPtoTime } from '@/lib/pto';
import type { entries } from '@/db/schema';

type Entry = typeof entries.$inferSelect;
type Group={key:string;ownerId:string;employee:string;kind:string;date:string;status:string;rows:Entry[]};
function Controls({ids,status,kind}:{ids:string[];status:string;kind:string}){
 const [state,action,pending]=useActionState(reviewSubmission,{error:''});
 const [confirm,setConfirm]=useState(false);
 return <div><form action={action} className="entryFormActions"><input type="hidden" name="ids" value={ids.join(',')}/>
 {status==='submitted'&&kind!=='pto'&&<button className="secondary" name="action" value="approve" disabled={pending}>Approve & archive</button>}
 {status==='archived'&&<button className="secondary" name="action" value="reopen" disabled={pending}>Reopen for correction</button>}
 {status==='deleted'?<button className="secondary" name="action" value="restore" disabled={pending}>Restore</button>:confirm?<><button name="action" value="delete" disabled={pending}>Confirm delete</button><button type="button" onClick={()=>setConfirm(false)}>Cancel</button></>:<button type="button" className="textButton" onClick={()=>setConfirm(true)}>Delete…</button>}
 </form>{state.error&&<p role="alert" className="timeWarning">{state.error}</p>}</div>;
}
function ExpenseDetails({ entry }: { entry: Entry }) {
 return (
  <dl className="adminSubmissionDetails">
   <dt>Amount</dt><dd>${entry.amount?.toFixed(2) ?? '—'}</dd>
   <dt>Expense category</dt><dd>{entry.expenseCategory ? EXPENSE_CATEGORIES[entry.expenseCategory] : 'Not recorded'}</dd>
   {entry.project && <><dt>Project or account</dt><dd>{entry.project}</dd></>}
   <dt>Purchased from / Store</dt><dd>{entry.merchant || 'Not provided'}</dd>
   <dt>Company charge account</dt><dd>{entry.companyCharge ? 'Yes · Bill needs to be entered' : 'No'}</dd>
   <dt>Reimbursement requested</dt><dd>{entry.reimbursement ? 'Yes' : 'No'}</dd>
   <dt>Details</dt><dd>{entry.note || 'Not provided'}</dd>
   <dt>Receipt</dt><dd>{entry.fileKey ? (
    <a href={`/api/receipt?id=${entry.id}`}>{entry.fileName ? `View receipt (${entry.fileName})` : 'View receipt'}</a>
   ) : 'Not attached'}</dd>
  </dl>
 );
}

function PtoDetails({ entry }: { entry: Entry }) {
 const hourly = entry.ptoMode === 'hourly';
 const spansDates = entry.endDate && entry.endDate !== entry.date;
 return (
  <dl className="adminSubmissionDetails">
   <dt>Request type</dt><dd>{hourly ? 'Part of a day' : 'Full day(s)'}</dd>
   <dt>{spansDates ? 'Requested dates' : 'Requested date'}</dt>
   <dd>{spansDates ? `${entry.date} – ${entry.endDate}` : entry.date}</dd>
   {hourly && <>
    <dt>From</dt><dd>{formatPtoTime(entry.startTime) || 'Not recorded'}</dd>
    <dt>To</dt><dd>{formatPtoTime(entry.endTime) || 'Not recorded'}</dd>
    <dt>Requested hours</dt><dd>{entry.hours?.toFixed(2) ?? 'Not recorded'}</dd>
   </>}
   <dt>Employee note</dt><dd>{entry.note || 'Not provided'}</dd>
   {entry.denialReason && <><dt>Reason for denial</dt><dd>{entry.denialReason}</dd></>}
  </dl>
 );
}

export default function AdminSubmissions({groups}:{groups:Group[]}){
 const [tab,setTab]=useState('submitted');const [employee,setEmployee]=useState('all');
 const employees=Array.from(new Set(groups.map(g=>g.employee))).sort();const filtered=groups.filter(g=>g.status===tab&&(employee==='all'||g.employee===employee));
 return <section className="panel adminPanel"><h2>Submissions</h2><div className="entryFormActions">{[['submitted','Pending review'],['archived','Employee archives'],['deleted','Deleted records'],['declined','Denied PTO']].map(([value,label])=><button type="button" key={value} className={tab===value?'primary':'secondary'} onClick={()=>setTab(value)}>{label} ({groups.filter(g=>g.status===value).length})</button>)}</div>
 <label>Employee <select value={employee} onChange={e=>setEmployee(e.target.value)}><option value="all">All employees</option>{employees.map(name=><option key={name}>{name}</option>)}</select></label>
 {filtered.map(g=><div className="adminEntry" key={g.key}><div className="adminRow"><div><strong>{g.employee} · {g.kind==='time'?'Daily timesheet':g.kind==='pto'?'Time off':g.kind}</strong><small>{g.kind==='pto' ? g.status : `${g.date} · ${g.status}`}</small></div></div>
 {g.kind==='time'?<><div>{g.rows.map(r=><p key={r.id}>{r.project||'Unassigned'} · {timeTaskLabel(r.taskType,r.note,'Task not specified')} · {r.hours||0} hours · {r.billingType||'Unmarked'}</p>)}</div><strong>Total: {g.rows.reduce((s,r)=>s+(r.hours||0),0).toFixed(2)} hours</strong></>:g.rows.map(r=>r.kind==='expense'
  ? <ExpenseDetails key={r.id} entry={r}/>
  : r.kind==='pto' ? <PtoDetails key={r.id} entry={r}/> : <p key={r.id}>{r.note||r.kind}</p>)}
 {g.kind==='pto'&&g.status==='submitted'?<PtoDecision id={g.rows[0].id}/>:<Controls ids={g.rows.map(r=>r.id)} status={g.status} kind={g.kind}/>}
 </div>)}{!filtered.length&&<p className="empty">No records in this section.</p>}</section>;
}
