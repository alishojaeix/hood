import { query } from '../utils/db.js';
import { Request } from 'express';

export interface AuditLogEntry {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValues: unknown;
  newValues: unknown;
  ipAddress: string | null;
}

export class AuditService {
  async log(entry: AuditLogEntry): Promise<void> {
    try {
      await query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, ip_address)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          entry.actorId,
          entry.action,
          entry.entityType,
          entry.entityId,
          entry.oldValues ? JSON.stringify(entry.oldValues) : null,
          entry.newValues ? JSON.stringify(entry.newValues) : null,
          entry.ipAddress,
        ]
      );
    } catch {
      // Audit logging failures must not break the application
    }
  }

  async getAll(
    page: number,
    limit: number,
    actorId?: string,
    entityType?: string,
    action?: string
  ): Promise<{ data: any[]; total: number }> {
    let whereSql = '1=1';
    const params: unknown[] = [];
    let paramIndex = 1;

    if (actorId) {
      whereSql += ` AND actor_id = $${paramIndex}`;
      params.push(actorId);
      paramIndex++;
    }

    if (entityType) {
      whereSql += ` AND entity_type = $${paramIndex}`;
      params.push(entityType);
      paramIndex++;
    }

    if (action) {
      whereSql += ` AND action = $${paramIndex}`;
      params.push(action);
      paramIndex++;
    }

    const offset = (page - 1) * limit;

    const dataResult = await query(
      `SELECT * FROM audit_logs WHERE ${whereSql} ORDER BY created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*) FROM audit_logs WHERE ${whereSql}`,
      params
    );

    return {
      data: dataResult.rows,
      total: parseInt(countResult.rows[0].count, 10),
    };
  }
}

export const auditService = new AuditService();

/**
 * Express middleware factory for audit logging.
 * Logs the request action with actor, entity, and metadata.
 */
export function auditLogger(options: {
  action: string;
  entityType: string;
  getEntityId?: (req: Request) => string | null;
  getOldValues?: (req: Request) => unknown;
  getNewValues?: (req: Request, body: any) => unknown;
}) {
  return async (req: Request, _res: any, next: any): Promise<void> => {
    const actorId = (req as any).user?.id ?? null;
    const entityId = options.getEntityId ? options.getEntityId(req) : null;

    // Capture old values before the handler runs (for updates/deletes)
    let oldValues: unknown = null;
    if (options.getOldValues) {
      try {
        oldValues = options.getOldValues(req);
      } catch {
        oldValues = null;
      }
    }

    // Store original res.json to capture new values after handler runs
    const originalJson = _res.json.bind(_res);
    let newValues: unknown = null;
    _res.json = function (body: any) {
      if (options.getNewValues) {
        try {
          newValues = options.getNewValues(req, body);
        } catch {
          newValues = null;
        }
      }
      return originalJson.call(this, body);
    };

    next();

    // Log after the response is sent (fire and forget)
    auditService
      .log({
        actorId,
        action: options.action,
        entityType: options.entityType,
        entityId,
        oldValues,
        newValues,
        ipAddress: req.ip ?? null,
      })
      .catch(() => {
        // Audit logging must not break the application
      });
  };
}
