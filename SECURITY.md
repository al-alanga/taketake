# Security Policy

## Supported versions

Security fixes target the current default branch (`main`). Deployments may lag behind `main`; verify the deployed commit before assuming a fix is live.

## Reporting a vulnerability

Do not disclose suspected vulnerabilities in public issues or discussions. Use GitHub's private vulnerability reporting/security advisory flow if enabled, or another private channel already established with the maintainers. Include the affected component, impact, reproduction steps, and relevant logs with secrets and personal data removed. Never attach live credentials.

## Credential handling

- Never commit Supabase service-role keys, payment-provider credentials, access tokens, customer records, or production environment files.
- Store runtime secrets only in the hosting provider's encrypted environment variables or the approved secret store.
- If a credential may have been exposed, revoke or rotate it and review relevant access logs. Removing a value from the latest commit does not remove it from Git history.
- Keep M-Pesa production payments disabled until the production integration has passed its approved end-to-end checks.
- Do not send secrets in issues, pull requests, CI output, or application error responses.

## Response expectations

Maintainers will triage reports, assess impact, and coordinate a fix and disclosure. Avoid public disclosure until a remediation plan is agreed.
