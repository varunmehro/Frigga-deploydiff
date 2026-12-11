import mongoose from 'mongoose';
import { AppError } from './AppError.js';

export function validateObjectId(id, label = 'Resource') {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label} ID format`, 400, 'INVALID_ID');
  }
}
