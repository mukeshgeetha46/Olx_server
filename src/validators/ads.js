import { z } from 'zod';

export const entityId = z.union([z.number(), z.string().regex(/^\d+$/)])
  .transform(Number).pipe(z.int().positive().max(4294967295));

const price = z.union([z.string(), z.number()]).transform((value) => String(value).trim())
  .pipe(z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/, 'Enter a non-negative price with up to two decimal places.'));

const adFields = {
  title: z.string().trim().min(1, 'Enter a title.').max(150),
  description: z.string().trim().min(1, 'Enter a description.').max(12000),
  price,
  categoryId: entityId,
  location: z.string().trim().min(1, 'Enter a location.').max(150),
};

export const createAdBody = z.strictObject({
  ...adFields,
  locationToken: z.string().max(2048).optional(),
});
export const markSoldBody = z.strictObject({ buyerId: entityId.nullable().optional() });

export const reportBody = z.strictObject({
  reason: z.string().trim().min(1, 'Enter a reason for your report.').max(500, 'Keep the reason to 500 characters or fewer.'),
});

export const updateAdBody = createAdBody.partial().extend({
  keepImageIds: z.preprocess((value) => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch { return value; }
  }, z.array(entityId).max(5).refine((ids) => new Set(ids).size === ids.length, 'Image IDs must be unique.')).optional(),
});

export const adQuery = z.strictObject({
  q: z.string().trim().max(150).optional(),
  categoryId: entityId.optional(),
  minPrice: price.optional(),
  maxPrice: price.optional(),
  location: z.string().trim().max(150).optional(),
  sort: z.enum(['newest', 'price-asc', 'price-desc']).default('newest'),
  page: entityId.default(1),
}).refine(({ minPrice, maxPrice }) => minPrice === undefined || maxPrice === undefined || Number(minPrice) <= Number(maxPrice), {
  message: 'Minimum price must be less than or equal to maximum price.',
});
