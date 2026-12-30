# Privacy

The extension has no server of its own, no analytics and no ads.

| What | Where it is kept | Who gets it |
|---|---|---|
| Your details, resumes and remembered answers | This browser profile, on your computer | The job site whose form you fill |
| Job-site email and password | Browser session memory until restart or extension reload | The sign-in page of the sites in `lib/sites.js` |
| Job Radar address and key | The same place | Your own Job Radar only |
| A copy of your job list, so the queue opens at once | The same place, until you disconnect Job Radar | Nobody |
| Your cover letter for a job, and your transcript | Your own Job Radar. The extension fetches the transcript only when you attach or download it, or on an apply run, for a job that asks for it, and only if you allowed that in Job Radar | The job site whose form you add it to |
| Job links, job descriptions, and what happened to each job | Your own Job Radar | Job Radar may send the description to the AI service you set up there, to write a resume |

Some job sites save each answer as it is typed, before you submit. **Delete everything** on My details removes all of it from the browser. Removing the extension does too.

## What it doesn't do

It doesn't record the pages you visit. It reads a page only when you click its icon there, or on the jobs you picked for an apply run. Nothing is sold, used for ads or used to judge credit, and nothing is sent to the makers of this extension.

The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq/), including the Limited Use requirements.

Your profile and Job Radar key are stored locally without additional encryption. Disconnecting keeps an account-specific copy of your details and pending updates so you can reconnect. Delete everything clears all accounts and the current session. Use a password for job sites that you use nowhere else.

If you connect to a Job Radar that someone else runs, that person controls its server. Its own `/privacy` page says what it stores.

Questions: open an issue on this project, without personal details in it. To report a security problem, use the Security tab.
