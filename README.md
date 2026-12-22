# clawsweeper.bot

This repository contains a static landing page. Vercel builds it from
`index.html` and `style.css` on `main` with the headers in `vercel.json`.
Use the local preview below to check changes to this page.

The [public documentation](https://clawsweeper.bot) comes from
[openclaw/clawsweeper](https://github.com/openclaw/clawsweeper) via GitHub
Pages. Make changes to the public documentation in that repository.

## Local preview

```bash
pnpm dev
# or
python3 -m http.server 4321
```

Then open <http://localhost:4321>.

## Checks

Run the dispatch regression tests with Node.js 22 or later, Bash, and jq:

```bash
pnpm test
# or
node --test --test-concurrency=2 tests/*.test.mjs
```

Comment commands have separate concurrency groups per comment, so issue or pull
request edits cannot cancel them. Edits to the same comment still supersede its
earlier dispatch; metadata edits continue to supersede earlier metadata runs.
Ignored bot label events also use a separate group. Marked maintainer opt-in
reminders are ignored even when they quote a command. The prefilter admits review,
status, stop, explanation, approval, fix, build, and implementation commands for
the shared router to authorize and process.

Dispatch uses GitHub Actions OIDC with `id-token: write` to authenticate to the
ClawSweeper intake endpoint; no stored App key or acknowledgement token is needed.
The App webhook remains an independent delivery route. The receiver requires
`pull_request_target` for direct PR dispatch. Where GitHub blocks that event,
PRs rely on the App webhook. See the [intake contract](https://github.com/openclaw/clawsweeper/blob/main/docs/target-dispatcher.md#direct-queue-intake).

Successful intake and complete, non-transient HTTP 4xx refusals finish the job.
A transfer failure fails the job even if HTTP headers arrived. Missing OIDC
tokens, HTTP 408/429 and server failures also leave the job available to rerun.
Tests execute the workflow scripts against a synthetic HTTP stub without calling
GitHub or the live intake service.

See [Releasing](docs/releasing.md) for the separate source archive workflow.

## License

MIT — see [`LICENSE`](./LICENSE).
