# DSH-Swarm-LAN 0.3.0

Air-gap / 局域网多实例 DeepSeek Harness POC. 集中 Router + A2A 1.0 JSON-RPC + 有界蜂群 fan-out；不修改 Harness 核心，不调用公网模型。当前是 POC，不是生产级 Super-agent。

## 版本基线

| 组件 | 版本 |
|---|---|
| Router | 0.3.0 (zero npm dependencies) |
| DeepSeek Harness | 0.2.2-rc.3 |
| @hanphone/dsh-a2a | 0.5.5 |
| pnpm | 10.32.1 |
| Node | >=24.9.0 |

DSH core lock: runtime/package-lock.json (743 records including platform optional packages). A2A and zod are locked in runtime/profile/pnpm-lock.yaml; the image uses pnpm --frozen-lockfile. Do NOT install missing Harness peers manually: profile resolution uses the host runtime. See [DSH](https://github.com/deepseek-ai/deepseek-harness), [A2A plugin](https://github.com/HanphoneJan/dsh-a2a), [Super-agent prototype](https://github.com/deepseek-ai/dsh-superagent-prototype).

## 1. Mac/Linux 快速验收（不需要 Docker，不需要模型）

    node --test
    node scripts/demo.mjs

Demo launches two independent loopback A2A mock HTTP servers + Router, fans out the same human-provided task to both nodes, polls remote task IDs and prints the aggregated result. On restart ambiguous in-flight tasks are interrupted, NOT retried. No shell execution, agent recursion or public network in mock mode. Use the native test fixtures to validate protocol and lifecycle before true model execution.

## 2. Nexus 离线构建

Prepare your approved Nexus npm group/hosted repository containing ALL locked dependencies plus @hanphone/dsh-a2a@0.5.5 and its zod dependency; mirror an approved Node >=24.9 image in your Nexus Docker registry. Configure Docker daemon trust for your organization's CA. Use a base with Python3/make/C++ compiler/Node headers if native dependencies require compilation. No apt install is performed by these Dockerfiles. Native postinstall steps (node-pty, koffi, protobufjs, dsh-subprocess-local) need target Linux/CPU validation. Do not relax TLS verification.

Example (replace host names; they are placeholders only):

    export NODE_IMAGE=nexus.example.invalid:5000/node:24-bookworm-slim
    export NPM_REGISTRY=https://nexus.example.invalid/repository/npm-group/
    # optional: export NPMRC_FILE=/path/to/approved/npmrc
    sh scripts/build-nexus.sh

Docker registry login is done by your normal operator workflow. NPMRC_FILE is an optional BuildKit secret, not a build arg or copied into the image. Use an approved npmrc scoped to the internal registry. npm ci redirects the public registry lock URLs to NPM_REGISTRY; DSH's pnpm plugin install inherits the registry. Verify actual traffic with a network policy allowing only Nexus during build. Cache/proxy misses in airgap should FAIL, not fall back to public services. For strict reproducibility use a digest-pinned base image and retain both committed package locks. Do not share the DSH Home or npm credentials.

Alternatively an authorized connected staging machine can build the two images, then export/import them using docker save/load through the approved transfer process. Build on your target architecture (Linux amd64/arm64); test independently on each platform.

## 3. Docker mock POC

Create .env from .env.example, set three distinct high-entropy ROUTER_TOKEN, DEV_TOKEN and REVIEW_TOKEN values and NODE_IMAGE. This file is gitignored. Mock needs ONLY the router image. Build:

    docker build --build-arg NODE_IMAGE="$NODE_IMAGE" -t dsh-swarm-lan:0.3.0 .
    docker compose up -d --no-build --pull never
    docker compose ps

The two mock nodes are not published on host; Router is published only on 127.0.0.1:8780. All mock services share an internal network. Use your local .env values, export ROUTER_TOKEN in your terminal, then:

    curl -fsS http://127.0.0.1:8780/healthz
    curl -fsS -H "Authorization: Bearer $ROUTER_TOKEN" http://127.0.0.1:8780/agents
    curl -fsS -H "Authorization: Bearer $ROUTER_TOKEN" -H 'Content-Type: application/json' \
      -d '{"requestId":"demo-001","prompt":"Review a toy application design","agentIds":["dev","review"]}' \
      http://127.0.0.1:8780/runs
    curl -fsS -H "Authorization: Bearer $ROUTER_TOKEN" http://127.0.0.1:8780/runs

Same requestId with identical payload returns original run; use a new ID for a new run. Inspect GET /runs/<id>. POST is asynchronous; tasks can finish, fail, time out, or require input. A timeout DOES NOT imply remote cancellation; check remote task separately. Do not replay interrupted tasks blindly.

## 4. 真实 DSH 模式

See [双实例真实部署 SOP](docs/REAL-DSH.md) for model, authentication, endpoint and acceptance gates.

## 5. LAN Cluster and development roadmap

- [Architecture](docs/ARCHITECTURE.md) — control/data planes, module boundaries and Super-agent design.
- [Roadmap](docs/ROADMAP.md) — version milestones and acceptance gates.
- [Router API v0.3](docs/API.md) — registry, capability routing and DAG validation.
- [Coding Agent brief](docs/AGENT_TASK.md) — implementation prompt for further milestones.

0.3 adds periodic Agent Card discovery, approved capability tags, independent node concurrency and overlap-safe assignment. Use POST /agents/probe and GET /agents/status before real dispatch. The /plans/validate endpoint is only an experimental DAG validator; it never runs a plan. Real model A2A calls and the Linux Nexus Docker build remain open verification gates.
