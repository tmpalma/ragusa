# Android sideload APK

The same Vite app ships inside a Capacitor Android wrapper (`appId`: `app.playertoolset.sheet`). Phase 2 stops at a **signed release APK** for sideloading to friends — not a Play Store listing.

## Prerequisites

- Android Studio (SDK, platform-tools) or the standalone Android SDK
- JDK compatible with the Android Gradle Plugin in `android/`
- `android/local.properties` with `sdk.dir=...` (machine-specific; gitignored)

## Debug build (development)

```bash
npm run android
```

Or open the `android/` folder in Android Studio and Run.

## Release keystore and signed APK

1. Generate a release keystore (once; keep backups):

   ```bash
   keytool -genkeypair -v \
     -keystore release.keystore.jks \
     -alias playertoolset \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Copy `android/keystore.properties.example` to `android/keystore.properties` and set paths/passwords. Place the `.jks` file where `storeFile` points (for example next to `android/keystore.properties`).

3. Build a release APK:

   ```bash
   npm run cap:sync
   cd android && ./gradlew assembleRelease
   ```

   Output: `android/app/build/outputs/apk/release/app-release.apk`

**Never commit** `*.jks`, `keystore.properties`, or `android/local.properties` (all gitignored).

## Install on a device

- Enable **Install unknown apps** for the file manager or browser you use.
- **USB:** `adb install android/app/build/outputs/apk/release/app-release.apk`
- **Copy to phone:** transfer the APK (email, Drive, cable) and open it on the device.

## On-device data

- Character and campaign roster autosave **on the device only** (IndexedDB on web; Capacitor Preferences on Android). Nothing is uploaded to a server.
- Both PDF sheet templates (`en` and `pt-BR`, ~28 MB total) are bundled in the APK so filled PDF export works offline at the table.

## Sideload vs Play Store

A sideload APK and a future Play Store install are **different signing channels**. Android will not upgrade one into the other in place — uninstall the sideload build before installing from Play (when that exists).

## Manual device verification (Phase 2)

After installing a release or debug APK:

1. Kill the app from recents → reopen → last character **and** last campaign roster restore independently.
2. Character **Load** (replace confirm) vs Campaign **Add Character** (multi-file append).
3. **Save** / **Download Markdown** / **Download PDF** open the Android Share sheet.
4. Hardware **Back**: close an open dialog → close the nav drawer → minimize the app (does not walk routes).
5. Combat → **Keep screen on** toggle: screen stays awake while Combat is visible; releases on tab change or app pause.
6. Notch / gesture nav: toasts sit above the system bar (safe-area padding).