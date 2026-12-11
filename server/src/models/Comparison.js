import mongoose from 'mongoose';

const changedFileSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    previousFilename: { type: String, default: null },
    status: { type: String, required: true },
    additions: { type: Number, default: 0 },
    deletions: { type: Number, default: 0 },
    changes: { type: Number, default: 0 },
    patch: { type: String, default: null },
    isPatchTruncated: { type: Boolean, default: false },
  },
  { _id: false }
);

const dependencyChangeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    section: { type: String, default: 'dependencies' },
    baseVersion: { type: String, default: null },
    targetVersion: { type: String, default: null },
    changeType: {
      type: String,
      enum: [
        'added',
        'removed',
        'major_upgrade',
        'minor_upgrade',
        'patch_upgrade',
        'downgrade',
        'changed',
      ],
      required: true,
    },
    isRangeOnly: { type: Boolean, default: true },
  },
  { _id: false }
);

const riskReasonSchema = new mongoose.Schema(
  {
    ruleId: { type: String, required: true },
    title: { type: String, required: true },
    reason: { type: String, required: true },
    points: { type: Number, required: true },
    affectedFiles: { type: [String], default: [] },
    recommendation: { type: String, required: true },
  },
  { _id: false }
);

const commitSummarySchema = new mongoose.Schema(
  {
    sha: { type: String, required: true },
    message: { type: String, default: '' },
    authorName: { type: String, default: 'Unknown' },
    date: { type: String, default: null },
    url: { type: String, default: null },
  },
  { _id: false }
);

const rollbackCandidateSchema = new mongoose.Schema(
  {
    deploymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Deployment' },
    version: { type: String, required: true },
    commitSha: { type: String, required: true },
    ref: { type: String, required: true },
    environment: { type: String, required: true },
    deployedAt: { type: Date },
    githubCommitUrl: { type: String, default: null },
    reason: { type: String, required: true },
    label: { type: String, required: true },
  },
  { _id: false }
);

const comparisonSchema = new mongoose.Schema(
  {
    repositoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Repository',
      required: true,
    },
    baseDeploymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deployment',
      required: true,
    },
    targetDeploymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deployment',
      required: true,
    },
    baseCommitSha: { type: String, required: true },
    targetCommitSha: { type: String, required: true },
    summary: {
      totalCommits: { type: Number, default: 0 },
      changedFilesCount: { type: Number, default: 0 },
      totalAdditions: { type: Number, default: 0 },
      totalDeletions: { type: Number, default: 0 },
      addedFiles: { type: Number, default: 0 },
      modifiedFiles: { type: Number, default: 0 },
      deletedFiles: { type: Number, default: 0 },
      renamedFiles: { type: Number, default: 0 },
      compareStatus: { type: String, default: 'ahead' },
      dependencyWarnings: { type: [String], default: [] },
      disclaimer: { type: String, default: '' },
    },
    commits: { type: [commitSummarySchema], default: [] },
    changedFiles: { type: [changedFileSchema], default: [] },
    dependencyChanges: { type: [dependencyChangeSchema], default: [] },
    riskScore: { type: Number, required: true, min: 0, max: 100 },
    riskLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      required: true,
    },
    riskReasons: { type: [riskReasonSchema], default: [] },
    rollbackCandidate: { type: rollbackCandidateSchema, default: null },
    isIncomplete: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

comparisonSchema.index({ repositoryId: 1, createdAt: -1 });
comparisonSchema.index({ riskLevel: 1, createdAt: -1 });
comparisonSchema.index({ createdAt: -1 });

export const Comparison = mongoose.model('Comparison', comparisonSchema);
