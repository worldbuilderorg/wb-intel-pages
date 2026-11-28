# Encrypted research site

This repository contains only the static password-unlock shell and encrypted report payload for the research library. The editable sources and plaintext reports live in a separate private repository.

The shared password derives a key with PBKDF2-SHA256 (600,000 iterations); AES-256-GCM authenticates and encrypts the complete report bundle, including JSON and image assets. Decryption happens in browser memory. The password and derived key are not included here, and reports are not stored in browser storage. Lock reloads the page.

GitHub Pages serves static files and does not provide HTTP Basic authentication. This site uses password-based content encryption instead. Changing the shared password requires rebuilding and publishing a new payload; previously downloaded copies remain decryptable with their old password.

A maintainer publishes encrypted snapshots with the private research repository's `scripts/publish_pages.mjs` command. This repository's Pages workflow publishes only that directory. Never copy plaintext research files into this repository.
