import { z } from 'zod';

export const createRepositorySchema = z.object({
  url: z
    .string({ required_error: 'GitHub repository URL is required' })
    .trim()
    .min(1, 'GitHub repository URL is required'),
});
