import { z } from 'zod';
import { entityId } from './ads.js';

export const adStatuses = ['pending', 'active', 'sold', 'rejected'];
export const adminAdsQuery = z.strictObject({ status: z.enum(['all', ...adStatuses]).default('pending') });
export const adminUsersQuery = z.strictObject({ q: z.string().trim().max(320).optional() });

export const moderationBody = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('active') }),
  z.strictObject({
    status: z.literal('rejected'),
    reason: z.string().trim().min(1, 'Enter a rejection reason.').max(500, 'Use 500 characters or fewer.'),
  }),
]);

export const blockBody = z.strictObject({ isBlocked: z.boolean() });
const categoryFields = {
  name: z.string().trim().min(1, 'Enter a category name.').max(100, 'Use 100 characters or fewer.'),
  parentId: entityId.nullable(),
};
export const categoryBody = z.strictObject({ ...categoryFields, parentId: categoryFields.parentId.default(null) });
export const updateCategoryBody = z.strictObject(categoryFields).partial()
  .refine((fields) => Object.keys(fields).length > 0, 'Provide a category update.');
export const reportStatusBody = z.strictObject({ status: z.enum(['resolved', 'dismissed']) });
