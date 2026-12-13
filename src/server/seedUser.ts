import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { categories, currencyRates, userPreferences, users } from '../db/schema.ts';

export const DEFAULT_CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', rateToInr: '1.000000' },
  { code: 'USD', name: 'US Dollar', symbol: '$', rateToInr: '84.500000' },
  { code: 'EUR', name: 'Euro', symbol: '€', rateToInr: '89.200000' },
  { code: 'GBP', name: 'British Pound', symbol: '£', rateToInr: '107.400000' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', rateToInr: '23.010000' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', rateToInr: '62.800000' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', rateToInr: '0.550000' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', rateToInr: '59.700000' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', rateToInr: '54.100000' },
];

export const DEFAULT_CATEGORIES = [
  // Income
  { name: 'Salary', type: 'income', color: '#16A34A', icon: 'briefcase', isDefault: true },
  { name: 'Daily Wages', type: 'income', color: '#0D9488', icon: 'clock', isDefault: true },
  { name: 'Freelance Income', type: 'income', color: '#0284C7', icon: 'laptop', isDefault: true },
  { name: 'Business Income', type: 'income', color: '#0F172A', icon: 'building', isDefault: true },
  { name: 'Gifts & Windfalls', type: 'income', color: '#D97706', icon: 'gift', isDefault: true },
  { name: 'Dividends & Interest', type: 'income', color: '#15803D', icon: 'trending-up', isDefault: true },
  // Expense
  { name: 'Housing & Rent', type: 'expense', color: '#0F172A', icon: 'home', isDefault: true },
  { name: 'Groceries & Food', type: 'expense', color: '#16A34A', icon: 'shopping-bag', isDefault: true },
  { name: 'Utilities & Bills', type: 'expense', color: '#0284C7', icon: 'zap', isDefault: true },
  { name: 'Transportation', type: 'expense', color: '#475569', icon: 'car', isDefault: true },
  { name: 'Healthcare', type: 'expense', color: '#DC2626', icon: 'heart', isDefault: true },
  { name: 'Education & Learning', type: 'expense', color: '#1D4ED8', icon: 'book', isDefault: true },
  { name: 'Dining & Leisure', type: 'expense', color: '#D97706', icon: 'coffee', isDefault: true },
  { name: 'Shopping', type: 'expense', color: '#64748B', icon: 'shopping-cart', isDefault: true },
  { name: 'Debt Repayment', type: 'expense', color: '#991B1B', icon: 'credit-card', isDefault: true },
  { name: 'Insurance & Protection', type: 'expense', color: '#334155', icon: 'shield', isDefault: true },
];

let currencySeeded = false;

export async function ensureCurrencyRates(): Promise<void> {
  if (currencySeeded) return;
  try {
    const existing = await db.select().from(currencyRates);
    if (existing.length === 0) {
      await db
        .insert(currencyRates)
        .values(DEFAULT_CURRENCIES)
        .onConflictDoNothing();
    }
    currencySeeded = true;
  } catch (error) {
    console.error('Failed to ensure currency rates:', error);
  }
}

export async function ensureUserBootstrap(userId: number): Promise<void> {
  try {
    await ensureCurrencyRates();

    const prefs = await db
      .select({ id: userPreferences.id })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));

    if (prefs.length === 0) {
      await db
        .insert(userPreferences)
        .values({
          userId,
          baseCurrency: 'INR',
          preferredCurrency: 'INR',
        })
        .onConflictDoNothing();
    }

    const existingCats = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.userId, userId));

    if (existingCats.length === 0) {
      await db.insert(categories).values(
        DEFAULT_CATEGORIES.map((cat) => ({
          ...cat,
          userId,
        })),
      );
    }
  } catch (error) {
    console.error('Failed to bootstrap user defaults:', error);
    throw new Error('Failed to initialize user workspace.', { cause: error });
  }
}

export async function upsertGoogleUser(
  uid: string,
  email: string,
  displayName: string,
  options?: { authProvider?: string; emailVerified?: boolean },
) {
  const provider = options?.authProvider || 'google';
  const emailVerified = options?.emailVerified ?? provider === 'google';
  try {
    const existingByEmail = await db.select().from(users).where(eq(users.email, email));
    if (existingByEmail.length > 0 && existingByEmail[0].uid !== uid) {
      // Link Firebase login to existing email account
      const updated = await db
        .update(users)
        .set({
          uid,
          emailVerified: existingByEmail[0].emailVerified || emailVerified,
          displayName: existingByEmail[0].displayName || displayName || email.split('@')[0],
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      await ensureUserBootstrap(updated[0].id);
      return updated[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        authProvider: provider,
        emailVerified,
        displayName: displayName || email.split('@')[0],
        termsAcceptedAt: new Date(),
        privacyAcceptedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          emailVerified,
          updatedAt: new Date(),
        },
      })
      .returning();

    await ensureUserBootstrap(result[0].id);
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Authentication sync failed.', { cause: error });
  }
}
