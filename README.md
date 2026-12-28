# RugSnare PR diff

Compare approved MCP tools, prompts and resources with the stdio servers in a reviewed pull request. The check shows changed words, schema direction and added or removed definitions. Reviewers see a summary followed by the affected servers.

Action **v1.4.0** uses **RugSnare v1.10.1** by default. The floating action tag `v1` follows releases in this major version. Pin both the action and the CLI if you want to review each upgrade.

## Before enabling the check

Discovery runs the server commands in the checked-out project. Use a disposable runner and reviewed commands. The example assumes trusted authors on the same repository and skips forks. A same-repository branch can still contain untrusted code. Avoid privileged pull request triggers, deployment credentials and production data.

Create a baseline on a trusted machine after inspecting the original configuration and definitions. For a new project run

```bash
npx --yes rugsnare@1.10.1 scan --config .mcp.json
```

Review the report and the contents of `.rugsnare/pins.json` before committing. For existing pins, back up the project first and read the [migration guide](https://github.com/Paraphern/rugsnare/blob/v1.10.1/product/MIGRATION.md).

## Workflow

```yaml
name: RugSnare PR diff
on: pull_request
permissions:
  contents: read
  pull-requests: write
jobs:
  contract-diff:
    if: github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262
        with:
          persist-credentials: false
      - uses: Paraphern/rugsnare-pr-diff@v1.4.0
        with:
          config: .mcp.json
          rugsnare-ref: v1.10.1
```

## Inputs

| Input | Default | Purpose |
| --- | --- | --- |
| `config` | Required | Path to the MCP configuration relative to the working directory |
| `working-directory` | `.` | Directory containing the config and approved `.rugsnare` store |
| `rugsnare-ref` | `v1.10.1` | CLI tag or commit to check out |
| `use-workspace` | `false` | Load `product/src` from the workspace instead of fetching the CLI |
| `fail-on-drift` | `true` | Set to `false` for a report without a failing drift status |

## Reading the result

- A changed prompt or resource appears even if the tools match. The summary counts changed definitions by class. Additions and removals count as `new` and `gone`.
- Tool changes carry direction grades such as BREAKING, LOOSENED, EXPANDED or NOTATION. Identical changes are grouped. Advisory warnings flag suspicious text for review without independently failing the job. See the [demonstration](https://github.com/Paraphern/rugsnare/pull/14).
- A `POLICY` result stops the check before server discovery even when `fail-on-drift` is false. Use the previous CLI to compare the original definitions. Refresh pins only after a deliberate review. See [PIN-SPEC §3.1](https://github.com/Paraphern/rugsnare/blob/v1.10.1/docs/PIN-SPEC.md).
- To check the CLI distribution, see the [RugSnare release](https://github.com/Paraphern/rugsnare/releases/tag/v1.10.1). Sigstore is the primary verification path for the npm package. Base is optional. This action checks out Git source.

## Changes

- **v1.4.0** fixes prompt-only and resource-only reports, includes class counts, keeps GitHub comment credentials out of the server environment and defaults to CLI v1.10.1.
- **v1.3.1** shortens the Marketplace description.
- **v1.3.0** introduces advisory warnings and pins CLI v1.5.0.
- **v1.2.0** introduces prompt and resource comparisons, policy checks and grouped direction grades.
- **v1.1.0** introduces tool description and schema comparisons.

## Test locally

Check out [RugSnare](https://github.com/Paraphern/rugsnare) at the desired release in a sibling directory, then run

```bash
RUGSNARE_SRC="$PWD/../rugsnare/product/src" node --test pr-comment.test.mjs
```

The test uses a local fixture and prints reports without posting comments.

## License

Apache-2.0
