# ruflo-swarm

Distribution repo for the **ruflo-swarm** Freebuff skill: a Queen-led multi-agent orchestration CLI with SQLite shared memory, file-claim conflict detection, independent QA gates and a read-only live dashboard.

The skill package is stored packed (`pack/part-NN.txt`: Brotli-compressed JSON of the skill files, split into text parts). `bootstrap.mjs` downloads the parts, verifies the SHA-256 checksum and unpacks them into `<project>/.agents/skills/ruflo-swarm/`.

## Install

From a project root (Node 22.5+):

```sh
curl -fsSL -o bootstrap.mjs https://raw.githubusercontent.com/lccoull/ruflo-swarm/main/bootstrap.mjs
node bootstrap.mjs
```

Or with the Freebuff account skill `ruflo-swarm`: save its bundled `bootstrap.mjs` to `.agents/skills/ruflo-swarm/bootstrap.mjs` and run it.

Options: `--dir <dir>`, `--global`, `--force`, `--help`. The result has the skill layout (`bin/`, `lib/`, `dashboard/`, `scripts/`, `SKILL.md`, `package.json`). Tests and the `references/` docs are not packed.

## After install

```sh
node .agents/skills/ruflo-swarm/bin/swarm.mjs doctor
node .agents/skills/ruflo-swarm/bin/swarm.mjs init "<objective>" --accept "<criterion>"
```

Built and verified with the ruflo-swarm 281-check self-test. License: see `LICENSE` inside the packed package.
