import { Router } from 'express';
import { createDeploymentController } from '../controllers/deployment.controller.js';
import { githubService } from '../services/github.service.js';

export function createDeploymentRouter(gh = githubService) {
  const router = Router();
  const controller = createDeploymentController(gh);

  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.getById);
  router.patch('/:id', controller.update);
  router.delete('/:id', controller.remove);

  return router;
}

export default createDeploymentRouter();
