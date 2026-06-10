// Admin product CRUD. Every endpoint requires ADMIN role + audit-logs the action.
//
// Notes:
//   - Soft delete: DELETE just flips isActive=false. Hard delete would break
//     historical orders that reference this product.
//   - Slug uniqueness: enforced by the DB unique index. We catch the Prisma
//     P2002 error and return a friendly 409.
//   - List endpoint shows ALL products (active + inactive); the public route
//     only shows active ones.
import { Prisma } from '@prisma/client';
import { CreateProductSchema, UpdateProductSchema } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { audit } from '../../auth/audit.js';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { prisma } from '../../db.js';

export async function adminProductRoutes(app: FastifyInstance) {
  // Apply auth to every route in this plugin.
  app.addHook('preHandler', requireAuth);
  app.addHook('preHandler', requireRole('ADMIN'));

  // ---- list (admin sees inactive products too) -----------------------------
  app.get('/admin/products', async (req, reply) => {
    void req;
    const products = await prisma.product.findMany({
      orderBy: { updatedAt: 'desc' },
      include: {
        category: { select: { id: true, slug: true, name: true } },
        images: { orderBy: { position: 'asc' }, take: 1 },
        _count: { select: { images: true } },
      },
    });
    return reply.send({
      items: products.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        priceCents: p.priceCents,
        currency: p.currency,
        stock: p.stock,
        isActive: p.isActive,
        category: p.category,
        imageUrl: p.images[0]?.url ?? null,
        imageCount: p._count.images,
        updatedAt: p.updatedAt.toISOString(),
      })),
    });
  });

  // ---- create --------------------------------------------------------------
  app.post('/admin/products', async (req, reply) => {
    const parsed = CreateProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid input', details: parsed.error.flatten() });
    }
    try {
      const created = await prisma.product.create({ data: parsed.data });
      await audit({
        req,
        action: 'PRODUCT_CREATED',
        entity: 'Product',
        entityId: created.id,
        after: created,
      });
      return reply.code(201).send(created);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return reply.code(409).send({ error: 'Slug already in use' });
      }
      throw err;
    }
  });

  // ---- get by id (for edit form) ------------------------------------------
  app.get<{ Params: { id: string } }>('/admin/products/:id', async (req, reply) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: {
        category: true,
        images: { orderBy: { position: 'asc' } },
      },
    });
    if (!product) return reply.code(404).send({ error: 'Not found' });
    return reply.send(product);
  });

  // ---- update --------------------------------------------------------------
  app.patch<{ Params: { id: string } }>('/admin/products/:id', async (req, reply) => {
    const parsed = UpdateProductSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid input', details: parsed.error.flatten() });
    }
    const before = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!before) return reply.code(404).send({ error: 'Not found' });

    try {
      const updated = await prisma.product.update({
        where: { id: req.params.id },
        data: parsed.data,
      });
      await audit({
        req,
        action: 'PRODUCT_UPDATED',
        entity: 'Product',
        entityId: updated.id,
        before,
        after: updated,
      });
      return reply.send(updated);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return reply.code(409).send({ error: 'Slug already in use' });
      }
      throw err;
    }
  });

  // ---- soft delete (deactivate) -------------------------------------------
  app.delete<{ Params: { id: string } }>('/admin/products/:id', async (req, reply) => {
    const before = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!before) return reply.code(404).send({ error: 'Not found' });

    const updated = await prisma.product.update({
      where: { id: req.params.id },
      data: { isActive: false },
    });
    await audit({
      req,
      action: 'PRODUCT_DEACTIVATED',
      entity: 'Product',
      entityId: updated.id,
      before,
      after: updated,
    });
    return reply.send({ message: 'Deactivated' });
  });

  // ---- delete a product image ---------------------------------------------
  app.delete<{ Params: { id: string } }>('/admin/product-images/:id', async (req, reply) => {
    const img = await prisma.productImage.findUnique({ where: { id: req.params.id } });
    if (!img) return reply.code(404).send({ error: 'Not found' });
    await prisma.productImage.delete({ where: { id: req.params.id } });
    await audit({
      req,
      action: 'IMAGE_DELETED',
      entity: 'ProductImage',
      entityId: img.id,
      before: img,
    });
    // We deliberately don't delete the underlying S3 object — kept for audit.
    // A nightly cleanup job would prune orphans. (Phase 7+ task.)
    return reply.send({ message: 'Deleted' });
  });
}
