# Chrome Web Store listing

Copy each part into the matching box of the developer dashboard. `node tools/package.mjs` makes the zip to upload.

## Store listing

**Category:** Productivity (pick the closest one offered)
**Language:** English

**Description**

Job Form Filler fills job application forms from details you save once, in your own browser. You check every page and press Submit yourself.

- Add your resume and it fills in your name, contact details, education and experience.
- Fills common questions with the answers you gave, and leaves anything unclear for you.
- Green boxes are filled. Orange boxes need you.
- Works with Job Radar, a free and open-source job tracker: pick jobs from your list, and it opens each one, attaches the resume made for it, and fills the form up to the last page.
- Reads the review page back and points out anything that differs from your details.

It never submits an application, creates an account, accepts terms, or gets past a "prove you're human" check. It doesn't run on LinkedIn, Indeed, Jobright or csjobs.ca.

Your details stay in this browser. There are no ads and no tracking.

**Screenshots:** the pictures in `store/`, 1280 by 800. All names and jobs in them are invented.

## Privacy

**Single purpose:** Fills job application forms with details the user saved, for the user to review and submit.

**Why each permission is needed**

| Permission | Reason |
|---|---|
| activeTab | Fills the form on the page where the user clicks the icon. |
| scripting | Puts the code that reads and fills the form into that page. |
| storage | Keeps the user's details, resumes and answers in their own browser. |
| tabs | Opens the jobs the user picked, one tab each, and notices when a page has changed or been closed. |
| alarms | Refreshes the user's job list at the two times set in Job Radar. |
| contextMenus | Adds "Open the apply queue" to the icon's right-click menu. |
| notifications | Tells the user when a form needs them or is ready to submit. |
| Host access: the listed sites | Application systems whose forms it fills, including forms shown inside an employer's own page. |
| Optional host access: all https sites | Asked for only when the user starts an apply run, because employers host forms on their own addresses. Filling a page by clicking the icon works without it. |
| Optional host access: localhost | For people who run Job Radar on their own computer. |

**Remote code:** No. Every script is in the package.

**Data used:** personally identifiable information, authentication information (an optional job-site sign-in), and website content (the job description and form on pages the user chose). Personal communications, location, health, financial data and browsing history: not collected.

**Certify** that data isn't sold, isn't used for anything unrelated, and isn't used to judge credit.

**Privacy policy address:** https://github.com/kpatel528/job-form-filler/blob/main/PRIVACY.md

## Notes for the reviewer

The icon works without Job Radar: open My details, add a first name and a few details, then click the icon on any job application form. The apply queue needs a Job Radar account; give the reviewer a test account made for them, never a real one.
