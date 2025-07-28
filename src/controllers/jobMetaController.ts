import { Request, Response } from 'express';
import { prisma } from '../config/db';
import { successResponse, errorResponse } from '../utils/response';

// Generic CRUD factory
const createMetaHandlers = (modelName: keyof typeof prisma) => {
  return {
    create: async (req: Request, res: Response) => {
      try {
        const entry = await prisma[modelName].create({ data: req.body });
        successResponse(res, entry, {}, `${String(modelName)} created`);
      } catch (error) {
        errorResponse(res, {}, error, `Failed to create ${String(modelName)}`);
      }
    },
    getAll: async (_req: Request, res: Response) => {
      try {
        const all = await prisma[modelName].findMany();
        successResponse(res, all);
      } catch (error) {
        errorResponse(res, {}, error);
      }
    },
    update: async (req: Request, res: Response) => {
      const { id } = req.params;
      try {
        const updated = await prisma[modelName].update({
          where: { id: Number(id) },
          data: req.body,
        });
        successResponse(res, updated, {}, `${String(modelName)} updated`);
      } catch (error) {
        errorResponse(res, {}, error, `Failed to update ${String(modelName)}`);
      }
    },
    delete: async (req: Request, res: Response) => {
      const { id } = req.params;
      try {
        await prisma[modelName].delete({ where: { id: Number(id) } });
        successResponse(res, {}, {}, `${String(modelName)} deleted`);
      } catch (error) {
        errorResponse(res, {}, error, `Failed to delete ${String(modelName)}`);
      }
    },
  };
};

export const jobRoleController = createMetaHandlers('jobRole');
export const jobTypeController = createMetaHandlers('jobType');
export const countryController = createMetaHandlers('country');
export const projectController = createMetaHandlers('project');
export const employmentTypeController = createMetaHandlers('employmentType');
export const workingConditionController = createMetaHandlers('workingCondition');
export const skillLevelController = createMetaHandlers('skillLevel');
export const skillController = createMetaHandlers('skill');
export const qualificationController = createMetaHandlers('qualification');
