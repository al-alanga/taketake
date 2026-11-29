# Security Policy

## Reporting a vulnerability

Please do not disclose security vulnerabilities in public issues. Contact the repository maintainers privately through GitHub's security advisory reporting flow. Include the affected endpoint or component, impact, reproduction steps, and any relevant logs with secrets and personal data removed.

## Supported versions

Security fixes target the current default branch (`main`). Deployments may lag behind `main`; verify the deployed commit before assuming a fix is live.

## Handling secrets

Never commit Supabase service-role keys, payment-provider credentials, access tokens, customer records, or production environment files. Rotate any credential that may have been exposed.
