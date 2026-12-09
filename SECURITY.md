# Security policy

## Supported version

Security reports should identify the current default branch. This project is a portfolio application and does not currently publish a formal support or patch schedule.

## Reporting a vulnerability

Do not publish credentials, exploitable details, or sensitive employee information in a public issue. Contact the repository owner privately through the security reporting channel configured on the GitHub repository. If private reporting is unavailable, contact the owner before sharing technical details publicly.

Include the affected component, impact, and safe reproduction details. Do not include real `.env` contents, production database records, or active tokens.

## Deployment security reminders

- Keep database credentials, `JWT_SECRET`, and `ADMIN_RECOVERY_KEY` in the hosting provider's secret environment configuration.
- Use HTTPS for deployed frontend and API origins.
- Restrict MongoDB Atlas network access and database-user permissions.
- Set CORS to the exact frontend origin(s) that require access.
- Do not seed demo accounts with real employee data. Demo credentials are public by design and intended only for read-only exploration.
- Rotate credentials immediately if they are accidentally committed or exposed; removing a file from the latest commit does not erase it from Git history.
