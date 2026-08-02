# Fabricius Engine

A locally-run, single-operator web app where you converse with an AI to scope a hobbyist electronics
project: it runs a design dialogue, searches real components through a swappable distributor-API adapter,
and produces a bill of materials + a structured wiring suggestion (an unverified suggestion, not a checked
schematic).

The contract lives in the repo and is read by autonomous build loops on every run:
- **SPEC.md** — problem, scope, hard non-goals, the two-tier oracle.
- **ARCHITECTURE.md** — modules, interfaces, data models.
- **ROADMAP.md** — milestones + acceptance criteria.
- **CLAUDE.md** — autonomy policy and the canonical verification gate.
- **decisions/** — ADRs. **evals/** — the eval-harness scoring spec.

## Development environment (devcontainer)

The dev/CI environment is **containerized** so verification is reproducible and self-contained — no
reliance on host PATH, shell config, or version managers.

### Host prerequisite — the one thing you install yourself
- **Docker Desktop** (macOS/Windows), or a compatible engine (OrbStack, Podman, Rancher Desktop).
  This is the *only* host-level install required; Node, git, and gh all live inside the container.

### Open in VS Code (recommended)
1. Install the **Dev Containers** extension.
2. Open this repo, then run **“Dev Containers: Reopen in Container.”**
3. First launch builds the image (Node 24 LTS + git + gh) and runs `npm ci` automatically.
4. Verify inside the container:
   ```bash
   npm run lint && npm run typecheck && npm test
   ```

### Or run the gate headless with Docker
```bash
docker build -t fabricius-dev .devcontainer
docker run --rm -v "$PWD":/workspaces/FabriciusEngine -w /workspaces/FabriciusEngine \
  fabricius-dev bash -lc "npm ci && npm run lint && npm run typecheck && npm test"
```

### The local web interface

There are **two explicit runtimes**, and one never silently substitutes for the other.

**Live — the real engine on your machine (one command):**
```bash
ANTHROPIC_API_KEY=… npm run web:live
```
Starts and supervises two processes: the local API server on **127.0.0.1:5177** (loopback only — it
holds your provider key) and Vite on **0.0.0.0:5176** (which is started with every provider-secret
variable *removed* from its environment, so nothing credential-shaped can reach the browser bundle).
Vite proxies `/api` to the API server; the page itself never sees a key. Ctrl-C stops both, and if
either child exits the supervisor stops the other, says which one failed, and propagates its exit code.
If a required port is occupied it **fails and tells you** — it never kills the occupant.

Without a key the stack still starts: `/api/capabilities` reports `keyConfigured:false`, the page says
so plainly, and generation is blocked with the reason. It does **not** fall back to the demonstration.

**Offline demonstration — a fixed scenario, no key, no network:**
```bash
npm run web
```

**Debugging the halves separately:** `npm run serve` (API only) and `npm run web` (Vite only).

The web port is **fixed at 5176** (host `0.0.0.0`, `strictPort` — if 5176 is busy it fails clearly
rather than drifting to another port). The dev container forwards 5176 (“Fabricius Web”) and opens
your browser automatically when supported; if it doesn't, use the VS Code **Ports** panel → 5176 →
**Open in Browser**. Dev-container configuration changes may require **“Reopen in Container”** (or a
one-time rebuild) before the forward takes effect.

### The canonical gate
**“Green” means green inside the container:** `npm ci → npm run lint → npm run typecheck → npm test`.
GitHub Actions (`.github/workflows/ci.yml`) is a redundant convenience check on push, **not** the gate of
record.
