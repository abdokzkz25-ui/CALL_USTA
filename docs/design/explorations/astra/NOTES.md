# Astra — Adım adım, yeniden yola.

A stressed driver answers one clear question at a time, using large choices and a persistent next action.
An eight-stage job timeline expands the current decision; the map appears only while the mechanic travels.
Warm paper, ink typography and restrained orange preserve the palette while giving Usta Çağır a new structure.

## Open the concept

Open **index.html** directly in a browser. Six labelled 390 × 844 phones sit three across on wide screens, two across on medium screens and one across on small screens. The design-system strip follows. All CSS, icons, map and JavaScript are inline. Google Fonts is optional, with a system sans-serif fallback. The only image is `../reference/logo-tr.png`.

This is a disposable HTML concept, not React Native or production code. No real calls, requests, payments, recordings or messages leave the page. Sample data and ETA are illustrative.

## Five structural changes

1. **A request has an order:** Konum → Arıza → Durum → Gönder. Eight large category tiles are visible on the key screen. The dominant map and SOS rings are removed. A working Back action opens the first-step location-confirmation dialog.
2. **One question owns each step:** category tiles, then two large mobility tiles, then the compact summary and optional attachments. Back and the next action stay above a persistent Home / Jobs / Messages / Profile navigation.
3. **Status replaces scattered waiting screens:** Usta aranıyor → Fiyat aralığı → Onay → Yolda → İnceleme → Kesin fiyat → Tamir → Tamamlandı. The current stage expands with its actions; completed and future stages remain visible for orientation. Only the Yolda stage contains a small route card.
4. **Pricing has explicit gates:** KDV-inclusive estimate first, itemised firm price after inspection, a second approval before repair. Fleet mode replaces driver approval actions with “Filo onayı bekleniyor.” Towing is described as a separate job with a separately approved price.
5. **Work is the provider dashboard priority:** large availability card, net earnings tiles, then distance-led offers and large Accept / Decline actions. Welcome removes the blank spacer and groups brand, corridor, three roles and language selection.

## Clickable prototype

- Welcome roles jump to the driver wizard, mechanic dashboard or an additional lightweight tow-dashboard preview.
- Selecting a category highlights it and enables Next; selecting it again clears it. “Emin değilim” is an explicit alternative. Arrow keys move and select inside tile groups.
- Next opens the mobility screen; Yes / No updates the summary. Optional photo / voice actions add simulated attachments without device access. Sending compresses matching into the estimate screen, explicitly identified by a demo toast.
- The fleet checkbox hides independent-driver approval buttons and shows the waiting state. Approve opens tracking. Decline has a confirmation dialog.
- Availability hides offers while offline. Decline removes an offer; Accept opens a repair-range editor (or a separate firm towing-price editor for tow offers); sending it changes that offer to an approval-waiting card.
- Messages and Profile open lightweight dialogs. Contact explains that calls are simulated. Language selection synchronises its selected code across headers; the screen text intentionally stays Turkish. Full translations and Arabic / Persian RTL remain implementation work.
- Future timeline stages are orientation, not completed screens. The six requested screens do not implement inspection, firm quotation, repair, invoice or rating views. The optional tow preview opens a separate firm towing-price form, with destination and heavy-vehicle capacity context; it never uses the repair range form.

## Research and borrowed patterns

Public product pages and component documentation were reviewed, not private app accounts. These informed patterns; no product code, screenshots or component libraries were copied into the mockup.

- **HONK:** https://www.honkforhelp.com/ — request → dispatch → assistance narrative, concise vehicle / issue context and GPS freshness informed the short request and compact job context.
- **Urgently:** https://www.geturgently.com/ — transparent tracking explains who is coming, when they arrive and where they are. Borrowed that information order for ETA, provider identity and the compact route card.
- **Allstate:** https://www.allstate.com/help-support/allstate-mobile and https://www.allstate.com/roadside-assistance/roadside-assistance-faq — direct on-demand roadside entry informed the prominent driver role and short task route.
- **Honda Yanımda, Turkey:** https://yanimda.honda.com.tr/ — roadside requests and remote support informed the clear request entry and contextual contact. This passenger-car product is not a heavy-truck reference for service eligibility.
- **Çekici Hattı, Turkey:** https://www.cekicihatti.com/ — location matching, process notifications and in-app contact informed local context and status communication. Separate towing pricing comes from the brief.
- **GOV.UK question pages:** https://design-system.service.gov.uk/patterns/question-pages/ — one question per page, explicit heading, back action, continue action and progress indicator. Borrowed the interaction principle, not government branding.
- **React Native Paper, open source:** https://github.com/callstack/react-native-paper — button emphasis hierarchy and consistent mobile control anatomy. Astra uses custom styles without this dependency.
- **Tamagui, open source:** https://github.com/tamagui/tamagui and https://tamagui.dev/ui/card — consistent card header / content / footer anatomy and size-based padding discipline.
- **gluestack UI, open source:** https://github.com/gluestack/gluestack-ui and https://gluestack.io/ui/docs/components/button — explicit variants, sizes, disabled states and icon / text composition in one touch target.

## Design system and accessibility

Exact UI tokens: ink #201d18, paper #faf8f3, line #c9c2b3, muted #7a7468, accent #d6531c, accentDark #a83f15, accentInk #ffffff, panel #f1ede2, panelLine #ddd6c6, canvas #e9e4d8. Green #1f9d63 is reserved for live / available states. No extra UI colours, gradients or glass effects. The required supplied logo is retained as provided.

Calculated contrast: white / accentDark **6.20:1**; ink / panel **14.36:1**. Muted / paper is **4.37:1**, muted / panel **3.97:1**, white / accent **4.11:1**. Therefore small secondary text uses ink and primary button backgrounds use accentDark. Muted remains a token for disabled / decorative use; accent is illustrative. Destructive actions use ink, keeping red reserved for errors.

4 px spacing base; 1 px dividers and text metrics are optical exceptions. Controls have 12 px corners, cards 16 px. Interactive targets are at least 44 px tall. Phone content scrolls independently; request actions and bottom tabs remain fixed. The key category screen fits all eight tiles.

Selection uses border, checkmark and colour. Keyboard focus is visible. Controls have named language selects, radio semantics, switch state, current timeline stage and live toast feedback. The native dialog supplies focus containment and Escape-to-close. Reduced-motion preference disables CSS transitions and smooth scrolling. Native validation handles invalid price ranges.

## React Native implementation impact

Read-only context reviewed: src/theme.ts; HomeScreen.tsx, WelcomeScreen.tsx, MatchingScreen.tsx, TrackingScreen.tsx, QuoteScreen.tsx and MechanicDashboardScreen.tsx; supplied Turkish home / welcome screenshots and logo.

- **HomeScreen.tsx:** split the long scroll into request steps with a shared persisted draft. Preserve GPS freshness / accuracy / denied-location handling, manual pin fallback, uploads, submit protection and repository validation. Keep answers and attachments when going back. The prototype location editor is illustrative, not a GPS implementation.
- **Product-rule difference to resolve:** current code sends immobile trucks into towing paths and clears diagnosis categories. This concept follows the requested category-first wizard and keeps mobility separate from towing. Agree dispatch policy before implementation; layout changes must not silently change request type, eligibility or repository routing.
- **WelcomeScreen.tsx:** replace the flexible spacer and existing role composition with compact brand / promise / corridor / role sections. Preserve auth role routing. Use the existing i18n language state; validate Arabic / Persian RTL, translated tile widths and dynamic type.
- **MatchingScreen.tsx + TrackingScreen.tsx:** reuse one JobTimeline with expanded range, fleet-waiting and en-route cards. Preserve polling cleanup, reassignment, cancellation and tow handoff behaviour. TrackingScreen currently documents absent mechanic-location tracking in the schema; show live markers / freshness only when real telemetry is available. The mockup ETA is a fixture, not a claim about existing capability.
- **QuoteScreen.tsx:** render the firm quote in the same timeline shell. Preserve non-negotiable final pricing and fleet gates. Show parts, labour and travel lines plus VAT-inclusive total before approval. Keep towing and repair job records and prices separate. Follow completion with invoice and rating.
- **MechanicDashboardScreen.tsx:** keep availability persistence, pool polling, location pings, earnings definitions and claim semantics. Change their presentation to the switch card, earnings tiles and stacked offers. Claiming and sending a range must honour atomicity and race handling. Tow providers can reuse the shell, but need their own firm-price form, destination and vehicle-capacity fields.
- **Shared UI / navigation / theme:** add StepProgress, SelectionTile, StickyActionBar, JobTimeline, StatusCard, CompactTrackingCard, OfferCard and BottomTabs. Reuse existing icon / i18n infrastructure. Keep colour values and introduce size / type tokens as needed. Wire safe areas, keyboard-safe forms, screen-reader announcements and active-job recovery across tabs.

## Verification and limits

- Both deliverables were written only inside docs/design/explorations/astra/. Neither application directory was modified.
- Read-back checks confirm one inline script, no external script tags, exact logo path ../reference/logo-tr.png, six phone declarations, eight problem categories and eight timeline stages.
- Contrast ratios were calculated from the literal palette values.
- The terminal helper failed to start and computer / browser access was unavailable. The files were created through the available local filesystem runtime. A real-browser render or interaction test could not be run; layout and interaction paths were reviewed from source. This is ready for browser review, not a browser-tested build.
