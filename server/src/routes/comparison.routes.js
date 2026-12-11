import { Router } from 'express';
import { createComparisonController } from '../controllers/comparison.controller.js';
import { githubService } from '../services/github.service.js';

export function createComparisonRouter(gh = githubService) {
  const router = Router();
  const controller = createComparisonController(gh);

  router.post('/analyze', controller.analyze);
  router.post('/', controller.create);
  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.delete('/:id', controller.remove);

  return router;
}

export default createComparisonRouter();
