# Coding Agent development brief

Use this as the implementation prompt for a coding agent working on this repository.

First read README, ARCHITECTURE.md, ROADMAP.md, API.md, REAL-DSH.md, runtime locks and existing tests. Inspect git status, branch and upstream before editing; preserve unrelated changes. Work on a reviewable feature branch and commit by milestone. Prefer native Node.js, Cordis plugins and standard A2A over changes to the DSH core.

Goal: build a fully offline multi-instance DSH ecosystem. Follow the roadmap and complete the 0.3 real DSH/Nexus acceptance gates before claiming 0.4 release. Use only explicitly approved local model endpoints and software sources. Mock if local model or Nexus cannot be accessed, but clearly record the gap.

Phase 1: prove true A2A protocol with two DSH homes, authorized presets, Agent Cards, SendMessage/GetTask and separate task IDs; verify Docker build via Nexus with locked dependencies and no external egress. Keep mock suite green.

Phase 2: implement task engine and swarm DAG. Use deterministic schema validation and operator confirmation for plans; do not let generated text expand permissions. Define task/run state machines and persisted assignment; test cancellation, status reconciliation, failed dependency blocking, duplicate request and recovery.

Phase 3: implement DeepSeek-inspired Super-agent: event-driven Router/Worker separation, scoped thread subscriptions and pass-through fast path. Durable delivery, no duplicate effects; explicit decision path for scope changes and human intervention.

Phase 4: shared Blackboard and knowledge/memory adapters. Limit retrieval, isolate projects, keep provenance and review before promotion into long-term memory. Add Git worktree/MinIO artifact abstraction. No arbitrary host file mounts.

Phase 5: management console, model gateway, RBAC, audit, quota, backup and offline release/rollback. Local-only frontend assets; no CDN. Reuse approved Nexus npm/Docker/Maven/raw hosted repositories. Never log tokens, commit private endpoints, or relax TLS. Run non-root containers, restricted presets, approval gates for impactful actions.

For each milestone output: actual feature diff, tests with commands and results, limitations and unresolved gates, architecture/ADR updates, rollback instructions and next task. Do not invent test evidence. No automatic production deployment or merging without operator review.
