export const EXPENSE_CATEGORIES = {
  company: 'Company',
  personal: 'Personal',
  project: 'Project',
} as const;

export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

export function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return typeof value === 'string' && Object.hasOwn(EXPENSE_CATEGORIES, value);
}
