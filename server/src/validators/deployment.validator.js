import { z } from 'zod';
import {
  DEPLOYMENT_ENVIRONMENTS,
  DEPLOYMENT_STATUSES,
} from '../models/Deployment.js';

export const createDeploymentSchema = z.object({
  repositoryId: z.string().trim().min(1, 'repositoryId is required'),
  version: z.string().trim().min(1, 'Version or deployment label is required').max(120),
  commitSha: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{7,40}$/, 'commitSha must be a 7–40 character hex SHA'),
  ref: z.string().trim().min(1, 'Branch or Git ref is required').max(200),
  environment: z.enum(DEPLOYMENT_ENVIRONMENTS),
  status: z.enum(DEPLOYMENT_STATUSES).default('successful'),
  notes: z.string().trim().max(2000).optional().default(''),
  deployedAt: z.coerce.date().optional(),
});

export const updateDeploymentSchema = z
  .object({
    version: z.string().trim().min(1).max(120).optional(),
    commitSha: z
      .string()
      .trim()
      .regex(/^[a-fA-F0-9]{7,40}$/, 'commitSha must be a 7–40 character hex SHA')
      .optional(),
    ref: z.string().trim().min(1).max(200).optional(),
    environment: z.enum(DEPLOYMENT_ENVIRONMENTS).optional(),
    status: z.enum(DEPLOYMENT_STATUSES).optional(),
    notes: z.string().trim().max(2000).optional(),
    deployedAt: z.coerce.date().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided to update',
  });
