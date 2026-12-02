# Example: Claude Mob (Forge 1.20.1 + GeckoLib)

A peaceful mob shaped like the Claude spark, modelled in Blockbench entirely through `bb`
(no MCP tools in Claude's context), animated with GeckoLib.

| Path | What |
|---|---|
| `blockbench/claude_mob.bbmodel` | Blockbench source (format `geckolib_model`) |
| `src/main/resources/assets/claudemob/geo/entity/claude_mob.geo.json` | geometry exported with `bb geckolib_export_model` |
| `src/main/resources/assets/claudemob/animations/entity/claude_mob.animation.json` | idle animation, `bb geckolib_export_animations` |
| `src/main/java/...` | entity (`PathfinderMob` + `GeoEntity`), renderer, spawn egg |

Build: JDK 17, `./gradlew build` → `build/libs/claudemob-1.0.jar` (needs GeckoLib 4.8+ at runtime).
Run: `./gradlew runClient`, then the spawn egg is in the Spawn Eggs creative tab.

## ForgeGradle 7 note: dependency mods with mixins in dev

`runClient` crashes with `Critical injection failure ... m_118506_` when a dependency (GeckoLib)
ships SRG-named mixin refmaps while the dev game runs with official names. `build.gradle` fixes
it: the `srgToOfficial` task writes an SRG → official mapping file and the runs pass
`mixin.env.remapRefMap` / `mixin.env.refMapRemappingFile` (look for "Remapping refMap" in the log).

The Claude name and logo belong to Anthropic; this is a personal test model.
