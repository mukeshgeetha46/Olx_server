import { z } from 'zod';

const name = z.string().trim().min(1, 'Enter your name.').max(100, 'Use 100 characters or fewer for your name.');
const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(320));
const password = z.string().refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Use a password with at most 72 UTF-8 bytes.');
const phone = z.string().trim().max(32, 'Use 32 characters or fewer for your phone number.')
  .transform((value) => value || null).nullable().optional();

export const registerBody = z.strictObject({
  name,
  email,
  phone,
  password: password.min(8, 'Use at least 8 characters for your password.'),
});

export const loginBody = z.strictObject({ email, password: password.min(1, 'Enter your password.') });

export const profileBody = z.strictObject({
  name: name.optional(),
  phone,
});

const currentPassword = password.min(1, 'Enter your current password.');
export const passwordChangeBody = z.strictObject({
  currentPassword,
  newPassword: password.min(10, 'Use at least 10 characters.')
    .refine((value) => /\p{L}/u.test(value) && /\p{N}/u.test(value), 'Use at least one letter and one number.'),
});
export const notificationBody = z.strictObject({ chatNotifications: z.boolean() });
export const removeAccountBody = z.strictObject({ currentPassword });
