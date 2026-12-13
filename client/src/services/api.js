const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  constructor(message, code = 'API_ERROR', status = 500) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.success) {
    const message =
      payload?.error?.message ||
      `Request failed with status ${response.status}`;
    const code = payload?.error?.code || 'REQUEST_FAILED';
    throw new ApiError(message, code, response.status);
  }

  return payload.data;
}

function buildQueryString(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const healthApi = {
  check: () => apiRequest('/health'),
};

export const dashboardApi = {
  stats: (repositoryId) =>
    apiRequest(`/dashboard/stats${buildQueryString({ repositoryId })}`),
  activity: (repositoryId) =>
    apiRequest(`/dashboard/activity${buildQueryString({ repositoryId })}`),
};

export const repositoriesApi = {
  list: () => apiRequest('/repositories'),
  get: (id) => apiRequest(`/repositories/${id}`),
  create: (url) =>
    apiRequest('/repositories', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  sync: (id) =>
    apiRequest(`/repositories/${id}/sync`, {
      method: 'POST',
    }),
  remove: (id) =>
    apiRequest(`/repositories/${id}`, {
      method: 'DELETE',
    }),
  commits: (id, params) =>
    apiRequest(`/repositories/${id}/commits${buildQueryString(params)}`),
  branches: (id) => apiRequest(`/repositories/${id}/branches`),
};

export const deploymentsApi = {
  list: (params) => apiRequest(`/deployments${buildQueryString(params)}`),
  get: (id) => apiRequest(`/deployments/${id}`),
  create: (payload) =>
    apiRequest('/deployments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    apiRequest(`/deployments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (id) =>
    apiRequest(`/deployments/${id}`, {
      method: 'DELETE',
    }),
  syncFromGitHub: (repositoryId) =>
    apiRequest(`/repositories/${repositoryId}/deployments/sync`, {
      method: 'POST',
    }),
};

export const comparisonsApi = {
  analyze: (payload) =>
    apiRequest('/comparisons/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  save: (payload) =>
    apiRequest('/comparisons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  list: (params) => apiRequest(`/comparisons${buildQueryString(params)}`),
  get: (id) => apiRequest(`/comparisons/${id}`),
  remove: (id) =>
    apiRequest(`/comparisons/${id}`, {
      method: 'DELETE',
    }),
};
