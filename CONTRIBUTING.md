# Contributing

## Local setup

Follow the installation and environment instructions in [README.md](README.md). Keep local credentials in ignored `.env` files; use `.env.example` only for placeholder values.

## Before submitting changes

Run the relevant checks from the project root:

```powershell
Set-Location server
node --test --test-concurrency=1

Set-Location ..\client
npm run lint
npm run build
```

For code changes, include focused tests where practical. Preserve existing API response formats, authentication and role checks, CSRF protection, and feature behavior. Avoid committing build output, dependencies, local environment files, credentials, or real employee data.

## Pull requests

Describe the user-visible change, note any API or configuration impact, and include test results. Add screenshots for visual changes only when they use non-sensitive sample data.
