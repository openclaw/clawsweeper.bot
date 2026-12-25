# Changelog

## Unreleased

- Schedule weekly `actions/checkout` updates with a seven-day cooldown.
- Clarify where to preview the landing page and which repository publishes the documentation at clawsweeper.bot.

## 1.1.1 — 2026-12-21

**Highlights:** You can now retry a ClawSweeper dispatch if the connection drops after the server sends an HTTP error status.

- Keep ClawSweeper dispatch retryable when a transfer fails after receiving an HTTP refusal.
- Pin the shared source-release workflow to v1.13.1 so CI verification covers all check suites.

## 1.1.0 — 2026-12-05

**Highlights:** Add keyless OIDC dispatch and more comment commands, keep commands reliable, and update checkout for security fixes.

- Add keyless OIDC intake and support status, explanation, approval, stop, fix, build, and implementation comment commands without stored App credentials.
- Ignore maintainer opt-in reminders in the comment prefilter so quoted commands do not queue another dispatch. Thanks @SebTardif (#4).
- Keep comment commands dispatching when the optional target acknowledgement token cannot be minted. Thanks @SebTardif (#5).
- Update CI checkout to v7.0.1 for dependency security fixes and safer fork handling.
- Restore CI after the keyless OIDC dispatch migration with updated command coverage, synthetic intake failure tests, and current dispatch documentation.
- Pin the shared source-release workflow to a reviewed commit with complete release listing and exact-byte draft retry checks.

## 1.0.1 — 2026-10-16

**Highlights:** Keep comment commands running through metadata edits and ignored bot labels, and update the dispatch action with its security-patched HTTP dependency.

- Fix ClawSweeper dispatch concurrency so metadata edits and ignored bot labels cannot displace comment commands; add regression tests and CI. Thanks @SebTardif (#2).
- Update the GitHub App token action to v3.3.0, including its patched HTTP dependency.
- Publish source releases through the shared GitHub Actions pipeline, with a dry run, signed tags, and verified source archives.
