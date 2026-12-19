# WAVES — public Pages preview

This branch is for GitHub Pages only. Illustrative operational data is generated in the browser by demo.js. The nine Year 1 document folder names and thirteen Year 2 activities and specific objectives are user-supplied labels, not simulated titles; actual folder contents are not available here. Year 2 full descriptions are displayed alongside shorter storage names where necessary. It does not include a program workbook, personal information, actual operational metrics, or document links. The site neither authenticates to Google nor queries Drive. The upload form can send real documents after the owner activates the Google Apps Script Web App. Use the authenticated server on the main branch for shared progress and workbook synchronization.

To test locally, serve this directory with python -m http.server 8000.

Year 1 and Year 2 activity folders include manual progress. Choose 0–100% in 10-point steps or enter a positive quantity target, realization and unit. The status and ratio are computed; values above target are supported in quantity mode. Each entry is independently saved in localStorage on the current browser. It is not shared across users/devices, not uploaded to GitHub or Drive, and does not modify the demo logframe. Do not enter confidential program metrics in the public preview; use the private backend for shared progress.

Upgrade: manual percentage picker now offers 0–100% in 10-point increments; historical values are preserved until edited. The overview aggregates all four years (equal registered activity weights, unknown reports distinguished; separately shows coverage and reported-only average). Document counts require authenticated backend checks. The public preview disables data submission until a Google Apps Script production endpoint is configured. No Google credentials, actual root IDs, upload codes, or files are stored here.

## Google Apps Script — upload dari website tanpa Render

The upload screen is implemented in upload.html for the 9+13 registered activity folders. The production endpoint in upload-config.js must be set to the Google Apps Script Web App URL after the owner deploys it; before activation, fields that send data stay disabled. The dashboard sends only to the verified Google URL and does not store the code or files in localStorage. Confirmation is returned by Google. See [owner setup](https://github.com/ekaykda-oss/Dashboard-WAVES-YKDA/blob/main/docs/GOOGLE_APPS_SCRIPT_UPLOAD.md). The preview's logframe and manual-progress storage remain separate from this upload service.


## Annual activity planning and integrated calendar

Open Tahun 1–4 and choose **Tambah program / aktivitas** or **Atur jadwal** for an existing entry. Schedules and custom activities use localStorage, kept separate from the example tracker. The main calendar aggregates all four programme years and Gantt uses the same activity progress key (year + activity identifier). New entries persist on the same browser after reload; other browsers/devices do not receive them. Date ranges in the example workbook are illustrative and do not constrain manually assigned programme years. Use the authenticated main-branch backend for shared private progress. This update does not activate Google upload or create Drive folders.
