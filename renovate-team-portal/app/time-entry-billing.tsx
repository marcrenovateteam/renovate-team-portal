import { billingForTask, needsBillingChoice } from '@/lib/job-task-types';

export default function TimeEntryBilling({
  task, value, onChange,
}: {
  task: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const billing = billingForTask(task, value);
  return (
    <div className="automaticBilling">
      <span className="timeBillingLabel">Billing</span>
      {needsBillingChoice(task) ? (
        <select required name="billingType" aria-label="Billing" value={value}
          onChange={event => onChange(event.target.value)}>
          <option value="" disabled>Select billing</option>
          <option value="billable">Billable</option>
          <option value="non-billable">Non-billable</option>
        </select>
      ) : (
        <span className={billing === 'non-billable' ? 'billing muted' : 'billing'}>
          {billing === 'non-billable' ? 'Non-billable' : billing === 'billable' ? 'Billable' : 'Select a task'}
        </span>
      )}
    </div>
  );
}
