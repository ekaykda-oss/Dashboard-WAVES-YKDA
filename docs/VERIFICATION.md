# Verification and release checklist

This public repository contains application code, documentation and test fixtures generated in memory. The original tracker, internal reconciliation report, operational metrics, document inventory and deployment secrets are maintained separately in private storage.

## Automated checks

- XLSX import and schema validation, unique task membership, equal weighting per activity, blank-versus-zero input, and formula consistency.
- Session cookies, OAuth state and PKCE, verified Google identity and email allowlist, invalid origin/host, replay prevention and sign-out.
- Mocked Drive version changes, refresh tokens, pagination, spreadsheet export, document changes and permission errors.
- Mocked upload verifies auth, folder permission, source version, allowed format and size, resumable destination, confirmed metadata, duplicate handling, refresh and unchanged activity progress.
- JavaScript filter and aggregation tests. Browser checks exercise synthetic inputs on Chromium, Firefox and WebKit when their engines are installed.

Use the private XLSX only for a local source reconciliation. Do not put it in this repository or GitHub Actions logs or artifacts. The optional test compares the available Excel formula caches with recalculated values rather than storing any organization-specific expected results.

## Before production

- Verify real Google OAuth, workbook access, folder permissions, refresh and revocation, and automatic updates on staging.
- Confirm approved program-year ranges, PIC mapping and required documents in private runtime configuration.
- Run the GitHub Checks pipeline and verify Docker, HTTPS and target browsers. Configure monitoring and test session/resource limits.
- Keep deployment secrets and reports outside Git. The public source does not include a live deployment or real Google credentials.

Automated tests are not an independent security audit or a production load test.
