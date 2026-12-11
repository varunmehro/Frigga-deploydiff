import { z } from 'zod';

export const analyzeComparisonSchema = z.object({
  repositoryId: z.string().trim().min(1, 'repositoryId is required'),
  baseDeploymentId: z.string().trim().min(1, 'baseDeploymentId is required'),
  targetDeploymentId: z.string().trim().min(1, 'targetDeploymentId is required'),
});
