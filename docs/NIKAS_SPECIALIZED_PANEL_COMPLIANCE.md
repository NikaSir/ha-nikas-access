# NikaS Access — NikaS UI v2.2 / Shell v2.1 compliance

Runtime: `/dashboard-access-v1/home`  
Production bundle: `custom_components/nikas_access/frontend/nikas-access-panel.js`

Canonical [UI v2.2 and compact indicators §8.1](https://github.com/NikaSir/ha-contract-generated-ui/blob/29cd360db7e505f685cd39d85ff07eae84fd660a/docs/NIKAS_SPECIALIZED_PANEL_UI_STANDARD.md#81-compact-connection-and-freshness-icons).

| Requirement | Status |
| --- | --- |
| Host-bound root; no browser-window fixed shell | PASS |
| Header `60px` plus effective top safe area | PASS |
| One `minmax(0,1fr)` work viewport | PASS |
| iOS capture-phase boundary guard; no Home Assistant pull-to-refresh/outer scroll | PASS |
| Bottom Tab Bar `64px` plus effective bottom safe area | PASS |
| Work frame `1280px`; gutters `12 / 16 / 24px` | PASS |
| Four internal destinations only | PASS |
| Declared title parent `/home/overview`; Navigation v1.3 | PASS |
| Combined UI and integration versions, including at 320px | Chromium production-bundle check |
| Refresh Action Contract v1.3: colors, animation, timing, result and retry | Chromium production-bundle check |
| Gate connection and position freshness §8.1 | Chromium production-bundle check; freshness is unknown without verified device receipt time |
| Refresh disconnect cleanup and reduced-motion behavior | PASS |
| Peer-device status lamps | N/A — no peer selector in Access |
| One-shot hand-off rejects missing, expired and future timestamps | PASS |
| Autonomous deterministic production bundle | PASS |
| Domain entities, state truth and command safeguards preserved | PASS |
| Phone portrait and landscape in a live Home Assistant host | PENDING USER ACCEPTANCE |
| Tablet portrait and landscape in a live Home Assistant host | PENDING USER ACCEPTANCE |
| Laptop with Home Assistant sidebar expanded and collapsed | PENDING USER ACCEPTANCE |

The pending rows are release observations, not assumed passes. They are completed
only after the merged HACS version is checked on the user's actual clients.
