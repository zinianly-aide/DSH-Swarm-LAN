# Router API v0.3

Base address is localhost:8780 by default. All routes except GET /healthz require Router Bearer Token. A2A remote tokens are separate and never included in node snapshot.

| Method | Path | Description |
|---|---|---|
| GET | /healthz | Router alive (not cluster or model ready) |
| GET | /agents | Backward-compatible ID list |
| GET | /agents/status | Status, configured capabilities, active tasks, lastSeen/lastChecked, card protocol info |
| POST | /agents/probe | Refresh approved nodes (coalesces concurrent refreshes) |
| POST | /runs | Create bounded fan-out by agentIds OR capabilities |
| GET | /runs | Stored runs (authorized; prompts and outputs may be sensitive) |
| GET | /runs/:id | Run state and tasks |
| POST | /plans/validate | Experimental DAG validator; returns taskCount and waves; never executes |

Capability example (use an approved .env token in the terminal):

    curl -fsS -X POST -H "Authorization: Bearer $ROUTER_TOKEN" http://127.0.0.1:8780/agents/probe
    curl -fsS -H "Authorization: Bearer $ROUTER_TOKEN" http://127.0.0.1:8780/agents/status
    curl -fsS -H "Authorization: Bearer $ROUTER_TOKEN" -H 'Content-Type: application/json' \
      -d '{"requestId":"cap-demo-01","prompt":"Review a toy application design","capabilities":["coding","testing"]}' \
      http://127.0.0.1:8780/runs

POST /runs returns 202, then GET /runs/:id. Same requestId + exact payload is idempotent. A different payload with same ID is rejected. Assignment is to distinct online nodes with approved configured capabilities. If no feasible match, request fails before dispatch. Explicit agentIds still work for legacy unverified nodes. Task timeouts do not prove a remote task stopped.

DAG validation request:

    {"tasks":[
      {"id":"design","capability":"architecture","prompt":"Review toy design"},
      {"id":"test","capability":"testing","prompt":"Review test plan","dependsOn":["design"]}
    ]}

Response: {"taskCount":2,"waves":[["design"],["test"]]}. This endpoint does not reserve nodes, schedule DAGs or invoke a model. A request body is limited to 64 KiB, plans to 64 tasks, fan-out to 8 nodes.

Configuration: see config/agents.mock.json and agents.dsh.example.json. cardUrl must share approved endpoint origin. Agent Card never authorizes new skills; capabilities are operator-provided. PROBE_INTERVAL_MS defaults to 15000 (5000–300000). Card polling is bounded to four concurrent probes, per-probe timeout is 3 seconds, response max 256 KiB. A2A RPC response cap is 1 MiB.

This API is a trusted LAN single-controller POC, not multi-tenant production. Use HTTPS/internal ACLs for cross-machine deployments, separate credentials, and reviewed presets.
