# DSH-Swarm-LAN architecture / 架构设计

## Goal

Build an air-gapped, LAN multi-instance Agent coordination platform. DSH remains the execution runtime; the control plane owns scheduling, explicit authority, reproducibility and task state. Keep the single-process Node.js control plane while validating the protocol, then split storage/event services only when evidence requires it.

```mermaid
flowchart TB
  U[CLI / Web UI / REST] --> P[Policy and approval]
  P --> R[Router / Planner]
  R --> S[Scheduler / Swarm Engine]
  S --> G[Agent Registry + A2A Gateway]
  G --> A[DSH Instance A]
  G --> B[DSH Instance B]
  G --> C[DSH Instance C]
  A --> L[Approved local model APIs]
  B --> L
  C --> L
  R --> T[Persistent task state]
  S --> E[Event and subscription store]
  A --> K[Blackboard / artifact store]
  B --> K
  C --> K
  N[Nexus + approved offline packages] --> A
  N --> B
  N --> C
```

## Boundaries

| Layer | Responsibility | v0.3 status |
|---|---|---|
| Registry | Approved node configuration, protocol probe, load, capability matching | Implemented |
| A2A | JSON-RPC SendMessage/GetTask, response bound, timeout | Implemented, mock tested |
| Router | Idempotent user-specified fan-out, bounded queue and concurrency | Implemented |
| Planner | Validate DAG, dependency waves and runnable tasks | Pure kernel; no DAG execution |
| Scheduler | Enforce global and node capacity; deterministic distinct capability assignment | Implemented |
| Super-agent | Router-only coordination + Worker independent context and subscriptions | Design |
| Event bus | Durable outbox, deduplication, ordered thread events | Design |
| Blackboard | Project-isolated, reviewed claims, bounded search | Design |
| Model gateway | Approved local endpoints, quotas, model routing | Design |
| Workspace | Separate DSH homes and workspaces; artifact references | DSH homes in compose |
| Control Center | UI + structured execution traces | Design; status API ready |
| Airgap | Nexus, Docker, locks, build canary | Configured; target Linux unverified |

## Data contracts

- Agent: operator-approved ID, endpoint, card URL (same origin), capability tags, maxConcurrency, observed state.
- Run: unique ID, requestId, payload hash, original prompt, state, task list, created/updated times.
- Task: stable ID/messageId, assigned agent, capability (optional), remoteTaskId, state, bounded output.
- Plan: array of task IDs, capability, prompt, dependencies; topological waves returned through validation API.
- Event (future): eventId, projectId, threadId, taskId, type, actor, scope, timestamp, payload reference.
- Artifact (future): content hash, project, source task, media type, repository/object reference, access policy.

Current task state: queued -> running -> completed / failed / timeout / input_required / auth_required. On process restart ambiguous queued/running work becomes interrupted, never auto-replayed. Remote timeout is not remote cancellation.

## Registry rules

There is intentionally no unauthenticated self-registration or arbitrary user-supplied endpoint. Configure nodes before startup; tokens are read from environment references. Agent Cards are untrusted metadata, may not expand authorized capabilities, and never replace the configured RPC endpoint. JSONRPC 1.0 and endpoint path must match; advertised origin may differ due to Docker DNS aliases and is surfaced diagnostically. Online means card reachable and compatible, not model ready. Legacy nodes without cards are unverified and may be addressed explicitly only.

Capability matching uses augmenting paths to allocate distinct eligible agents when multiple skills overlap; per-node and global concurrency are independently bounded. This is single-process, not distributed locking or HA.

## Super-agent evolution

New thread -> policy admission -> Router evaluation -> persisted ticket -> Worker.
Known continuation -> validate same authority/scope -> subscription lookup -> direct Worker delivery.
Scope change, cancellation, failures requiring decisions, or new work -> Router.
Worker reports only conclusions and references to Router; project knowledge is retrieved on demand, not broadcast. At-least-once event transport requires idempotent consumers. Never use an LLM to decide its own authority.

## Future storage and operation

Use a storage interface with JSON for early POC and PostgreSQL in service mode. Store event IDs and transactional outbox before RabbitMQ; do not equate broker delivery with execution success. MinIO stores artifacts with scoped access. Keep agent logs and model inputs private. CodeWiki/Dream adapters publish reviewed facts with provenance.

No privileged mounts, production write access, credential exposure, arbitrary endpoint registration or cross-project context sharing. In production use least privilege presets, reviewed Git worktrees, TLS/internal ACLs, authenticated identities and operator approval for side-effecting tasks.

## References

- https://github.com/deepseek-ai/deepseek-harness
- https://github.com/deepseek-ai/dsh-superagent-prototype
- https://github.com/HanphoneJan/dsh-a2a
- https://github.com/V-dev-388/dsh-swarm
- https://github.com/xieshuaix/dsh-agent-swarm

Upstream prototype is reference material, not the entire research system. This repository is independently implemented and does not fork the DSH core.
