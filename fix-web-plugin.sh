#!/usr/bin/env bash
# Purana web plugin hata kar naya lagata hai, phir APK build karta hai
set -e
cd "$(dirname "$0")"
npx cordova plugin rm com.aira.webengine --nosave || true
rm -rf node_modules/com.aira.webengine plugins/com.aira.webengine
npx cordova plugin add ./native/aira-webengine
npx cordova prepare android
grep -q saveFile platforms/android/app/src/main/java/com/aira/webengine/AiraWebEnginePlugin.kt && echo "OK: naya plugin lag gaya"
npx cordova build android
