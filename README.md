# AIRA

Minimal Cordova Android shell for AIRA.

## Termux setup

```bash
pkg update
pkg install nodejs-lts openjdk-21 git
cd ~/AIRA-COLLAPS
npm install
npx cordova platform add android
npx cordova build android
```

The first version intentionally contains only:
- a white, mostly empty workspace
- a compact terminal header displaying `hi I am aira`
- a working side drawer with placeholder destinations

No AI/API connection is included yet. Device abilities will be added in later stages with explicit Android permissions.
