// Admin category CRUD. Same pattern as products: auth + role + audit.
import { Prisma } from '@prisma/client';
import { CreateCategorySchema, UpdateCategorySchema } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { audit } from '../../auth/audit.js';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { prisma } from '../../db.js';

export async function adminCategoryRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);
  app.addHook('preHandler', requireRole('ADMIN'));

  app.post('/admin/categories', async (req, reply) => {
    const parsed = CreateCategorySchema.safeParse(req.body);
    if (!parsed.success)
      return reply.code(400).send({ error: 'Invalid input', details: parsed.error.flatten() });
    try {
      const created = await prisma.category.create({ data: parsed.data });
      await audit({
        req,
        action: 'CATEGORY_CREATED',
        entity: 'Category',
        entityId: created.id,
        after: created,
      });
      return reply.code(201).send(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return reply.code(409).send({ error: 'Slug or name already in use' });
      }
      throw err;
    }
  });

  app.patch<{ Params: { id: string } }>('/admin/categories/:id', async (req, reply) => {
    const parsed = UpdateCategorySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });
    const before = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!before) return reply.code(404).send({ error: 'Not found' });
    try {
      const updated = await prisma.category.update({
        where: { id: req.params.id },
        data: parsed.data,
      });
      await audit({
        req,
        action: 'CATEGORY_UPDATED',
        entity: 'Category',
        entityId: updated.id,
        before,
        after: updated,
      });
      return reply.send(updated);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return reply.code(409).send({ error: 'Slug or name already in use' });
      }
      throw err;
    }
  });

  // Hard delete: only allowed when no products reference it.
  app.delete<{ Params: { id: string } }>('/admin/categories/:id', async (req, reply) => {
    const inUse = await prisma.product.count({ where: { categoryId: req.params.id } });
    if (inUse > 0) {
      return reply.code(409).send({ error: `Category in use by ${inUse} product(s)` });
    }
    const before = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!before) return reply.code(404).send({ error: 'Not found' });
    await prisma.category.delete({ where: { id: req.params.id } });
    await audit({
      req,
      action: 'CATEGORY_DELETED',
      entity: 'Category',
      entityId: before.id,
      before,
    });
    return reply.send({ message: 'Deleted' });
  });
}
