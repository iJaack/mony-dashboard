# Pattern 24: Le parentesi del tesoro

## 1. Context and scope

- Mony public read-only dashboard, one static page; Builder owns engineering handoff. Applies to Holdings, Limits and Signals in the web surface, with Duo and desktop review sizes.
- No repository `AGENTS.md`. Guidance: README Design, synthetic fixtures README, public schema and Pages workflow. Source of truth: approved Pattern 24 v1.1 and Portfolio OS Decisions record `430b9044-7cf8-8192-9f82-f213c3e59052`.
- Readers should be able to compare a number with its governing limit in place and find the corresponding rule without hunting for it. No transactions, production data changes, new analytics, API/cache changes, migrations, or changes to numbered chapters, totals, Largest line, allocation notes, trim, gas, or movement. No 04.x addresses.

## 2. User stories and acceptance

| ID | As a … | I want … | So that … | Observable acceptance criteria | Verification, including failure or recovery |
| --- | --- | --- | --- | --- | --- |
| US-01 | ledger reader | each governed reading next to its limit | I can compare without searching | A single narrow space before an intact `(cap …)`, `(pause …)`, `(escalate …)` or `(buy level …)` at L1–L3, H1 and S1; original value types retained; no pair on missing inputs, gas, or unrelated readings. Holdings selects at most one rule by highest absolute utilization. | Unit formatting and policy tests, VM renders across within/over/missing cases, synthetic-only review. |
| US-02 | ledger reader | an over-limit cue on the value alone | I can scan warnings without mistaking the limit for the warning | Fail token on the value only; bracket stays ink-2. Cap flags authoritative, drawdown inclusive, buy price strictly above (not badge-dependent). Existing notes and glyphs remain. | Boundary and VM tests, token contrast matrix; pixel verification deferred to browser QA. |
| US-03 | ledger reader | a stable rule address | I can cite a rule | 03.1 T1, 03.2 T2, 03.3 sAVAX, 03.4 Satellites and 03.5 Buy at left, in DOM order, anchored `r-03-1` through `r-03-5`, unchanged rule text. | Static HTML contract, all five entries and fragment IDs. |
| US-04 | ledger reader | a direct native link from a governed asset | I can find its rule and return with Back | `→ 03.x` on the Holdings name line, `→ 03.5` between Signals name and badge; no link without usable subject and limit. Target is visibly washed below top bar and above dock, with focus on the row. | VM link render/refresh, fragment/CSS contracts and independent synthetic browser click/back/deep-link check. |
| US-05 | keyboard and screen-reader user | named pairs, destinations and obvious focus | the relationship is usable nonvisually and without colour | Expanded percent/USD/minus and state words; link names `Go to rule 03.x`; destinations read `Rule 03.x`, tabbable links with visible Forma focus, focused destination on navigation. | Text and HTML contracts plus synthetic browser focus and accessibility tree verification. |
| US-06 | reader using a narrow or enlarged display | pairs that reflow as a unit | I can read without clipping | Whole bracket, never ellipsized or split, 44×44 CSS px link targets, proper wraps/alignment at 466×678, 669×951, 1440×900, 2560 width, and at 200% zoom. | CSS contract and independent synthetic capture/layout matrix. |

## 3. Design system and interface inventory

Reuse vendored Forma 2.2.0 tokens and the site's actual typography, figure render and timing, rules rows, signal cards, gauge and focus convention. No shared or vendor change. The existing limit notes and gauges cannot attach a reference directly to a reading. The pair and fragment link are Mony-local compositions.

| Screen/surface | Story IDs | Reuse | Layout and adaptive rule | Gap addressed |
| --- | --- | --- | --- | --- |
| `/#rules`, sAVAX hero and two drawdown rows | US-01/02/05/06 | `.jk-big`, existing count, `.gauge` | 17px hero / 14px drawdown reference, baseline alignment. At 669px the 278px gauge columns wrap bracket beneath the right-aligned value; 426px folded gauge fits inline. A three-digit hero can wrap at 314px. | Animation updates value only, with the reference updated on the same render. |
| `/#rules`, Treasury rules | US-03/04/05/06 | `.jk-rows`, label tokens, floating bar/dock clearance | First column ~4ch, 12px gap, 12.5px bold. Under 340px container width address/name/value stay on top and description moves below. | Native anchor plus edge-fading wash, no animation. |
| `/#holdings`, asset label/details | US-01/02/04/05/06 | JaackFigure, venue/details and history alternative text | 12.5px bracket. 182–207px Duo-open label separates Balance and Weight; folded 426px keeps one line if it fits. Align inline opening parentheses in wide layouts. | Named link at label's right, not in the USD reading. |
| `/#signals`, Price and card head | US-01/02/04/05/06 | Existing card, price, timestamp, badge | 14px bracket fits inline where available; under the price at 133px Duo-open and 169px wide-grid cells, above timestamp. | Named link before badge. |

Visual checks span Light/Ombra, normal/reduced motion and 200% zoom. Text threshold 4.5:1 and meaningful marks 3:1. Touch target uses transparent space, not larger text. Inputs are existing `allocation`, `drawdown`, `prices` and valuation rows; no contract changes. All QA uses synthetic snapshots, including within, over and missing cases.

## 4. Navigation, states, and controls

| Screen/current state | Entry point or control | Trigger/conditions | Result and feedback | Recovery or back |
| --- | --- | --- | --- | --- |
| Holdings, usable cap and weight | `→ 03.3` or `→ 03.4` | Click, tap or Enter | Native fragment; destination row focused and washed while hash is present. | Browser Back and direct/repeated fragment navigation remain native. |
| Signals, modeled and finite price/limit | `→ 03.5` | Click, tap or Enter | Same, for Buy rule; badge is independent. | Browser Back, no custom history. |
| Any bracket location | Passive reading | Valid value and limit, within or over | Compare visibly or via spoken pair with required state words. | On missing/unmodeled input, original fallback or plain number, no link or pair. |
| Initial load, empty, offline or partial data | Existing page | Existing local JSON loading/failure handling | No incomplete reference, error shell or new request. | Existing reload path. No account or permission state. |

## 5. Measures and open decisions

- Acceptance evidence: story-labelled regressions and SPEC v1.1 §9; no quantitative adoption target. Verify CSS computed geometry, focus and accessibility independently on Builder's approved browser lane. No browser here.
- U+202F follows the approved markup and Builder brief, rather than the U+2009 prose. Flag for Designer review. D1 remains approved review scope, no behavior decision outstanding.
- Readiness: approved for development by Giacomo on December 8, 2026. Local candidate only; revert local commits if needed. No push, pull request, merge, or deploy.
- Execution slices: baseline, pure policy/markup red-green, destinations and visual contracts red-green, renderer and repeat-render red-green, fixture-only red-green, final Testlab gates and handoff.

## Round 2, PR 13 Designer review

Implement the supplied prototype from `FIX-ROUND-2.md`, not a new design. Scope remains the static dashboard with synthetic fixtures and a local-only candidate.

| Review item | Story | Acceptance and verification |
| --- | --- | --- |
| Drawdown baseline and bracket | US-06 | Label's first baseline matches the value; wrapped brackets are right-aligned, while brackets stay inline when space permits. Grid starts at 260px of container width. CSS contracts locally; Builder rechecks 233, 669 and 2560px. |
| Holdings details | US-06 | Balance and Weight stay inline where each row fits; only split rows reserve the aligned number width. Re-evaluate after rendering, resize and font readiness. CSS and VM lifecycle tests locally; Builder rechecks the supplied width sequence. |
| Signals spoken separator | US-05 | A hidden comma precedes the dated quote only when there is a price reference, within or over; no change without the pair. Renderer VM locally; Builder rechecks the accessibility tree. |

## Round 3, PR 13 Designer review

US-06, SPEC v1.2 Condition 1: use a 5ch start-aligned weight number on split Holdings rows so `Weight` keeps its normal space and the opening brackets still align. The existing style contract guards the exact split-only declaration and rejects 6ch. Builder verifies glyph spacing and bracket alignment on the local candidate with synthetic fixtures. One-line rows and U+202F are unchanged; Condition 2 (600px label block) is deferred.

## Round 4, PR 13 Designer review

US-06 supersedes Round 3: Holdings weights use their natural width even on split rows. Keep normal spacing after `Weight` and only U+202F before the bracket; accept the roughly 8.1 px earlier opening bracket for one-digit split weights. The style test guards against a reserved width or alignment override. Builder checks rendered spacing with synthetic fixtures; the split behavior and deferred 600px label issue are unchanged.
