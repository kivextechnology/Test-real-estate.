import { neon } from '@neondatabase/serverless';

interface RequestLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResponseLike {
  status: (code: number) => ResponseLike;
  json: (data: unknown) => void;
}

export default async function handler(req: RequestLike, res: ResponseLike) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    res.status(500).json({ error: 'DATABASE_URL not configured' });
    return;
  }

  const sql = neon(databaseUrl);

  try {
    if (req.method === 'GET') {
      const workspaceId =
        typeof req.query?.workspaceId === 'string' ? req.query.workspaceId : '';
      const inviteCode =
        typeof req.query?.inviteCode === 'string' ? req.query.inviteCode.trim().toUpperCase() : '';
      const email =
        typeof req.query?.email === 'string' ? req.query.email.trim().toLowerCase() : '';

      if (workspaceId) {
        const rows = await sql`
          SELECT payload FROM workspace_snapshots WHERE workspace_id = ${workspaceId} LIMIT 1
        `;
        res.status(200).json({ state: rows[0]?.payload ?? null });
        return;
      }

      if (inviteCode) {
        const wsRows = await sql`
          SELECT id, name, invite_code, owner_email, created_at
          FROM workspaces
          WHERE UPPER(invite_code) = ${inviteCode}
          LIMIT 1
        `;
        if (!wsRows[0]) {
          res.status(404).json({ error: 'Invite code not found' });
          return;
        }
        const snap = await sql`
          SELECT payload FROM workspace_snapshots WHERE workspace_id = ${wsRows[0].id} LIMIT 1
        `;
        res.status(200).json({
          workspace: {
            id: wsRows[0].id,
            name: wsRows[0].name,
            inviteCode: wsRows[0].invite_code,
            ownerEmail: wsRows[0].owner_email,
            createdAt: wsRows[0].created_at,
          },
          state: snap[0]?.payload ?? null,
        });
        return;
      }

      if (email) {
        const snaps = await sql`SELECT workspace_id, payload FROM workspace_snapshots`;
        for (const row of snaps) {
          const payload = row.payload as {
            agency?: { id: string; name: string; inviteCode: string; ownerEmail: string; createdAt: string };
            staff?: Array<{ email: string; active: boolean }>;
          };
          const matchedStaff = payload?.staff?.find(
            (s) => s.email.toLowerCase() === email && s.active
          );
          if (matchedStaff && payload.agency) {
            res.status(200).json({ workspace: payload.agency, staffMember: matchedStaff, state: payload });
            return;
          }
        }
        res.status(200).json({ workspace: null, staffMember: null });
        return;
      }

      res.status(400).json({ error: 'Provide workspaceId, inviteCode, or email' });
      return;
    }

    if (req.method === 'POST') {
      const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
        workspaceId?: string;
        state?: {
          agency?: { id: string; name: string; inviteCode: string; ownerEmail: string; createdAt: string } | null;
        };
      };

      const workspaceId = body?.workspaceId;
      const state = body?.state;
      if (!workspaceId || !state) {
        res.status(400).json({ error: 'workspaceId and state are required' });
        return;
      }

      if (state.agency) {
        await sql`
          INSERT INTO workspaces (id, name, invite_code, owner_email, created_at)
          VALUES (${state.agency.id}, ${state.agency.name}, ${state.agency.inviteCode}, ${state.agency.ownerEmail}, ${state.agency.createdAt})
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            invite_code = EXCLUDED.invite_code,
            owner_email = EXCLUDED.owner_email
        `;
      }

      await sql`
        INSERT INTO workspace_snapshots (workspace_id, payload, updated_at)
        VALUES (${workspaceId}, ${JSON.stringify(state)}::jsonb, NOW())
        ON CONFLICT (workspace_id) DO UPDATE SET
          payload = EXCLUDED.payload,
          updated_at = NOW()
      `;

      res.status(200).json({ ok: true });
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Database operation failed',
    });
  }
}
