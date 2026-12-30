# Popular questions: reviewing and approving

Each month Exa drafts the most asked questions and their answers. A KSL staff member checks them on the review page,
and only the approved ones appear in the widget: in the **Popular** tab, and as instant answers when clicked.

![The review page](images/review_page.png)

## How it works

1. **The draft is made.** On the 1st of each month, last month's most asked questions are collected from the logs,
   and Exa answers each one. The starter questions ("New here?") are included too. To make a draft at any time,
   choose the period and press **Make a new draft now**.
2. **KSL staff are told.** When a mail server is set, an email says a draft is waiting; otherwise the page shows a
   banner.
3. **A staff member reviews it.** Open `/admin/faq` on Exa's address and enter the admin key. For each question:
   - edit the question so it is clear and general (no names, project or job IDs);
   - check the answer, use **Edit** or **Preview** to change or view it, and check its source;
   - switch **Show in chat** on for the ones to publish.
4. **Save.** Press **Save approved**. Only questions switched on appear in the widget.

## What the page shows

| Item | Meaning |
|---|---|
| **Draft** | the month the questions come from |
| **Questions** | how many questions are in the draft |
| **Live now** | how many approved questions visitors currently see |
| **Need re-check** | approved answers whose documentation changed in an update; they are hidden until approved again |
| Tags on each question | **Popular** or **New here?**, how often it was asked, the system, and whether Exa could answer it |

## Setup

| Setting | Purpose |
|---|---|
| `KSL_ADMIN_TOKEN` | the admin key (`openssl rand -hex 32`); without it the page is off |
| `KSL_SMTP_HOST`, `KSL_SMTP_PORT`, `KSL_NOTIFY_TO`, `KSL_NOTIFY_FROM`, `KSL_REVIEW_LINK` | optional: email when a draft is ready |

The monthly job and the server setup are in [deploy.md, step 4b](deploy.md#4b-popular-questions-and-ready-answers-monthly).
How the page is protected: [security.md](security.md#3-the-review-page).
