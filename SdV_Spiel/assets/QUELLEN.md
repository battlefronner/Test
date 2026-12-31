# Quellen der Dateien in `assets/`

Stand der Prüfung: Die LICENSE-Datei jeder genannten Ablage wurde gelesen (CC0 1.0 Universal, Gemeinfreigabe). Eine Namensnennung ist nicht nötig, sie erfolgt freiwillig.

## Modelle (`models/`) und Baumbild
Poly Haven, CC0, über die Spiegel `github.com/zuujis-cc0/polyhaven-models-*`. Vereinfacht und verkleinert mit `tools/assets/models.mjs`.

| Datei | Original |
|---|---|
| bett.glb | GothicBed_01 |
| schrank.glb | GothicCabinet_01 |
| kommode.glb | GothicCommode_01 |
| thron.glb | WoodenChair_01 |
| tafel.glb | WoodenTable_01 |
| stuhl.glb | gallinera_chair |
| truhe_tisch.glb | gallinera_table |
| tisch.glb | wooden_table_02 |
| hocker.glb | wooden_stool_02 |
| regal.glb | wooden_bookshelf_worn |
| truhe.glb | treasure_chest |
| fass.glb | wine_barrel_01 |
| eimer.glb | wooden_bucket_01 |
| kiste.glb | wooden_crate_01 |
| kerzen.glb | brass_candleholders |
| laterne.glb | wooden_lantern_01 |
| luster.glb | lantern_chandelier_01 |
| feuerstelle.glb | stone_fire_pit |
| tor.glb | large_castle_door |
| gitter.glb | large_iron_gate |
| bank.glb | painted_wooden_bench |
| felsen.glb | rock_moss_set_01 |
| stumpf.glb | tree_stump_01 |
| stamm.glb | dead_tree_trunk_02 |
| gras.glb | grass_medium_01 |
| strauch2.glb | shrub_03 |
| farn.glb | fern_02 |
| w_estoc.glb | antique_estoc |
| w_schild.glb | kite_shield |
| w_kolben.glb | ornate_medieval_mace |
| w_hammer.glb | ornate_war_hammer |
| w_dolch.glb | ornate_medieval_dagger |
| w_saebel.glb | wooden_handle_saber |
| tex/nadelzweig.webp, tex/nadelbaum.webp | fir_tree_01, fir_sapling_medium (fotografiert mit `tools/assets/laubkarten.cjs`, zusammengesetzt mit `laubatlas.py`) |
| tex/laubkarten.webp, tex/laubbaum.webp | island_tree_01, island_tree_02, jacaranda_tree (fotografiert mit `tools/assets/laubkarten.cjs`, zusammengesetzt mit `laubatlas.py`) |
| tex/kraut.webp | grass_medium_01 (Halme), searsia_lucida, nettle_plant, flower_heliophila, celandine_01 (gleicher Weg); Farn und Gras Eigenbau |

## Oberflächen (`tex/`)
Poly Haven, CC0, über `github.com/zuujis-cc0/polyhaven-textures-*`, `tools/assets/textures.mjs`.

| Datei | Original |
|---|---|
| mauer_*.jpg | stone_wall_04 |
| burg_*.jpg | castle_wall_slates |
| bruch_*.jpg | rustic_stone_wall |
| putz_*.jpg | rough_plaster_brick_04 |
| bretter_*.jpg | brown_planks_03 |
| schiefer_*.jpg | roof_slates_02 |
| ziegel_*.jpg | roof_tiles_14 |
| wiese_*.jpg | forrest_ground_01 |
| schlamm_*.jpg | brown_mud_02 |
| weg_*.jpg | brown_mud_rocks_01 |
| pflaster_*.jpg | cobblestone_floor_07 |
| acker_*.jpg | dry_mud_field_001 |
| platten_*.jpg | stone_pavers |
| dielen_*.jpg | dark_wooden_planks |
| grau.jpg | rock_face (Graustufen, geglättet) |
| rinde_*.jpg | bark_brown_02 |
| laub_*.jpg | forest_leaves_03 |
| fels_*.jpg | rock_face |

## Himmel (`sky/`)
Poly Haven, CC0, über `github.com/zuujis-cc0/polyhaven-hdris-pure-skies`: belfast_sunset_puresky, farm_field_puresky, kloofendal_38d_partly_cloudy_puresky, overcast_soil_puresky, qwantani_moon_noon_puresky (`tools/assets/sky.py`).

## Figuren (`chars/`)
Quaternius (quaternius.com), CC0: Universal Animation Library, Universal Base Characters, Modular Character Outfits, über `github.com/Dallolz/moorfall-assets`. Umgebaut mit `tools/assets/chars.mjs` und `tools/assets/clips.mjs`; Plattenteile sind Eigenbau.

## Geräusche (`snd/fx.mp3`, `snd/l_*.mp3`)
OpenGameArt, CC0, über `github.com/zuujis-cc0/opengameart-sound-effect*`. Geschnitten mit `tools/assets/klang.py`. Verwendete Pakete:

- 100-cc0-metal-and-wood-sfx
- 100-cc0-sfx
- 100-cc0-sfx-2
- 150-combat-sound-effects
- 16-monster-growls
- 20-sword-sound-effects-attacks-and-clashes
- 27-metal-audio-samples-sfx
- 37-hitspunches
- 8-wet-squish-slurp-impacts
- 80-cc0-creature-sfx
- amb-rain-loop-1
- ambient-bird-sounds
- crow
- crow-caw
- crowd-shoutingspeaking-ambience
- different-steps-on-wood-stone-leaves-gravel-and-mud
- door-open-door-close-set
- dripping-water-loop
- fantasy-sound-effects-tinysized-sfx
- female-hurt-grunts-groans
- fireplace-sound-loop
- footsteps-leather-cloth-armor
- grunts-male-death-and-pain
- gunshot-sounds
- horse-trotting
- iron-door
- mild-wind-background-noise
- sea-and-river-wave-sounds
- sound-effects-pack
- zombies-sound-pack

## Weitere Geräusche (`snd/fx2.mp3`)
OpenGameArt, CC0, über dieselben Spiegel (Paket 8, 9, 11, 12). Geschnitten und in der Lautheit angeglichen mit `tools/assets/klang2.py`:
fantasy-weapons-and-apparel-sfx-library, fantozzis-footsteps-grasssand-stone, medieval-sound-effects-weapon-impacts, medieval-sound-effects-weapon-textures, 10-impactshield-blocks, footsteps-0, 42-snow-and-gravel-footsteps, footsteps-leather-cloth-armor, different-steps-on-wood-stone-leaves-gravel-and-mud, 8-wet-squish-slurp-impacts, 15-vocal-male-strainhurtpainjump-sounds, male-gruntyelling-sounds, grunts-male-death-and-pain, birdcricketfrog-and-mosquito-sounds, dog-sounds.

## Musik (`snd/m_*.mp3`)
OpenGameArt, CC0, über `github.com/zuujis-cc0/opengameart-music-*`; nur Lautheit angeglichen. Die früheren errechneten Stücke (`tools/assets/musik.py`) sind ersetzt.

| Datei | Original | Paket |
|---|---|---|
| m_reise.mp3 | medieval-exploration | 59 |
| m_kampf.mp3 | medieval-battle | 59 |
| m_nacht.mp3 | dark-forest-theme | 68 |
| m_gruft.mp3 | ancient-caverns-horror-ambient-loop | 29 |
| m_stadt.mp3 | dark-castle-part-i | 48 |
| m_schenke.mp3 | medieval-the-old-tower-inn | 69 |

## Stimmen (`snd/stimmen.*`)
Maschinell gesprochen mit ElevenLabs (Modell eleven_v4, Stimmen aus der ElevenLabs-Bibliothek), gebaut mit `tools/assets/stimmen`. Es spricht kein Mensch; wer das Spiel weitergibt, muss die Nutzungsbedingungen des eigenen ElevenLabs-Tarifs beachten.

## Programmbibliotheken
three.js r149 (MIT) per CDN; `src/game/lib/GLTFLoader.js` ist eine angepasste Fassung des three.js-Laders (MIT).

## Feine Oberflächen des eigenständigen Programms (`desktop/hd`, dort `assets/hd`)
Dieselben Originale wie unter `tex/`, 2048 statt 1024 Punkte, `tools/assets/textures.mjs … 2k`. Ohne feine Fassung: putz.
