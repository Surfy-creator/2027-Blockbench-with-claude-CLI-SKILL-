# Blockbench + Claude Code: CLI + skill (no MCP tools in context)

Drive [Blockbench](https://www.blockbench.net) from Claude Code through a small shell CLI and a skill,
instead of registering the Blockbench MCP server in Claude Code.

**Why.** The [Blockbench MCP plugin](https://github.com/jasonjgardner/blockbench-mcp-plugin) exposes
149 tools. With a project open, its tool list is about 114 KB (~30k tokens of schemas). With this
CLI, Claude only reads what it asks for: `bb list cube` (a few lines), `bb schema place_cube` (one
schema), then the call. All features stay available.

## Contents

| File | Role |
|---|---|
| `bb.mjs` | CLI (Node 18+, no dependency): talks to the plugin's local HTTP endpoint |
| `skills/3d-blockbench-cli/SKILL.md` | Claude Code skill: when and how to use `bb`, token-saving rules |

## Install

1. Blockbench desktop → *File › Plugins › Load Plugin from URL* →
   `https://jasonjgardner.github.io/blockbench-mcp-plugin/mcp.js` (keep Blockbench open while working).
2. Copy `bb.mjs` to `~/.local/bin/bb.mjs`.
3. Copy `skills/3d-blockbench-cli/` to `~/.claude/skills/3d-blockbench-cli/`.
4. If you had added the MCP server to Claude Code, remove it: `claude mcp remove blockbench -s user`.

## Usage

```sh
node ~/.local/bin/bb.mjs list [filter]          # tools available in the current Blockbench state
node ~/.local/bin/bb.mjs schema <tool>          # parameters of one tool
node ~/.local/bin/bb.mjs <tool> '<json>'        # call it (or @args.json)
node ~/.local/bin/bb.mjs resources validator     # resources: validator, live .bbmodel, nodes, textures
node ~/.local/bin/bb.mjs read validator://status  # read one (long/binary content saved to a file)
node ~/.local/bin/bb.mjs prompts                  # the plugin's prompts; bb prompt <name> '<json>'
node ~/.local/bin/bb.mjs reset                    # forget the cached MCP session
node ~/.local/bin/bb.mjs capture_screenshot '{"max_size":768,"format":"jpeg"}'
# -> [image] <temp>/bb-cli/capture_screenshot-....jpeg
```

Endpoint: `http://localhost:3000/bb-mcp`, override with `BB_MCP_URL`.

## Example

[`examples/claude-mob-forge-1.20.1`](examples/claude-mob-forge-1.20.1): a GeckoLib mob for Forge
1.20.1 modelled entirely with `bb` (Blockbench source, exported geo/animation, Java code, and a
ForgeGradle 7 fix for dependency mixins in dev runs).

## Security

- The plugin's endpoint has no authentication and listens on loopback only; never expose it.
- Uncheck **risky eval** in Blockbench settings unless you need arbitrary JS evaluation.
