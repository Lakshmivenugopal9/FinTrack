import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('password'),
  emailVerified: boolean('email_verified').notNull().default(false),
  displayName: text('display_name').notNull().default(''),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  termsAcceptedAt: timestamp('terms_accepted_at'),
  privacyAcceptedAt: timestamp('privacy_accepted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authTokens = pgTable('auth_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'email_verify' | 'password_reset' | 'webauthn_challenge'
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passkeyCredentials = pgTable('passkey_credentials', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  credentialId: text('credential_id').notNull().unique(),
  publicKey: text('public_key').notNull(),
  deviceName: text('device_name').notNull().default('Device Passkey'),
  counter: integer('counter').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  baseCurrency: text('base_currency').notNull().default('INR'),
  preferredCurrency: text('preferred_currency').notNull().default('INR'),
  notifyLowBalance: boolean('notify_low_balance').notNull().default(true),
  notifyHighBalance: boolean('notify_high_balance').notNull().default(true),
  notifyBudgetNear: boolean('notify_budget_near').notNull().default(true),
  notifyBudgetExceeded: boolean('notify_budget_exceeded').notNull().default(true),
  notifyUpcomingPayments: boolean('notify_upcoming_payments').notNull().default(true),
  notifyRecurring: boolean('notify_recurring').notNull().default(true),
  notifySavingsMilestones: boolean('notify_savings_milestones').notNull().default(true),
  notifySummaries: boolean('notify_summaries').notNull().default(true),
  biometricLockEnabled: boolean('biometric_lock_enabled').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const currencyRates = pgTable('currency_rates', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  symbol: text('symbol').notNull(),
  rateToInr: numeric('rate_to_inr', { precision: 18, scale: 6 }).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const accounts = pgTable('accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'wallet' | 'bank' | 'custom'
  currency: text('currency').notNull().default('INR'),
  initialBalance: numeric('initial_balance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  currentBalance: numeric('current_balance', { precision: 15, scale: 2 }).notNull().default('0.00'),
  description: text('description').notNull().default(''),
  lowBalanceAlert: numeric('low_balance_alert', { precision: 15, scale: 2 }),
  highBalanceAlert: numeric('high_balance_alert', { precision: 15, scale: 2 }),
  color: text('color').notNull().default('#0F172A'),
  isArchived: boolean('is_archived').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'income' | 'expense'
  color: text('color').notNull().default('#0F172A'),
  icon: text('icon').notNull().default('tag'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customLabels = pgTable('custom_labels', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#334155'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const recurringTransactions = pgTable('recurring_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'income' | 'expense'
  name: text('name').notNull(),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  accountId: integer('account_id')
    .references(() => accounts.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  categoryName: text('category_name').notNull(),
  paymentMethod: text('payment_method').notNull().default('Bank Transfer'),
  counterparty: text('counterparty').notNull().default(''),
  frequency: text('frequency').notNull(), // 'daily' | 'weekly' | 'monthly' | 'yearly'
  fixedDay: integer('fixed_day'),
  nextRunDate: text('next_run_date').notNull(),
  notes: text('notes').notNull().default(''),
  color: text('color').notNull().default('#0F172A'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const transfers = pgTable('transfers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  fromAccountId: integer('from_account_id')
    .references(() => accounts.id, { onDelete: 'cascade' })
    .notNull(),
  toAccountId: integer('to_account_id')
    .references(() => accounts.id, { onDelete: 'cascade' })
    .notNull(),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  convertedAmount: numeric('converted_amount', { precision: 15, scale: 2 }).notNull(),
  date: text('date').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const plannedPayments = pgTable('planned_payments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  categoryName: text('category_name').notNull(),
  dueDate: text('due_date').notNull(),
  accountId: integer('account_id')
    .references(() => accounts.id, { onDelete: 'cascade' })
    .notNull(),
  notes: text('notes').notNull().default(''),
  reminderEnabled: boolean('reminder_enabled').notNull().default(true),
  reminderDaysBefore: integer('reminder_days_before').notNull().default(3),
  status: text('status').notNull().default('pending'), // 'pending' | 'paid' | 'cancelled'
  paidAt: timestamp('paid_at'),
  expenseTransactionId: integer('expense_transaction_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savingsGoals = pgTable('savings_goals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  purpose: text('purpose').notNull().default(''),
  targetAmount: numeric('target_amount', { precision: 15, scale: 2 }).notNull(),
  initialAmount: numeric('initial_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  currentAmount: numeric('current_amount', { precision: 15, scale: 2 }).notNull().default('0.00'),
  currency: text('currency').notNull().default('INR'),
  targetDate: text('target_date').notNull(),
  icon: text('icon').notNull().default('target'),
  color: text('color').notNull().default('#16A34A'),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('active'), // 'active' | 'completed'
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savingsContributions = pgTable('savings_contributions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  goalId: integer('goal_id')
    .references(() => savingsGoals.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: integer('account_id')
    .references(() => accounts.id, { onDelete: 'cascade' })
    .notNull(),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  convertedAmount: numeric('converted_amount', { precision: 15, scale: 2 }).notNull(),
  date: text('date').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  accountId: integer('account_id')
    .references(() => accounts.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'income' | 'expense' | 'transfer_out' | 'transfer_in' | 'adjustment' | 'savings_contribution'
  name: text('name').notNull(),
  categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
  categoryName: text('category_name').notNull().default('General'),
  amount: numeric('amount', { precision: 15, scale: 2 }).notNull(),
  signedDelta: numeric('signed_delta', { precision: 15, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  counterparty: text('counterparty').notNull().default(''),
  date: text('date').notNull(),
  notes: text('notes').notNull().default(''),
  color: text('color').notNull().default('#0F172A'),
  isRecurring: boolean('is_recurring').notNull().default(false),
  recurringId: integer('recurring_id').references(() => recurringTransactions.id, { onDelete: 'set null' }),
  transferId: integer('transfer_id').references(() => transfers.id, { onDelete: 'cascade' }),
  plannedPaymentId: integer('planned_payment_id').references(() => plannedPayments.id, { onDelete: 'set null' }),
  savingsContributionId: integer('savings_contribution_id').references(() => savingsContributions.id, {
    onDelete: 'cascade',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const transactionLabels = pgTable(
  'transaction_labels',
  {
    id: serial('id').primaryKey(),
    transactionId: integer('transaction_id')
      .references(() => transactions.id, { onDelete: 'cascade' })
      .notNull(),
    labelId: integer('label_id')
      .references(() => customLabels.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('tx_label_unique_idx').on(table.transactionId, table.labelId)],
);

export const budgets = pgTable('budgets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  periodType: text('period_type').notNull(), // 'weekly' | 'monthly' | 'custom'
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  limitAmount: numeric('limit_amount', { precision: 15, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  color: text('color').notNull().default('#0F172A'),
  notes: text('notes').notNull().default(''),
  alertThresholdPct: integer('alert_threshold_pct').notNull().default(80),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetCategories = pgTable(
  'budget_categories',
  {
    id: serial('id').primaryKey(),
    budgetId: integer('budget_id')
      .references(() => budgets.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('budget_category_unique_idx').on(table.budgetId, table.categoryId)],
);

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  severity: text('severity').notNull().default('info'), // 'info' | 'success' | 'warning' | 'danger'
  entityType: text('entity_type'),
  entityId: integer('entity_id'),
  dedupKey: text('dedup_key'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const literacyProgress = pgTable(
  'literacy_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lessonSlug: text('lesson_slug').notNull(),
    completed: boolean('completed').notNull().default(true),
    quizScore: integer('quiz_score'),
    completedAt: timestamp('completed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('literacy_user_lesson_idx').on(table.userId, table.lessonSlug)],
);

export const usersRelations = relations(users, ({ one, many }) => ({
  preferences: one(userPreferences, { fields: [users.id], references: [userPreferences.userId] }),
  accounts: many(accounts),
  categories: many(categories),
  transactions: many(transactions),
  budgets: many(budgets),
  savingsGoals: many(savingsGoals),
  plannedPayments: many(plannedPayments),
  transfers: many(transfers),
  notifications: many(notifications),
}));

export const accountsRelations = relations(accounts, ({ one, many }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
  transactions: many(transactions),
}));

export const budgetsRelations = relations(budgets, ({ one, many }) => ({
  user: one(users, { fields: [budgets.userId], references: [users.id] }),
  budgetCategories: many(budgetCategories),
}));

export const budgetCategoriesRelations = relations(budgetCategories, ({ one }) => ({
  budget: one(budgets, { fields: [budgetCategories.budgetId], references: [budgets.id] }),
  category: one(categories, { fields: [budgetCategories.categoryId], references: [categories.id] }),
}));
