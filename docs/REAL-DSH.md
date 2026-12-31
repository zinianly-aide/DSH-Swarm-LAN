# Real DSH 容器双实例

The actual DSH Web hosts were validated on Mac with fixed versions and isolated homes; model calls and Linux Docker build still need target-network acceptance. No cloud login is embedded in the image.

1. Build both images with scripts/build-nexus.sh and complete .env.
2. Copy config/agents.dsh.example.json to config/agents.local.json (gitignored). Start the two DSH containers independently; Router should wait for endpoint IDs:

       docker compose -f compose.dsh.yaml up -d --no-build --pull never dsh-dev dsh-review

3. Read each container's startup URL in local logs. It contains the private DSH session login token; never paste logs to a public repo. Open using host 127.0.0.1:3081 (dev) or 127.0.0.1:3082 (review), preserving the token parameter. The containers use their own concrete IPv4 bind, since DSH 0.2.2-rc.3 rejects wildcard binds. Only the specified host authority is trusted.
4. Configure a local model API in DSH Settings. Use an internal model host; make sure containers can reach it through your approved LAN network. Set restrictive presets with read-only or sandboxed tools; do not mount host secrets, credential directories, Docker socket or broad host filesystem.
5. Settings -> A2A connections -> create an inbound endpoint per node, bind the reviewed preset and enable it with its matching unique DEV_TOKEN or REVIEW_TOKEN. Record the endpoint ID from the UI. For service-to-service routing set the endpoint in config/agents.local.json to http://dsh-dev:3080/a2a/<id> and http://dsh-review:3080/a2a/<id> (use actual IDs). Set each matching cardUrl to the same endpoint plus /agent-card.json; do not use browser-published localhost URLs from a container.
6. Start the router:

       docker compose -f compose.dsh.yaml up -d --no-build --pull never router

7. Call POST /agents/probe with the Router token; verify GET /agents/status shows both nodes online. Then use the same /runs API or capability routing in API.md. First test a text-only, read-only task. Verify each DSH UI shows a separate A2A task and corresponding result. If inbound authentication fails, check the configured token and A2A endpoint ID, not the DSH web login token. For multiple physical LAN machines, replace endpoints with the reviewed internal HTTPS addresses and enforce network ACLs. Do not expose the service to internet.

## Acceptance gates

- P0: core package and plugin mount; DSH independent home/profile; no public access in target environment.
- P1: Agent Card discovery, SendMessage / GetTask (real endpoint, local model only); two worker instances respond.
- P2: bounded fan-out and partial failure; no cross-instance shared credentials.
- P3: restart recovery, idempotent submission, timeout and auditing of remote tasks.
- Later: explicit cancel, streaming subscriptions, role-aware task planner, shared board, persistent database, approval and real multi-machine smoke. No automatic recursive delegation or background privileged work in 0.3.0.

## Security and scope

The Router accepts a user-specified list of configured nodes (not endpoint URLs) and a prompt, with global concurrency and queue limit. Its state file holds task prompts/results; treat it as sensitive. It is a single-process POC (not HA, not encrypted DB). Restrict the router API to ACLs and a strong token. The two mock A2A agents do not execute tools or call models. Real DSH tasks depend on preset capabilities; use explicit operator-approved work only. DSH requires separate authentication, and A2A Bearer token is additional. The real compose network is intentionally NOT marked internal so it can reach approved model services; enforce egress at the deployment firewall.

## Test record (2026-12-30)

- Mac Node 26.3.0: 6/6 router integration tests.
- Mock demo: both independent agents reached TASK_STATE_COMPLETED, aggregate completed.
- Mac actual DSH 0.2.2-rc.3, pnpm 10.32.1; npm tarball of @hanphone/dsh-a2a 0.5.5 installed and bundle present in composed config.
- Two real loopback Web instances: unauthenticated 401, with own private login URL 303, both processes active. Stopped after test. No model invocation.
- Both Compose files validated by docker compose config --quiet.
- NOT verified: Docker daemon/image build, internal Nexus credentials/cache, actual model-driven A2A tasks between the two DSH hosts. These are the user's next acceptance steps.
