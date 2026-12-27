# Security Policy

## Supported code line

Security fixes should target the actively maintained branch identified by the repository maintainers. The public Production service deploys from a dedicated release-candidate branch; do not assume that `main` is the deployed code.

## Reporting a vulnerability

Do not disclose suspected vulnerabilities in public GitHub issues, pull requests, discussions or social media.

1. Use GitHub's **Report a vulnerability** / private vulnerability reporting option for this repository when it is enabled.
2. If private reporting is unavailable, contact the repository owner through the private contact channel on the GitHub owner profile and request a secure reporting route before sending technical details.
3. Include the affected branch/commit, impact, reproduction steps and a safe proof of concept. Do not include real customer data, payment information or credentials.
4. Allow the maintainer a reasonable opportunity to investigate and prepare a fix before public disclosure.

Do not test against the live storefront in ways that access, change or disrupt customer data, payments, inventory, orders or service availability.

## Credential handling

If a credential is exposed, revoke or rotate it immediately in the system that issued it. Removing a value from a later commit does not invalidate an exposed credential. Do not copy live secrets into GitHub issues, test logs or screenshots.

## Scope

Reports may include authentication and authorization, customer-data isolation, Row Level Security, payment/order integrity, file uploads, dependency vulnerabilities, secret exposure, cross-site scripting, request forgery and service availability.
