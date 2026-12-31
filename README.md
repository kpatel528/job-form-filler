# Job Form Filler

A browser extension that works through your Job Radar list: it opens each job, gets a resume built for it, fills the form and goes from page to page. You press Submit. It works in Opera GX, Chrome, Edge and Brave (not Safari).

## Install

1. Open `opera://extensions` (or `chrome://extensions`).
2. Turn on **Developer mode**.
3. Press **Load unpacked** and choose this `form-filler` folder. Keep the folder where it is, because the browser reads it from there.
4. The guide opens, with pictures. Follow its first steps: open **My details**, add your resume, check what it read, then fill in what a resume doesn't say: phone, address, right to work, start date.

To see the guide again, right-click the extension's icon and choose **How to use this**.

## Use

1. Open the application form and click the extension's icon (or press Alt+Shift+F).
2. Green boxes are filled. Orange boxes need you. The panel lists them; click one to jump to it. If the panel covers something, drag it by its title, drag an edge or corner to resize it, or press **–** to make it small.
3. Under **Resume**, the panel shows the ones built for that company. To use another, search by company, job title or file name. Press **Attach**, or **Download** if the site's upload box can't be reached. This works on any job page you opened yourself, not only from the queue. If the posting asks for a cover letter or transcript, the panel says so and adds them, in one PDF if that is what it wants. The letter is written from your saved facts by the AI in Job Radar, so read it first. The transcript needs one switch in Job Radar: Settings, Extension, **Let the extension attach my transcript**. A form's skills box gets the skills on the resume built for that job, those the posting names first, then the rest from My details, up to 15.
4. After answering the orange ones, press **Remember my answers** to reuse them on later forms.
5. Check everything and submit it yourself. On forms with several pages, click the icon on each page.

Some sites (UltiPro, for example) read the uploaded file and write jobs, schools and skills into the form themselves. There only the resume goes in, unless the posting asks for one PDF, because a transcript would be read as jobs. If a form already has entries that aren't in your details, the panel lists them and offers to remove them and use your details. Nothing is removed until you press that.

## Website and Mac pairing

Connect the website first. Under My details choose Pair Mac and supply the same current extension key for the Mac writer connected to the same database. Both copies of Job Radar need the updated API. Pairing is optional: a description you paste while only the website is connected is handed to your Mac, which writes the resume while this page waits. The extension only taps http://127.0.0.1:8765 for that and sends it no key. The website still supplies the queue and existing PDFs. A job waiting for a writer can be retried later.

## Apply queue

1. In your [Job Radar](https://github.com/kpatel528/job-radar-app), open **Settings, Extension** and make a key. On this extension's **My details** page, enter your Job Radar's address and the key under **Job Radar** and press **Connect**. The browser asks for permission to reach that address.
2. Answer the questions on **My details**. Every blank one is a question a form will stop at.
3. Right-click the extension's icon and choose **Open the apply queue**. Tick some jobs and press **Start**. Approve access for the selected employers. Start stays disabled if the list cannot refresh. Reloading checks each saved tab and posting before offering recovery. Offline changes are retried on refresh.
4. Keep that tab open. Up to five jobs are filled side by side, each in its own tab. When one needs you, you're taken to it, or get a sound and one pop-up if you're doing something else. The rest wait in line without a sound, and you go to the next one once you press Continue, submit or skip. **Do this later** puts a form at the end of the line. Two jobs on one employer's site take turns. On a Mac, notifications must be allowed for your browser in System Settings.
5. If part of a description is behind "Show more", it is opened first, so the resume is built from the whole text. Every job in the list says **Resume built** or **No resume yet**, and you can show only one kind.
6. Every job being worked on has a progress bar with the step it is on (an estimate while a resume is written). Any job without a resume has **Paste description**, for a site the extension can't or may not read. Clicking the icon on the job's own page shows the same box, already holding the description if it could be read. The queue tab does the work, so keep it open.
7. Closed and broken links are listed at the bottom of the page and in Job Radar's Discord message.

**Only build the resumes** opens each job, reads the description and adds the resume to this extension, without touching a form.

Links on LinkedIn, Indeed, Jobright, csjobs.ca and other job boards are not clicked for you. Press **Open**, then the site's own Apply button, and the run takes over on the employer's page.

The job sheets sync at 12:03 and 18:00 while the browser is open. Job Radar's own hourly timer covers the rest.

The list is grouped by when each job was posted: the last 24 hours first, then 1 to 3 days ago, then older ones. The run follows that order. Use **Posted any time** to show one period only, or pick **Choose hours or days…** and type your own, such as 36 hours or 5 days.

**Skip** takes a job off your list. **Already expired** does the same and marks it "maybe closed" in Job Radar. **Put back** undoes either (a skipped job only until you reload the page).

Nothing else takes a job off your list. A link that looks closed or doesn't open leaves the job in line, with the reason on it, and **Select the first 5** passes over it. If the site's "thank you" page marked a job as applied and you never sent it, press **I didn't send it**.

**I applied** is on every job, even one that is still being filled. Press it once you've submitted a form yourself: the filling stops and Job Radar marks the job as applied. Most of the time you won't need it, because the site's own "thank you for applying" page is noticed. Closing a job's tab never takes it off your list, and the extension never closes a tab itself: finished, expired and skipped jobs stay open until you close them.

## The Review page

On an application's last page, the run (or the icon) reads the page back and compares it with your details: name, email, phone, schools, employers, yes/no answers and which resume is attached. It lists what differs, what has no answer and what it couldn't find. It changes nothing, and it can't check everything, so read the page too.

## Signing in

Optionally save one email and password for the current browser session on **My details**, under **Job site sign-in**. On Workday, iCIMS, Taleo, SuccessFactors and BrassRing, an apply run signs in with it, at most twice per site. If that fails it fills in the sign-up form and rings: read the terms and press Create Account yourself, and it goes on from there. On a sign-in page you opened yourself, the icon fills the boxes and you press the button. It has been tested on a copy of Workday's pages.

## Terms, privacy and cookie boxes

**My details**, under **Terms and cookies**, has two switches:

- **Tick terms, privacy and "my information is true" boxes for me.** Off until you turn it on, because ticking one is your agreement. It only ticks wording it recognises, and the panel lists each one for you to read before you submit. Signatures, background checks, arbitration, marketing, statements about your work rights and anything unclear stay yours.
- **Turn down optional cookies.** On by default. A notice that can only be accepted is left to you.

## When something isn't filled

The apply queue page lists **What happened on each form**: how much was filled on each page, and which questions were left and why. **Copy private report** shares only the platform type, state, steps and unanswered counts.

## What it won't do

- Submit. It presses Next only in an apply run.
- Press Create Account or get past a "prove you're human" check. It stops, rings and goes on once you're through.
- Type your saved password into any site outside the list above.
- Tick "I agree" boxes unless you switch that on, or sign, or fill passwords, SIN, passport number or date of birth.
- Guess. If a question isn't clear, or two options could fit, it leaves it for you.
- Remember answers about work rights, past employment or "why this company".
- Run on LinkedIn, Indeed, Jobright or csjobs.ca, whose rules forbid automation.

## Your data

Details, uploaded resumes and remembered answers are stored unencrypted in this browser profile, on this computer. The code that works inside a job site can't read that storage: it gets your details, the names of your resumes and the one file you pick, never the Job Radar key or the password. It talks to your own Job Radar only: job links, descriptions, resumes and what happened to each job. Your answers are never sent there. The job site receives what is put in its form, and some sites (Ashby is one) save each answer as it is typed, before you submit.

## For developers

`lib/resume.js` reads the resume, `lib/match.js` decides what a question means, `fill.js` works on the page, `lib/page.js` finds Apply and Next, `lib/signin.js` fills sign-in pages, `lib/when.js` groups jobs by posting date, `lib/line.js` decides which form is yours next and which job may start, `lib/bar.js` is the note on that form, `lib/guard.js` decides who may ask the background part for what, and `queue.js` runs the queue. There is no build step and nothing to install. Run the tests with `node --test tests/*.mjs`. `tests/bench/` times the extension on made-up forms: serve this folder, open `tests/bench/index.html`, and run `await bench.all("/")` in the console. `node tools/package.mjs` makes the zip a browser store takes. PDF reading uses Mozilla's pdf.js 6.5.438, legacy build (Apache 2.0, in `vendor/`).

## Licence

[MIT](LICENSE). pdf.js in `vendor/` is Apache 2.0.

## Updating a local unpacked copy

Run `python3 tools/update_local.py ~/Documents/job-form-filler` to compare packaged runtime files. Add `--apply ~/Downloads/job-filler-backup-1` with a new folder name to save the previous runtime and update. Existing host permissions are preserved. Reload Job Form Filler from the browser's extensions page after completing any active applications.
