# Version 2 onboarding

The redesign uses the supplied logo and icon, Gochi Hand for the splash wordmark, DM Sans for onboarding, and #0892FF / #FD85DF gradients. Shared controls and a single draft model serve the entire setup flow. Existing app tabs are intentionally unchanged.

## Run

- `npm install`
- `npx expo start --go --tunnel` for a phone preview (requires a compatible Expo Go version, internet access, and the development server to stay running).
- `npx tsc --noEmit`
- `node tests/onboarding-storage.cjs`

## Behavior

Splash fades into welcome for new users. Setup collects name, optional events, up to three habits with independent weekdays (Monday = 0), an optional annual theme, and up to five optional goals. The year defaults to the upcoming calendar year. All entered habits require at least one weekday. Schedules are saved only; no notifications are scheduled.

Draft changes save after a short pause, and Next explicitly waits for saving. Back preserves input. Successful completion writes answers to dedicated keys and existing name/goals/events keys used by the original tabs, then sets the existing onboarding-complete flag. Existing journal and task keys are not modified. Existing events are merged by ID. A save failure leaves setup open for retry.

## Cloud recovery is not connected

All answers remain local. Reinstall recovery requires a separately configured cloud service with login, private per-user records, private media storage, and tested backups/restoration. Google or Apple login alone does not store these answers. This integration was deferred by the user.

## Preview limitations

Expo Go's own installed icon cannot be replaced by project configuration. The supplied icon is configured for native builds and web; a rebuilt APK is required to verify the launcher icon and native launch screen. The animated splash inside the app works in Expo Go. Already-onboarded standalone app users go to their existing home after the splash; the original tab designs are pending separate designs.

For a full setup preview without deleting existing records, open the `/onboarding/welcome` route. Expo Go and the installed standalone APK have separate app data.

## Validation and remaining work

TypeScript checks, Android production bundle export, and the storage regression checks pass. The mobile-sized web preview was exercised through event creation, independent habit weekdays, Back, page reload/draft restoration, theme, a single goal, and successful completion. Native device appearance still needs user review in Expo Go; native launcher/splash need a rebuilt APK.

The public Expo tunnel timed out twice in this environment. Use `npm run preview` for the same-Wi-Fi QR; `npx expo start --go --tunnel` can be retried when the tunnel provider is reachable. Keep the server running while previewing. The project is on Expo SDK 54 and needs a compatible Expo Go client.

Dependency audit currently reports 52 advisories, including critical transitive dependencies `cross-spawn`, `shell-quote`, and `tar`. These require a separate dependency maintenance pass; no blanket or breaking `npm audit fix --force` was applied. Expo CLI also recommends SDK-compatible patch updates for Expo, constants, font, and router. The app has not been declared security-audited or ready for public release.

## SDK 59 upgrade

Upgraded Expo to SDK 59, React Native to 0.89, React to 19.3, and aligned Expo/native dependencies with the SDK compatibility list. Updated ScrollView ref typing, tab icon color handling, and the image picker media-type option. Updated the storage test mock for TypeScript 6 module interoperability. SDK dependency check, TypeScript, storage regression checks, and Android export pass. Preview runs on the same-Wi-Fi address shown by Expo CLI. Earlier SDK 54 compatibility notes above describe the original implementation and are superseded by this upgrade.

## SDK 58 Expo Go preview

Downgraded the project from SDK 59 to SDK 58 to match the user's installed Play Store Expo Go client. All supported dependencies are aligned with SDK 58's bundled compatibility list, including React Native 0.88.2. The SDK 59 note above is historical; SDK 58 is now the active target. TypeScript, storage regression checks, and dependency compatibility checks pass.

## Developer onboarding review

Development mode (including this Expo Go preview) starts at welcome after the splash, retaining saved answers while resetting the review to its first step. A development-only Skip onboarding control on welcome and question screens opens home without marking setup complete. Release builds retain the normal completion check: new users onboard once, and completed users go home on subsequent launches. The skip control is absent in release builds.

## Home design and daily interactions

Home now follows the supplied blue/pink reference: saved name, the requested static quote, Monday-first current dates, habits scheduled during onboarding, daily tasks, and a completion ring. The week strip is display-only. A date fills only when every scheduled habit is complete; adjacent completed days share a gradient, and missed/unscheduled days leave a gap. Swipe right or tap a habit to complete it; swipe left or tap again to undo. Long press a habit to confirm removal. Past saved schedules are retained as snapshots so later deletions do not rewrite completed history. Removing habits also clears their onboarding draft slots so replaying setup does not resurrect them.

The add-task button opens a black bottom sheet. Enter one task, add subtasks with Plus, and choose a tag/color with the color dot. Tap an existing task label to edit. Clearing a populated name with backspace removes that task/subtask; main-task deletion also removes its children. Long press saved tasks/subtasks for a delete confirmation. Completing a parent completes its children; completing all direct subtasks completes the parent. The ring counts completed parent tasks, with its arc showing the fraction completed. Writes finish before the UI shows success, overlapping mutations are blocked, and errors provide retry behavior. Daily keys retain compatibility with existing task records. New day detection runs on resume and periodically while open; open editors retain their original date.

Four navigation items are shown: Home, Calendar, Logs, Profile. As explicitly requested for this round, only Home is redesigned. Calendar is a placeholder, while Logs and Profile retain their previous screens. The old Tasks route redirects Home instead of maintaining duplicate task UI. Icons use Lucide React Native subpath imports, avoiding bundling the whole icon catalog.

Validation: TypeScript, onboarding storage checks, daily state regression checks, Expo dependency compatibility, and Android production bundle export pass. A phone-sized web preview verified task creation, tag/subtask editing, task and habit completion, persistence after reload, and the sheet layout. Native swipe/long-press and keyboard behavior still need device review. The quote rotation dataset, calendar/profile redesign, cloud sync, and photo durability work remain separate.

## Reusable tags and placeholder tabs

Color/tag names now persist independently from tasks and survive task deletion. Existing saved task tags seed the dictionary on first use. New task sheets fill the default color's saved name, and selecting another color restores its associated name; naming or renaming a color is saved with the task. Existing tasks retain their own labels. Failed tag loading blocks submission instead of overwriting the saved dictionary.

The completion ring now shows rounded completion percentage (0% with no tasks), and the quote uses DM Sans Bold. Calendar, Logs, and Profile use one shared placeholder component. Existing journals, media references, goals, and profile storage are not deleted or migrated. Those features are temporarily unavailable through the placeholder tabs until their redesign.

Checks: TypeScript and daily regression tests pass, including migration/reuse of tag associations and retention after task deletion. Browser checks verified automatic tag recall and both placeholder tabs.

## Obsolete tab code cleanup

Removed unused event/goal storage helper modules, obsolete name/profile writers and date helper, and direct dependencies for the old photo picker, image component, circular chart, and icon library. Calendar/Logs/Profile routes contain only shared placeholder rendering; their prior data loaders, editors, media selection, and progress controls are absent from source. Onboarding still saves its event, goal, theme and profile answers, and Home retains its required storage. Existing device records and media files are not erased.
