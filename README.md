# WAVES — public Pages preview

This branch is for GitHub Pages only. Illustrative operational data is generated in the browser by demo.js. The nine Year 1 document folder names and thirteen Year 2 activities and specific objectives are user-supplied labels, not simulated titles; actual folder contents are not available here. Year 2 full descriptions are displayed alongside shorter storage names where necessary. It does not include a program workbook, personal information, actual operational metrics, or document links. The site neither authenticates to Google nor queries Drive. The activity upload card is explicitly disabled in this public preview; use the authenticated server on the main branch for real uploads. Use the main branch and a private server deployment for the real application.

To test locally, serve this directory with python -m http.server 8000.

Year 1 and Year 2 activity folders include manual progress. Choose an integer 0–100% or enter a positive quantity target, realization and unit. The status and ratio are computed; values above target are supported in quantity mode. Each entry is independently saved in localStorage on the current browser. It is not shared across users/devices, not uploaded to GitHub or Drive, and does not modify the demo logframe. Do not enter confidential program metrics in the public preview; use the private backend for shared progress.
