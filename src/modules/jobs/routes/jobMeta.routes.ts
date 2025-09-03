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
  streamController,
  benefitsPerksController,
  domainController,
  departmentController,
  seniorityLevelController,
} from '../controllers/jobMeta.controller';
import { verifyToken } from '../../../middleware/authMiddleware';

const router = express.Router();

interface CRUDController {
  create: RequestHandler;
  getAll: RequestHandler;
  update: RequestHandler;
  softDelete: RequestHandler;
  hardDelete: RequestHandler;
  restore: RequestHandler;
}

const defineRoutes = (base: string, controller: CRUDController) => {
  router.post(`/${base}`, verifyToken, controller.create);
  router.get(`/${base}`, verifyToken, controller.getAll);
  router.put(`/${base}/:id`, verifyToken, controller.update);
  router.delete(`/${base}/:id`, verifyToken, controller.softDelete);
  router.delete(`/${base}/:id/hard`, verifyToken, controller.hardDelete);
  router.patch(`/${base}/:id/restore`, verifyToken, controller.restore);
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
defineRoutes('streams', streamController);
defineRoutes('benefits-perks', benefitsPerksController);
defineRoutes('domains', domainController);
defineRoutes('departments', departmentController);
defineRoutes('seniority-levels', seniorityLevelController);

export default router;
