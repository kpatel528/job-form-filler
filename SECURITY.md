# Security

**Report a problem privately:** use "Report a vulnerability" under this repository's Security tab. Please don't open a public issue.

- **The key and password stay out of web pages.** The Job Radar key and the job-site password are in storage that only the extension's own pages can read. Code working inside a job site asks the background part, which answers four fixed requests and never with either of those.
- **No outside code.** Everything it runs is in this folder. The page policy blocks scripts from anywhere else, and CI checks that the bundled pdf.js is the published file.
- **Few permissions.** It starts with a short list of application sites. Any other site needs your click, or your yes in the browser's own prompt.
- **The password is typed only on the sign-in sites listed in `lib/sites.js`.**
- **It never presses Submit or Create Account, and never works around a "prove you're human" check.**

Known limit: browsers have no encrypted storage for extensions, so someone who can use your computer account can read what is saved. Use a password for job sites that you use nowhere else.
