import { Request, Response } from 'express';
import { prisma } from '../../../config/db';

export const createPermission = async (req: Request, res: Response) => {
  const { resource, action } = req.body;
  if (!resource || !action){
    res.status(400).json({ error: 'resource & action required' });
    return
  } 
  try {
    const p = await prisma.permission.create({ data: { resource, action }});
    res.json(p);
  } catch (err) {
    res.status(400).json({ error: 'Permission exists or invalid' });
  }
};

export const listPermissions = async (_: Request, res: Response) => {
  const perms = await prisma.permission.findMany();
  res.json(perms);
};

export const deletePermission = async (req: Request, res: Response) => {
  const { permissionId } = req.params;
  try {
    await prisma.permission.delete({ where: { id: permissionId }});
    res.json({ success: true });
  } catch {
    res.status(400).json({ error: 'Could not delete' });
  }
};

export const assignPermissionsToRole = async (req: Request, res: Response) => {
  const { roleId, permissionIds } = req.body;
  if (!roleId || !Array.isArray(permissionIds)) {
    res.status(400).json({ error: 'roleId & permissionIds[] required' });
    return
  } 
  try {
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId } }),
      prisma.rolePermission.createMany({
        data: permissionIds.map((pId: string) => ({ roleId, permissionId: pId })),
        skipDuplicates: true
      } as any)
    ]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Error assigning permissions' });
  }
};
