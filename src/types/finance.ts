export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  authProvider: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface UserPreferences {
  id: number;
  userId: number;
  baseCurrency: string;
  preferredCurrency: string;
  notifyLowBalance: boolean;
  notifyHighBalance: boolean;
  notifyBudgetNear: boolean;
  notifyBudgetExceeded: boolean;
  notifyUpcomingPayments: boolean;
  notifyRecurring: boolean;
  notifySavingsMilestones: boolean;
  notifySummaries: boolean;
  biometricLockEnabled: boolean;
}

export interface CurrencyRate {
  id: number;
  code: string;
  name: string;
  symbol: string;
  rateToInr: string;
}

export interface PasskeyItem {
  id: number;
  credentialId: string;
  deviceName: string;
  createdAt: string;
}

export interface AccountItem {
  id: number;
  name: string;
  type: 'wallet' | 'bank' | 'custom';
  currency: string;
  initialBalance: number;
  currentBalance: number;
  convertedBalance?: number;
  description: string;
  lowBalanceAlert: number | null;
  highBalanceAlert: number | null;
  color: string;
  balanceHistory30d?: Array<{ date: string; balance: number }>;
  changePct30d?: number;
  totalIncome?: number;
  totalExpenses?: number;
  transactionCount?: number;
}

export interface CategoryItem {
  id: number;
  name: string;
  type: 'income' | 'expense';
  color: string;
  icon: string;
  isDefault: boolean;
}

export interface CustomLabelItem {
  id: number;
  name: string;
  color: string;
}

export interface TransactionItem {
  id: number;
  accountId: number;
  accountName?: string;
  type: 'income' | 'expense' | 'transfer_out' | 'transfer_in' | 'adjustment' | 'savings_contribution';
  name: string;
  categoryId: number | null;
  categoryName: string;
  amount: number;
  signedDelta: number;
  currency: string;
  paymentMethod: string;
  counterparty: string;
  date: string;
  notes: string;
  color: string;
  isRecurring: boolean;
  labels?: CustomLabelItem[];
}

export interface PlannedPaymentItem {
  id: number;
  name: string;
  amount: number;
  currency: string;
  categoryId: number | null;
  categoryName: string;
  dueDate: string;
  accountId: number;
  accountName?: string;
  notes: string;
  reminderEnabled: boolean;
  reminderDaysBefore: number;
  status: 'pending' | 'paid' | 'cancelled';
  paidAt: string | null;
  expenseTransactionId: number | null;
}

export interface TransferItem {
  id: number;
  fromAccountId: number;
  toAccountId: number;
  fromAccountName: string;
  fromAccountType: string;
  fromCurrency: string;
  toAccountName: string;
  toAccountType: string;
  toCurrency: string;
  amount: number;
  convertedAmount: number;
  date: string;
  notes: string;
}

export interface BudgetItem {
  id: number;
  name: string;
  periodType: 'weekly' | 'monthly' | 'custom';
  startDate: string;
  endDate: string;
  limitAmount: number;
  spentAmount: number;
  remainingAmount: number;
  percentage: number;
  status: 'on_track' | 'near_limit' | 'exceeded';
  currency: string;
  color: string;
  notes: string;
  alertThresholdPct: number;
  categories: CategoryItem[];
}

export interface SavingsContributionItem {
  id: number;
  goalId: number;
  accountId: number;
  accountName: string;
  accountCurrency: string;
  amount: number;
  convertedAmount: number;
  date: string;
  notes: string;
}

export interface SavingsGoalItem {
  id: number;
  name: string;
  purpose: string;
  targetAmount: number;
  initialAmount: number;
  currentAmount: number;
  remainingAmount: number;
  percentage: number;
  currency: string;
  targetDate: string;
  icon: string;
  color: string;
  notes: string;
  status: 'active' | 'completed';
  completedAt: string | null;
  contributions?: SavingsContributionItem[];
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface RecurringItem {
  id: number;
  type: 'income' | 'expense';
  name: string;
  amount: number;
  currency: string;
  accountId: number;
  categoryName: string;
  paymentMethod: string;
  counterparty: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  fixedDay: number | null;
  nextRunDate: string;
  isActive: boolean;
}

export type AppRoute =
  | 'dashboard'
  | 'accounts'
  | 'income'
  | 'expenses'
  | 'transfers'
  | 'planned'
  | 'budgets'
  | 'goals'
  | 'analytics'
  | 'literacy'
  | 'notifications'
  | 'settings';
