# CONNECT YES/NO BRIDGE v0.1

Marker: v-connect-yes-no-bridge-v0.1. Base: 630b145a. Draft for family review. Not merged.

Connecting a mind (Ollama, LM Studio, a mind inside the browser, or a cloud key) is one door of yes/no cards. A saved mind is never switched by automatic code. The old doors point at that one door.

## Proof on 630b145a, before the guards

Smoke `docs/scripts/smoke-connect-yes-no-bridge-v0.1.js`, real functions, Ollama `/api/tags` stubbed with two models and a helped Bridge answering `/bridge/health`.

S1 is `FLAutoModel.onTabChanged`. S2 is `flRememberHelpedBridge`, `resolveOllamaBase`, and `FlConnect.probe` / `preferHelpedBridge`. S3 is `handleLocalToggle(false)` and `handleLocalToggle(true)`.

- lmstudio: S1 flipped storage and state to ollama (auto). S2 flipped all three writers. S3 false flipped. S3 true kept lmstudio.
- browser: S1 flipped. S2 flipped. S3 false flipped storage and state. S3 true kept storage `browser` and set state to ollama.
- openai-compat-local: S1 flipped. S2 flipped. S3 false flipped. S3 true kept storage and set state to ollama.
- groq: S1 did not flip. S3 did not flip. S2 did flip storage and state to ollama. S2 is the only automatic path that flipped a cloud mind.
- ollama: auto-pick still ran. Left as it was.

The same three guards were applied because the same lines flip a saved local mind. S1's guard does not add a cloud-only writer.

## What this brick uses

The Bridge binary, the Desktop proxy, the Play lab cards, the Connect panel, `FlConnect.scanLocalDoors`, the Get another model dialog, Browser AI, and `openProviderModal({ keyDoor: true })`. Nothing here rebuilds them.

The Bridge carries Ollama only. It does not carry LM Studio.

## Doors

| Door | Old target | New target |
| --- | --- | --- |
| #aiSetupBanner Open Connect | FlConnect.open or the Connect tab | flConnectDoor('banner') |
| Play lab toggle | FlConnect.open or the Connect tab | flConnectDoor('toggle') |
| Settings, a mind at home | FlConnect.open or the Connect tab | flConnectDoor('settings') |
| settingsSetMode local | the Connect tab | flConnectDoor('settings') |
| Connect card Open Connect | FlConnect.open or the Connect tab | flConnectDoor('card') |
| Local AI toast accept | FlConnect.open | flConnectDoor('toast') |
| Desktop first-run Yes | flOpenConnectWizard('allowed') | flConnectDoor('desktop') |
| Provider hero | the Connect tab | flConnectDoor('hero') |
| flAutoConnect force | the Connect tab | flConnectDoor('auto') |
| First-run local pick | FLWizard.open | flConnectDoor('welcome') |
| Status tap, no mind | FLWizard.open | flConnectDoor('cors') |
| Quick Connect Open Connect | FlConnect.open or the Connect tab | flConnectDoor('quick') |
| Suggestion banner Yes | FlConnect.open, and it wrote the dismissed key | flConnectDoor('found'), no dismissed write |
| flPlayGateProvider | Connect tab first | flOpenConnectPlay('gate') first |

Left in place: FlConnect.open itself, the More card, the #connect deep link, the retry-mount scripts, "Or set this in Connect", and the Use channel tap (`flUseBridge` may still write the provider).

## What is not done

- Phone: no yes/no door for reaching a computer's Ollama from a phone. `--share` is the named opt-in for the local server, and the warning says anyone on that WiFi could open the page and use Ollama through it.
- LM Studio through the Bridge. That needs a new Bridge release.
- A signed Bridge or signed Desktop pack. macOS quarantine stays as written on the install page.
- The one-click abliteration door. That is a different brick.
- quickConnect still writes `fl_api_key` in plain text. Flagged, not changed.
- webSecurity:false on the Desktop main window. Pre-existing, not changed.
- The Gathering's "Find local minds" stays Ollama-only. Those twin files were not edited.
