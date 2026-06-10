// Category list. Public, cacheable, rarely changes.
//
// Returns a flat array; the web app builds a tree client-side using parentId.
// Keeping the API flat means we don't need a separate "tree" endpoint and the
// caller can choose between flat and tree presentation.
import type { CategoryListResponse } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { prisma } from '../db.js';

export async function categoryRoutes(app: FastifyInstance) {
  app.get('/categories', async (_req, reply) => {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, slug: true, name: true, description: true, parentId: true },
    });
    const response: CategoryListResponse = { items: categories };
    // Categories change infrequently; longer TTL than product lists.
    void reply.header('Cache-Control', 'public, max-age=300, s-maxage=600');
    return reply.send(response);
  });
}
