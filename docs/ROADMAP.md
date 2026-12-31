# Delivery roadmap / 版本路线

Rule: advance by tested vertical slices, not by creating empty modules or calling unverified targets done. Preserve DSH 0.2.2-rc.3, A2A 0.5.5 and pnpm 10.32.1 until an isolated upgrade matrix passes.

| Version | Deliverable | Gate |
|---|---|---|
| 0.2.0 | A2A fan-out POC; two DSH web processes; mock lifecycle | Native mock tests; isolated DSH startup; Nexus build pending |
| 0.3.0 | LAN registry + capability routing + DAG validator foundation | Node Card protocol and bounded dispatch; real local model and Nexus build still mandatory |
| 0.4 | Swarm Engine | Approved task plans, DAG dispatch, terminal dependency blocking, remote cancel/streaming, task artifacts |
| 0.5 | Super-agent | Ticket, scoped Thread/Subscription, durable events/outbox, pass-through fast path, explicit human intervention |
| 0.6 | Knowledge + Memory | Blackboard, project-level access, bounded search, source/provenance, CodeWiki/Dream adapters |
| 0.7 | Control Center | Agent roster, task graph, state timeline, A2A trace, approvals, roles, quota and model observability |
| 0.8 | Enterprise & offline supply chain | PostgreSQL, audit, RBAC, TLS, backup/restore, release bundles, SBOM, immutable base digests |
| 1.0 | Stable multi-node platform | Full offline cold build, LAN soak, fault recovery, reproducible deployment, security review |

## 0.3 acceptance checklist

- [x] Preserve 0.2 explicit agentIds and request idempotency.
- [x] Static operator-approved registry, node state, explicit approved skill tags, query API.
- [x] Compatible A2A 1.0 Agent Card probe and periodic refresh.
- [x] Per-agent/global concurrency and overlap-safe capability matching.
- [x] Validate DAG dependency references and cycles without executing plans.
- [x] Core and plugin lockfiles unchanged; versioned compose/build tags.
- [ ] Real DSH Agent Card + real local model A2A dispatch across two configured endpoints.
- [ ] Linux Docker build on actual Nexus and run under airgap network policy.
- [ ] Target Linux amd64/arm64 native dependency compatibility.

## 0.4 work packages

1. Define immutable task IDs + payload schema with explicit project/role constraints.
2. Plan requires operator approval before any execution; DAG dependency resolution on persisted state.
3. Use controlled node assignment, per-node concurrency, no automatic resubmission after unknown outcomes.
4. Add explicit remote cancellation; only display canceled when confirmed remotely.
5. Add SSE ingestion with bounded messages, reconnect and event deduplication.
6. Run failure/blocked/timeout/cancel/restart tests; ensure dependency failure does not unblock downstream work.

## Long-term coordination patterns

Supervisor (lead/distribute), pipeline/DAG (dependency order), bounded swarm (parallel exploration), mesh (authorized A2A delegation), blackboard (shared knowledge via bounded retrieval). All patterns use the same Task/Run/Artifact contracts and authority boundaries.

## Release process

Each release: test, compare protocol contracts, verify dependency integrity, test offline without network except Nexus, list pending acceptance gates, document rollback. Do not introduce a big-bang migration or unapproved public service requirements. Add PostgreSQL/RabbitMQ only after durable event and storage contracts are tested.
