import express, { RequestHandler } from 'express';
import {
  jobRoleController,
  jobTypeController,
  countryController,
  projectController,
  employmentTypeController,
  workingConditionController,
  skillLevelController,
  skillController,
  qualificationController,
} from '../controllers/jobMetaController';
import { verifyToken } from '../middleware/authMiddleware';

const router = express.Router();

interface CRUDController {
  create: RequestHandler;
  getAll: RequestHandler;
  update: RequestHandler;
  delete: RequestHandler;
}

const defineRoutes = (base: string, controller: CRUDController) => {
  router.post(`/${base}`, verifyToken, controller.create);
  router.get(`/${base}`, verifyToken, controller.getAll);
  router.put(`/${base}/:id`, verifyToken, controller.update);
  router.delete(`/${base}/:id`, verifyToken, controller.delete);
};

defineRoutes('job-roles', jobRoleController);
defineRoutes('job-types', jobTypeController);
defineRoutes('countries', countryController);
defineRoutes('projects', projectController);
defineRoutes('employment-types', employmentTypeController);
defineRoutes('working-conditions', workingConditionController);
defineRoutes('skill-levels', skillLevelController);
defineRoutes('skills', skillController);
defineRoutes('qualifications', qualificationController);

export default router;
