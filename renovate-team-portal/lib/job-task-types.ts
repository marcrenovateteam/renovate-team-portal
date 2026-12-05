export const JOB_TASK_TYPES = [
  'Administrative', 'Appliance Install', 'Cleaning', 'Concrete', 'Deliveries',
  'Demolition', 'Dirt Work', 'Drywall', 'Exterior Carpentry', 'Finish Carpentry',
  'Flooring', 'Frame Carpentry', 'General Carpentry', 'Hardware Install',
  'Insulation', 'Landscaping', 'Masonry', 'Other', 'Painting', 'Roofing', 'Shop',
  'Tile', 'Utilities',
] as const;

export const WORK_DESCRIPTION_LIMIT = 500;

export function needsBillingChoice(task: string) {
  return task === 'Deliveries' || task === 'Other';
}

export function billingForTask(task: string, selected?: unknown): 'billable' | 'non-billable' | null {
  if (!task) return null;
  if (needsBillingChoice(task)) {
    return selected === 'billable' || selected === 'non-billable' ? selected : null;
  }
  return task === 'Administrative' || task === 'Shop' ? 'non-billable' : 'billable';
}

export function timeTaskLabel(task: string | null, note: string | null, fallback: string) {
  if (task === 'Other' && note) return `Other · ${note}`;
  return task || note || fallback;
}
