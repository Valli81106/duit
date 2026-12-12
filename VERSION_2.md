Current local backup and APK-update workflow: see [BACKUP_AND_RELEASE.md](BACKUP_AND_RELEASE.md). Local backup requires no account. The cloud sections below describe the existing optional Supabase groundwork; the backup controls now open the local backup screen.

# Duit version 2

## Preview and checks

The app targets Expo SDK 58. Run `npm ci`, configure `.env.local` from `.env.example`, then `npm run preview`. Scan the terminal QR with a compatible Expo Go client on the same Wi-Fi. The development server must stay running. A public tunnel can be started with `npx expo start --go --tunnel` when ngrok is available.

Run `npm run typecheck`, `npm run test:storage`, `npm run test:daily`, and `npm run test:journal`. Produce a native JavaScript bundle with `npx expo export --platform android`.

## Current screens

The branded animated splash and onboarding use the supplied artwork, Gochi Hand, DM Sans, blue #0892FF, and pink #FD85DF. Setup offers zero to three habits with outlined weekday choices and saves name, events, annual theme, and goals. Existing habits added later are preserved when replaying setup. Habit weekdays are stored without scheduling notifications. Development builds replay onboarding with a Skip onboarding option; release builds onboard once.

Home's plus sheet defaults to Task and includes a Habit segment for a name and independently selected weekdays. Habits created after onboarding start on their creation date. Long press tasks, subtasks, or habits for removal; swiping a habit completes it. Habits use pink for pending and lighter pink with a strike-through and check for completed. Pending tasks use dark bold text; completed tasks use lighter text with a dark tick and a thicker per-line strike on native, with double strike-through in the browser preview. Unfinished tasks carry forward until completed or deleted. Completed tasks stay crossed out on the completion day and disappear from Home the following day, while their history remains available for the completion total. A versioned task ledger imports existing dated lists and prevents deleted/completed tasks from reappearing. The Monday-first week strip remains a progress display for all scheduled habits completed that day. Daily quotes use the supplied 80 unique quotes in a deterministic shuffled order, repeating after the list is exhausted; reloads keep the same local day's quote.

Profile displays the saved annual theme, up to five editable goals, the longest consecutive-day streak with at least one habit completed each day, and the lifetime total of completed top-level tasks. Its Wheel of Life starts with six sections, supports 2–12 named/colorable sections with ten levels each, and stores an immutable dated snapshot for every review. Earlier reviews are browsable, and the next review date is one calendar month after the latest review, clamped to the end of shorter months. Home prompts for an overdue monthly review on focus/resume; Review opens the wheel editor, and Remind me tomorrow suppresses the prompt for the local day. Local encrypted backup/restore includes the task ledger and all wheel reviews. The splash and completion screens share a full-screen moving blue/pink gradient with a six-second round-trip animation and respect reduced-motion preferences.

Logs open today with a pink gradient and #000DFF text. Text autosaves after 350 ms and flushes on blur, navigation, and backgrounding. The header supports previous/next controls and horizontal swipes. Past days are strictly view-only, with no text editing, photo addition, or photo removal. Photos are copied into permanent app documents on native, displayed as overlapping tilted cards, and recorded individually during a multi-photo import. Tap a photo to open the full-screen gallery, swipe between photos, or use the navigation arrows. Today’s photos can be removed with confirmation; the removal autosaves and updates the calendar thumbnail. Earlier immutable revisions and their photo bytes remain retained for recovery. Text and photo content have a reduced left inset. New-day detection runs on resume and periodically while open.

Kalendar starts in December 2026 with Monday-first dates. It loads one month at a time using an indexed date query. A date with a photo shows only the image, without a number overlay. Today always has a pink outline. Event dates use the first event’s color as their circle fill and white numbers; additional event colors remain visible as dots. A selected day other than today has a blue outline. Photo dates retain the photo above the event fill. The year sits above the month, the arrows align with the month name, header spacing is reduced, and the larger pink add-event action sits at the top-right; editable event rows appear below. Read opens the selected day's journal.

The bottom navigation is a floating glass-style capsule with persistent labels, selected-tab highlighting, safe-area spacing, and 48-point-or-larger tab targets. It uses native Expo Liquid Glass when available on iOS 26+, a translucent gradient material on Android/older iOS, and backdrop blur on web. Reduce Transparency uses an opaque background where the platform exposes that setting. Actual native glass appearance needs an iPhone check. The design follows Apple’s tab bar and materials guidance (https://developer.apple.com/design/human-interface-guidelines/tab-bars and https://developer.apple.com/design/human-interface-guidelines/materials).

Lucide icons use individual imports. Shared journal, calendar, photo, persistence, and cloud modules avoid separate implementations of the same records.

## Storage and recovery

Native journal records and append-only revisions use SQLite with WAL, full synchronous writes, and transactions. Photo metadata stores stable relative filenames; photo bytes live in app documents, outside the picker cache. Web previews use IndexedDB and persist photo bytes as blobs. Original legacy AsyncStorage entries are retained during migration. Missing legacy photos remain flagged with their original URI for recovery attempts.

The live Supabase project is `bcbinxlsymawoqjnrqyw` in the Duit organization. This machine's `.env.local` contains its public URL and publishable key and is ignored by Git. Another checkout or build environment must provide both EXPO_PUBLIC variables. Never put a service-role/secret key in the app.

Backup controls in Logs, Kalendar, and Profile now open the local encrypted backup screen; no sign-in is required. The Supabase client/schema remain available for previously connected sessions, but the former email sign-in modal is no longer exposed. See BACKUP_AND_RELEASE.md for current backup and restore instructions.

A device is bound to one account to prevent mixed-account records. Local work remains available offline, including after session expiry. When signed in, the app retries queued revisions on changes, foregrounding, and periodically. Photos upload before the journal revision is marked backed up. Each immutable photo has an account-prefixed UUID path. A failed upload leaves its local revision pending.

On a new installation, signing in restores cloud journals/events and saved Home/onboarding state. Cloud profile/settings replace fresh setup answers once per installation; a SQLite snapshot retains the prior local values. Later launches preserve offline edits. Pending journal edits are not overwritten by cloud reads. This is intended for personal use; simultaneous editing on multiple devices has no conflict-resolution UI. Revision histories retain earlier contents, but recovering an earlier revision currently requires developer support.

## Live backend and security

The schema is recorded in `supabase/migrations/20261211170759_private_journals.sql` and was applied through the dashboard SQL editor. Dashboard application does not automatically register CLI migration history; reconcile migration history before adopting CLI deployment on this existing project.

The three version tables have row-level security and authenticated owner-only select/insert policies. Latest-record views use security_invoker. Clients cannot update or delete version rows. The private journal-photos bucket restricts access to the authenticated account's folder and allows image formats up to 25 MB. Native sessions use chunked SecureStore; web preview sessions use browser storage. Journal content is private under database/storage policies, but is not end-to-end encrypted. Anyone with project administrator access can access its records.

Verified live: anonymous API access is blocked; a rolled-back two-account SQL test confirmed owner isolation; views use security_invoker; the photo bucket is private. No security advisor findings were present; fresh-table unused-index notices are expected. Run `node scripts/check-cloud-access.mjs` to repeat public-key denial checks. This is scoped validation, not a full security audit.

## Backup limits and independent copies

Local app documents and SQLite are removed by uninstalling. Cloud recovery protects only data that has finished uploading. Wait for a completed cloud backup before deleting the app. A real sign-in, photo upload, and reinstall/restore test on the user's phone is still required; automated synchronization tests use a simulated backend.

Supabase sync is not an independent disaster-recovery backup. Provider database backups alone do not include Storage object bytes. `scripts/backup-supabase.mjs` exports all three version tables and photo files, checks referenced photos and SHA-256 hashes, and writes a completion manifest. Run it only in a trusted server/desktop shell with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set, and pass a destination on an independent encrypted drive. Never commit exports or privileged credentials. No independent backup schedule or destination has been configured. Avoid editing during export because separate API reads are not a single transactional snapshot. Exports do not include Auth users and are not a complete project clone; restoration needs the appropriate account mapping and a tested recovery procedure.

## Verification and remaining review

TypeScript, onboarding/daily/journal regression checks, native bundle export, and live anonymous-denial checks pass. A phone-sized web preview verified autosave across navigation/reload, overlapping photo persistence, the calendar thumbnail, and strictly read-only past logs, full-screen photo navigation, and persistent photo removal. Native photo permissions, swipe/keyboard behavior, real email sign-in, and actual reinstall recovery still need phone review. Expo Go's own launcher icon cannot change; the supplied app icon requires a rebuilt standalone APK.
