// Audit logger. Writes to the AuditLog table for forensics and support.
//
// Best-effort: a failed audit insert MUST NOT fail the user-facing request.
// If logging breaks, we want to know — but the user still gets their action.
import type { FastifyRequest } from 'fastify';

import { prisma } from '../db.js';

interface AuditArgs {
  req: FastifyRequest;
  action: string; // e.g. "PRODUCT_CREATED", "PRODUCT_UPDATED"
  entity: string; // table / domain noun, e.g. "Product"
  entityId: string;
  before?: unknown;
  after?: unknown;
}

export async function audit({
  req,
  action,
  entity,
  entityId,
  before,
  after,
}: AuditArgs): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: req.user?.id ?? null,
        action,
        entity,
        entityId,
        before: before === undefined ? undefined : (before as object),
        after: after === undefined ? undefined : (after as object),
        ip: req.ip,
        userAgent: req.headers['user-agent'] ?? null,
      },
    });
  } catch (err) {
    req.log.error({ err, action, entity, entityId }, 'audit log failed');
  }
}
