import { Router } from 'express';
import { createDeploymentController } from '../controllers/deployment.controller.js';
import { createRepositoryController } from '../controllers/repository.controller.js';
import { githubService } from '../services/github.service.js';

export function createRepositoryRouter(gh = githubService) {
  const router = Router();
  const controller = createRepositoryController(gh);
  const deploymentController = createDeploymentController(gh);

  router.post('/', controller.create);
  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.delete('/:id', controller.remove);
  router.post('/:id/sync', controller.sync);
  router.get('/:id/commits', controller.listCommits);
  router.get('/:id/branches', controller.listBranches);
  router.post('/:id/deployments/sync', deploymentController.syncForRepository);

  return router;
}

export default createRepositoryRouter();
