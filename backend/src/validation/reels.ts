import { z } from 'zod';

export const reelIdParamsSchema = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid reel ID') });
export const reelListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  page: z.coerce.number().int().min(1).default(1),
}).strict();
export const endorsementBodySchema = z.object({ voterHash: z.string().regex(/^[a-f\d]{64}$/i) }).strict();
