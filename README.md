# Naffeez

Naffeez is a men's fashion e-commerce project for Pakistan. Its product direction is a monochrome editorial storefront with product discovery, Product Studio pages, guest shopping, inventory-aware variants, order processing, customer notifications and admin-managed merchandising.

- **Public storefront:** https://naffeezz.com
- **Repository:** https://github.com/hamza131zara/Naffeez
- **Launch language:** English
- **Currency:** PKR
- **Primary audience:** Customers shopping men's clothing in Pakistan

## Repository and deployment status

The default branch is not the same code line as the deployed Production storefront. Keep these environments separate.

| Purpose | Branch / service | Guidance |
|---|---|---|
| Repository default and foundational development baseline | `main` | General repository maintenance and reviewed foundation work. |
| Current Production release candidate | `naffeez-production-release-candidate-2026-12-22` | Render Production deploys this branch manually. |
| Public storefront | [naffeezz.com](https://naffeezz.com) | Production domain. |
| Staging integration | `phase-4-2e-admin-inventory-media` | Separate validation environment; never point the customer domain at Staging. |

**Production snapshot (27 December 2026):** Render Production was confirmed Live on commit `f528cbbf8a82ae936c7d5e18e621dac31b0dedc6`. Production Auto Deploy is disabled, so merging to `main` does not deploy the storefront. Production deployments must be reviewed and triggered through the release process.

Draft consolidation PR #39 documents outstanding owner, checkout, backup/restore, security and release-acceptance work. Keep it in Draft until its explicit gates are completed. A Live deployment alone does not prove checkout, payments, fulfilment or recovery have passed acceptance.

## Product scope

The planned launch experience includes a men's clothing catalogue, collections, search, Product Studio, size and colour variants, stock-aware purchase controls, guest wishlist and cart, checkout, admin-managed products/campaigns/inventory/orders, invoices, transactional notifications and WhatsApp support.

AI styling, virtual try-on and advanced 3D are optional future modules, not prerequisites for core browsing or checkout.

## Technology

- Next.js App Router, React and strict TypeScript.
- Supabase Auth, PostgreSQL and Storage.
- GitHub Actions for CI and operational automation.
- Vitest for automated tests.

## Getting started

### Prerequisites

- Node.js 22 or newer.
- npm 10 or newer.
- Git.
- A Supabase project for database-backed features.
- Docker Desktop only when running the local Supabase stack.

### Install and run

**Windows PowerShell**

```powershell
git clone https://github.com/hamza131zara/Naffeez.git
cd Naffeez
npm install
Copy-Item .env.example .env.local
npm run dev
```

**macOS / Linux**

```bash
git clone https://github.com/hamza131zara/Naffeez.git
cd Naffeez
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Configure only the non-production environment values needed for your task in `.env.local`. Keep `SUPABASE_SECRET_KEY`, email provider keys and maintenance secrets server-side. Never commit `.env.local` or Production credentials.

See [`.env.example`](.env.example) and [Supabase setup](supabase/README.md).

## Common commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the local development server. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Run strict TypeScript checks. |
| `npm test` | Run Vitest tests under `tests/`. |
| `npm run build` | Create the production build. |
| `npm run sbom` | Generate a CycloneDX software bill of materials. |

Run the quality gate before opening a pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run sbom
```

## Usage examples

### Develop a storefront change

1. Create a feature branch from the intended base.
2. Make the change in the relevant route, component or server module.
3. Add or update a test under `tests/`.
4. Run lint, typecheck, tests and build.
5. Open a pull request with the tested branch, commit, environment and manual acceptance evidence.

### Validate database-backed development

1. Copy `.env.example` to `.env.local`.
2. Add the local or approved non-production Supabase URL and publishable key.
3. Apply reviewed migrations to the intended environment.
4. Verify access through the correct role and Row Level Security policy.
5. Never use a Production service-role key in client code or local fixtures.

### Generate a dependency inventory

```bash
npm install
npx --yes @cyclonedx/cyclonedx-npm@7.0.1 --package-lock-only --ignore-npm-errors --output-file naffeez.cdx.json
```

CI uploads a CycloneDX SBOM artifact for each validated build. The default-branch maintenance workflow also commits the current dependency lockfile and SBOM to package-lock.json and sbom/naffeez.cdx.json. The SBOM is regenerated from the lockfile and represents that dependency snapshot, not a timeless dependency list.

The repository also runs CodeQL's extended security queries for JavaScript/TypeScript and GitHub Actions workflows. A versioned GitHub prerelease is published from main as a source-only engineering snapshot; it is explicitly not the separate Render Production deployment.

## Documentation

- [Documentation index](docs/README.md)
- [Project roadmap](docs/ROADMAP.md)
- [Technical architecture](docs/phase-2/ARCHITECTURE.md)
- [Database schema](docs/phase-2/DATABASE_SCHEMA.md)
- [Authorization and Row Level Security](docs/phase-2/AUTHORIZATION_AND_RLS.md)
- [Order, payment and invoice workflows](docs/phase-2/ORDER_PAYMENT_INVOICE_WORKFLOWS.md)
- [Deployment and operations](docs/phase-2/DEPLOYMENT_AND_OPERATIONS.md)
- [Test strategy](docs/phase-2/TEST_STRATEGY.md)
- [Phase 5 QA, security and performance plan](docs/phase-5/QA_SECURITY_PERFORMANCE_PLAN.md)
- [Release readiness sequence](docs/RELEASE_READINESS_SEQUENCE.md)

## Contribution workflow

Use focused branches, keep Staging and Production separate, add tests for behavior changes, and require passing CI and review before merge. Do not merge draft release work or activate Production checkout without owner acceptance. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security and responsible disclosure

Do not report exploitable vulnerabilities in public issues. Follow [SECURITY.md](SECURITY.md) for private reporting guidance.

## License

This repository is proprietary and is not offered under an open-source license. See [LICENSE](LICENSE). Public visibility does not grant permission to copy, modify, redistribute or commercially reuse the source code.
