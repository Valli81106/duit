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
