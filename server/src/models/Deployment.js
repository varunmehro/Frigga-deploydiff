import mongoose from 'mongoose';

export const DEPLOYMENT_ENVIRONMENTS = ['development', 'staging', 'production'];
export const DEPLOYMENT_STATUSES = ['pending', 'successful', 'failed', 'cancelled'];
export const DEPLOYMENT_SOURCES = ['github', 'manual'];

const deploymentSchema = new mongoose.Schema(
  {
    repositoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repository',
      required: true,
    },
    version: {
      type: String,
      required: true,
      trim: true,
    },
    commitSha: {
      type: String,
      required: true,
      trim: true,
    },
    ref: {
      type: String,
      required: true,
      trim: true,
    },
    environment: {
      type: String,
      enum: DEPLOYMENT_ENVIRONMENTS,
      required: true,
    },
    status: {
      type: String,
      enum: DEPLOYMENT_STATUSES,
      required: true,
    },
    source: {
      type: String,
      enum: DEPLOYMENT_SOURCES,
      required: true,
    },
    githubDeploymentId: {
      type: Number,
      default: undefined,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    deployedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

deploymentSchema.index({ repositoryId: 1, environment: 1, deployedAt: -1 });
deploymentSchema.index({ deployedAt: -1, createdAt: -1 });
deploymentSchema.index(
  { repositoryId: 1, githubDeploymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { githubDeploymentId: { $type: 'number' } },
  }
);

export const Deployment = mongoose.model('Deployment', deploymentSchema);
