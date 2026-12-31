# Finance

A small phone app that shows a household budget and investments kept in Google Sheets.

This repository holds code only. There are no figures, sheet addresses or keys in it:

- the app asks for a script address and a private key the first time it opens, and keeps them on the phone;
- a separate Google Apps Script, which is not stored here, reads the sheets (read-only) and answers only to that key;
- the sample figures in `demo.js` are invented.

No build step: `index.html`, `style.css`, `app.js`, plus `sw.js` for opening offline.
