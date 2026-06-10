// Image upload endpoints. Two steps:
//
//   1. Client asks for a presigned URL: POST /admin/uploads/presign
//      We generate a key, return uploadUrl + publicUrl + key.
//   2. Client uploads the file directly to S3, then tells us the URL:
//      POST /admin/product-images
//      We create the ProductImage row.
//
// Why split? See the long comment in src/aws/s3.ts presignUpload().
import { randomUUID } from 'node:crypto';

import { PresignUploadSchema, RegisterProductImageSchema } from '@shopping-app/shared';
import type { FastifyInstance } from 'fastify';

import { audit } from '../../auth/audit.js';
import { requireAuth, requireRole } from '../../auth/middleware.js';
import { presignUpload } from '../../aws/s3.js';
import { prisma } from '../../db.js';

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function adminUploadRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);
  app.addHook('preHandler', requireRole('ADMIN'));

  // ---- presign --------------------------------------------------------------
  app.post('/admin/uploads/presign', async (req, reply) => {
    const parsed = PresignUploadSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

    // Build a stable, collision-free key. Layout: products/<uuid>.<ext>
    // Putting all product images under one prefix makes lifecycle policies
    // (e.g. archive after 1 year) simple in Terraform.
    const ext = EXT_BY_TYPE[parsed.data.contentType];
    const key = `products/${randomUUID()}.${ext}`;

    const { uploadUrl, publicUrl } = await presignUpload({
      key,
      contentType: parsed.data.contentType,
    });
    return reply.send({ uploadUrl, publicUrl, key });
  });

  // ---- register an uploaded image with a product ---------------------------
  app.post('/admin/product-images', async (req, reply) => {
    const parsed = RegisterProductImageSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

    const product = await prisma.product.findUnique({ where: { id: parsed.data.productId } });
    if (!product) return reply.code(404).send({ error: 'Product not found' });

    const created = await prisma.productImage.create({
      data: {
        productId: parsed.data.productId,
        url: parsed.data.url,
        altText: parsed.data.altText,
        position: parsed.data.position,
      },
    });
    await audit({
      req,
      action: 'IMAGE_REGISTERED',
      entity: 'ProductImage',
      entityId: created.id,
      after: created,
    });
    return reply.code(201).send(created);
  });
}
