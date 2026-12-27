# Contributing to Naffeez

Thank you for helping improve Naffeez. Changes should be focused, testable and safe for a live commerce application.

## Before starting

1. Confirm the intended base branch with the maintainer. `main`, Staging and the Production release-candidate branch are not interchangeable.
2. Check open pull requests to avoid duplicating work.
3. Read the relevant product, technical, security and release documentation.
4. Never use Production credentials or real customer data for local development.

## Local setup

Requirements: Node.js 22+, npm 10+ and Git.

```bash
git clone https://github.com/hamza131zara/Naffeez.git
cd Naffeez
npm install
cp .env.example .env.local
```

On Windows PowerShell use `Copy-Item .env.example .env.local`.

Add only the non-production environment values required by the feature being developed. Do not add secrets to source control.

## Change workflow

1. Create a focused branch from the maintainer-approved base.
2. Keep changes small enough to review.
3. Add or update automated tests for behavior changes.
4. Update documentation when commands, environment variables, data contracts or workflows change.
5. Run the complete local quality gate:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run sbom
```

6. Open a pull request with the problem, intended behavior, affected environment/base branch, test results, screenshots for UI changes, migration/rollback notes and any unresolved owner decisions.

## Review and merge rules

- Do not merge a Draft pull request.
- Do not merge a release-consolidation PR while its documented acceptance blockers remain open.
- Do not deploy `main` to Production by assumption. Production uses a separate branch and manual deploy process.
- CI must pass before merge.
- Database migrations require review and environment-specific application.
- Never change Production checkout, payment activation, DNS or customer data as part of an unrelated code-quality change.

## Security and privacy

Never commit API keys, tokens, passwords, service-role keys, database connection strings, `.env.local` files, real customer data, payment proofs, private invoices, QR account details or private product media.

Report vulnerabilities privately using [SECURITY.md](SECURITY.md).
