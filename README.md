# Mide

### One home for your ideas, code and AI agents.

**Mide is our independently maintained project: a personal workspace that adapts to you.**

[English](./README.md) | [Русский](./README.ru.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[Source](https://github.com/maloymedika82/Mide) · [Releases](https://github.com/maloymedika82/Mide/releases) · [Documentation](./docs/README.md) · [Issues](https://github.com/maloymedika82/Mide/issues)

Mide is an open-source desktop workspace for coding agents. Bring your own providers and accounts, choose models for each conversation, and keep projects, chats and tasks together. We are building it for people who want their own way of working with AI, without juggling a dozen separate windows.

[**Download for Windows →**](https://github.com/maloymedika82/Mide/releases/tag/snapshot-0.0.45-nightly.20261225.801-mide.1)

| Talk                                 | Build                            | Make it yours                           |
| ------------------------------------ | -------------------------------- | --------------------------------------- |
| Different agents and models together | Projects, code changes and tasks | Your providers, appearance and workflow |

## A workspace with its own character

Our current build brings maloyIDE styling, a winter theme and a pixel mascot to a practical workspace for project conversations, agents and tasks. We want a place that feels personal and enjoyable to return to, while leaving each person in control of their accounts and tools.

## Why Mide?

- **One workspace for different agents.** Use Claude Code, Codex, OpenCode and other supported providers side by side instead of juggling separate windows.
- **From a conversation to actual work.** Organize project chats, review changes, and use tasks, workers and automations for longer jobs.
- **Your own setup.** Each person connects their own accounts, endpoints and models. No maintainer API key, account or chat history is supplied with the app.
- **Useful context stays close.** Bots provide persistent conversations and memory; the planner brings your tasks into the same workspace.
- **An independent release destination.** Desktop update and support links now point to this repository, rather than another maintainer's GitHub project.

Availability and usage costs depend on the provider you connect. Mide does not include a paid model subscription or guarantee a free model.

## Project status

**A snapshot of the working Windows application is available. A source-built Mide installer is not released yet.**

Download the [Windows x64 snapshot, 0.0.45-nightly.20261225.801](https://github.com/maloymedika82/Mide/releases/tag/snapshot-0.0.45-nightly.20261225.801-mide.1). It preserves the working installation's local application changes, with update/support destinations redirected to Mide and the previous built-in telemetry key removed. No personal chats, accounts or user database are included.

Extract the ZIP and run `Mide/Up.computer (Nightly).exe`. This is not an installer. It retains the existing Up.computer profile identity: back up existing data and do not run it alongside another Up.computer installation. CLI, isolated server startup and basic application startup were checked; full provider sign-in and automatic updates remain unverified. No updater manifests accompany this snapshot.

The published source manifests are version `0.0.42` and **do not reproduce the 0.0.45 snapshot yet**. This is the inherited source version, not a claim that these sources match the distributed application. Do not use a build from this older source as an in-place downgrade without checking database compatibility and making a backup.

Work completed for the independent publication:

- Created a public standalone GitHub repository, without a GitHub fork relationship.
- Redirected desktop update feeds, recovery downloads, triage and support links to `maloymedika82/Mide`.
- Added a Windows x64 unsigned release workflow using the repository's standard `GITHUB_TOKEN`. It requires successful CI for the release commit.
- Preserved MIT copyright notices and internal package, environment and protocol names for compatibility.
- Removed the previous built-in product analytics key. The distributed snapshot disables telemetry by default; source builds require an explicitly configured ingestion key.
- Published a separate snapshot of the currently working Windows application, with its precise source mismatch documented.
- Verified dependency installation, the desktop build and focused migration tests. The full test run still has failures; a fully green suite is not claimed.

Planned features such as a redesigned model panel, additional mascot interactions and Telegram integration are not part of this migration. They will be designed and implemented separately.

## Getting started

Downloads are published under [Mide Releases](https://github.com/maloymedika82/Mide/releases). The current download is a prerelease application ZIP. Builds downloaded from other projects are not Mide releases.

1. Open **Settings → Providers** and enable a provider you use.
2. Install or select its runtime, then sign in or enter your own endpoint and credentials. A managed OpenCode runtime may be offered; model access still depends on your provider configuration.
3. Add a project folder and choose a provider and model for your first conversation.
4. Customize the workspace, tasks and appearance to suit your workflow.

See the [installation guide](./docs/user/install.md), [provider guides](./docs/user/install.md#providers) and [getting started](./docs/user/getting-started.md).

Threads and settings are stored on the machine running the environment. Requests go to the providers you select; remote environments and hosted services have their own access requirements. Local network and Tailscale access are available; a separately configured relay is needed for hosted Connect features.

## Build from source

Use the Node and pnpm versions pinned in [`package.json`](./package.json), plus Git and Vite+ (`vp`). Windows packaging also needs the native build tools required by the release workflow.

```sh
pnpm install
pnpm run build:desktop
```

For development:

```sh
pnpm run dev
```

Use a separate home directory for testing so you do not open your daily installation's database with development code. See the [development runbook](./docs/operations/00_development.md).

### Windows releases

The **Windows Release** GitHub Action accepts a stable version such as `0.0.46`, builds Windows x64, and publishes `core-v<version>` with the installer and updater metadata. CI for that exact commit must be green first.

The minimal workflow does not require signing secrets. Unsigned installers may trigger Windows SmartScreen. End-to-end installation and update testing is still required before calling a release production-ready.

## Contributing

Focused fixes, clearer documentation and reproducible bug reports are welcome. Discuss larger changes in an [issue](https://github.com/maloymedika82/Mide/issues) first. See [CONTRIBUTING.md](./CONTRIBUTING.md).

For security reports, use [GitHub private vulnerability reporting](https://github.com/maloymedika82/Mide/security/advisories/new) if available. Do not publish credentials or exploit details in public issues.

## Credits and license

Mide is independently maintained software derived from Up.computer and [T3 Code](https://github.com/pingdotgg/t3code). Independent GitHub hosting does not erase that source history or imply endorsement by upstream maintainers.

The source is [MIT licensed](./LICENSE). The original notices for T3 Tools Inc. and Kirill Gurianov are preserved. Third-party components retain their own licenses. Internal `@t3tools/*`, `T3CODE_*` and `urn:t3:` identifiers intentionally remain compatible. Names and artwork may have separate trademark considerations; see [TRADEMARK.md](./TRADEMARK.md).
