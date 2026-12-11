import mongoose from 'mongoose';

const repositorySchema = new mongoose.Schema(
  {
    owner: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    githubUrl: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    language: {
      type: String,
      default: 'Unknown',
    },
    defaultBranch: {
      type: String,
      default: 'main',
    },
    githubId: {
      type: Number,
      required: true,
    },
    lastSyncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

repositorySchema.index({ fullName: 1 }, { unique: true });
repositorySchema.index({ githubId: 1 }, { unique: true });

export const Repository = mongoose.model('Repository', repositorySchema);
