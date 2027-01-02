# Learning Platform

Courses, academies and schools, installed into [Adminium](https://adminium.dev) on your own
database. One app covers three kinds of school:

- **A creator** sells courses one by one, kept for as long as the school offers them, or by a
  membership that opens all its courses or a few of them. Open courses can be read with no
  sign-in.
- **An academy** runs programmes and semesters with teachers and weekly live classes on Zoom,
  Meet or Teams, with Adminium beside the call: attendance by session code, recordings, notes.
- **A multi-year school** has years, classes, a timetable, report cards, guardians and a
  school office.

Learners make their own account with an e-mail address, or the school adds them; they sign in with an e-mailed link or code. The staff work from their own screens inside
Adminium, each role seeing only its own classes, courses and money. Adminium applies the rules
when a row is saved: a course opens only for someone who paid for it, holds a membership, used a
credit or was enrolled by the school (or for anyone, when it is open), and a page can never open it any
other way.

The sample is **Tessera Languages**, a fictional language school in Lisbon with courses,
programmes, a teen class with guardians, company seats and a membership.

## What it needs

- Adminium **0.4.34** or later, on SQLite, Postgres or MySQL.
- A working mail setup in Adminium, for sign-in links, invitations and receipts.
- Nothing else. Four add-ons are offered at install, and the courses, classes and the school's
  own screens work with none of them:

| Add-on | Offered | What it adds | Without it |
|---|---|---|---|
| **Forms & surveys** | ticked | Quizzes (made by the teacher, scored by Adminium), application forms and course reviews. | No quizzes, applications are a short form of the app's own, no reviews. |
| **Invoices** (1.0.70 or later) | unticked | Fee invoices for a term, company-seat invoices and credit notes; a fee left unpaid can pause the class. | No fees part; purchases and memberships are paid as before. |
| **Offers & gift cards** | unticked | Discount codes and gift cards at checkout. | No code box. |
| **Earnings** | unticked | Instructors' and affiliates' shares of each sale and of membership money, statements and payouts. | No earnings screens; affiliate links still count clicks. |

To take payments online, connect a payment provider in Adminium. Without one, the office records
money paid outside Adminium, and every course still opens and closes by the same rules.

Lesson videos are kept as files in Adminium's storage. Where Adminium is connected to its video service,
a video uploaded in the lesson editor goes there instead: it plays at a quality that suits the learner's
connection, and the editor says while it is being prepared. Videos already uploaded stay where they are.
A course export carries videos kept as files, and names the others as not carried.

The school writes its own legal texts in Adminium. **Studio › Points to check** lists what a lawyer or a tax adviser
in your country should look at, what the app does there and why. No lawyer or tax adviser has read the app: take the
list to yours.

## What it does

- **For learners** (the school's own pages): the catalogue, a course or programme page, buying a
  course (once or in parts), a membership, enrolling free or with a credit, today's lessons,
  lessons with notes and progress, discussions and study rooms, assignments with files, peer
  review, quizzes, grades and certificates, the live class panel, messages, their account, money
  and withdrawals (withdrawing online within 14 days, with what is given back worked out by the
  school's rules; a membership keeps this right after it starts, and the member pays for the days
  used), company seats and an affiliate's referral page. A certificate is checked by
  anyone from its code.
- **For anybody, without signing in**: a page to withdraw from a purchase or a membership and one to
  cancel a membership, linked from the foot of every page. The answer is the same whether or not the
  address is known, a receipt with date and time goes by e-mail, and the office sees each withdrawal.
- **For guardians**: their students' grades, attendance, report cards, absence notes and fees, by
  invitation, with two proofs before a link is made.
- **For the staff** (teachers, assistants, open-teaching instructors, the office, finance and the
  head): courses and lessons, classes and the timetable, attendance, grading and the gradebook,
  report cards, admissions and imports, memberships, fees, earnings, reports, certificates and
  the school's settings.

Every person reads only what is theirs: a teacher their classes and courses, a guardian their
students, a learner their own work. The contract tests drive each screen as each role on all
three engines.

## What it doesn't do yet

- **Seats and bundles count no lessons.** Somebody on a company's seat, or who bought a bundle, opens the course and
  ticks its lessons, but the course isn't counted as finished for them and brings no certificate. Enrol them in the
  course in **Admissions** if they need one.
- **A certificate you revoked can't be given again** for the same enrolment.
- **Nobody is told when a minor makes an account.** A parent or guardian is asked when the minor wants to buy
  something, or when one is invited.
- **Nobody checks an age.** What somebody says is taken, and whoever erases their account can make a new one and answer
  differently.
- **A lesson somebody has begun stays in its course.** It can't be moved to another one, or be deleted.
- **"Download my data" doesn't list everything.** It holds the person's own record, how they signed up and the e-mails
  sent to them, not their courses, lessons or purchases. Somebody who asks for all of it needs those from you too.
- **A last day also counts for a course bought before it.** The pages don't sell a course to somebody who still has it.
  A purchase made another way, or one you write down yourself, doesn't move the last day. Take the day out if they should
  keep the course.
- **A bought course doesn't follow a class's opening dates.** Somebody who bought the course and sits in a class opens
  every lesson at once.
- **No list of blocked addresses is kept.** Somebody you block can still erase their account in the minute before they
  are signed out. Nothing is left then to know them by, and the same address can make a new account if strangers may sign up.
- **A course in parts isn't held to the dates of its offer** once its membership plan is on sale. Pause the plan too.

## Installing it

Install Learning Platform from Adminium's app catalog and choose the database it should use.
Adminium creates its 82 `learning_platform_*` tables, 32 pages, the six staff roles, the
learners' browser keys and the e-mails. Tick sample data at the install step to start with
Tessera Languages, or leave it off to start empty.

The staff screens open at `/a/learning-platform/` inside Adminium and the school's pages are
served at `/apps/learning-platform/customer/`.

**Coming from the old example.** The earlier version of this repo was a standalone example with
demo data only. This version is a new app: it installs under its own `learning_platform_` names
and leaves anything else in the database as it was.

## Updating to 0.2.9

Update Adminium to 0.4.34 or later first, then this app. Adminium asks you to allow more on the learners' pages: a visitor
can then ask for an account there.

**Learners can make their own account.** They type their name and e-mail address, open the account with the code or
link that is sent there, say how old they are, and can buy at once. Nobody in the office has to add them.

- **After this update nothing opens by itself.** Your school stays as it was until you choose **Anybody** under
  **Set up your school**, **Who can make an account**. A new school starts with **Anybody**.
- An account whose code or link was never used belongs to nobody: it opens nothing, isn't shown among your students,
  and is removed after a week. Adminium's own list of people shows it, with the day under **Account not opened yet, made**.
- The page answers the same whether or not an address is known.
- Somebody you enrol or import who has asked for an account is yours from then on, with the name you typed.
- Whoever a company invites to one of its seats can make the account for it from the invitation, also where only the
  school adds learners. Until now you had to add each of them first.

**The age question has three answers:** old enough, old enough but under age, and too young. Somebody who is
too young gets no account, and nothing they typed is kept. If they only say so after signing in, an account they made
themselves and that holds nothing is erased. One your school made, or that is in use, stays: **Admissions** names them,
their record says **Says they are too young**, and you decide. If they later say they are old enough, both answers are
shown until you take out the tick at **Said they are under the minimum age**. Somebody under age can look around and
take what is free; a parent or guardian has to agree before anything is bought. Adminium itself refuses the purchase otherwise, and also
from somebody who hasn't said their age.

**A course is finished when every lesson is, and then its certificate comes.** How a lesson is finished:

- one with a film: most of it was watched. Adminium needs the film's length for that: type it in the lesson if the
  film is on another site. The course's outline says which ones have none;
- one with a check: the check was passed;
- any other: the learner presses **Mark done**.

If the course has **Give a certificate on completion** on, the certificate is made then and sent once by e-mail. A course
that **requires a passed check** gives none by itself: you give it by hand.

**Who finished earlier is listed, and gets nothing by itself.** The update counts the lessons of every course. Under
**Certificates** you see who finished one without getting a certificate, and give it with one button. The head can also
give one to somebody who didn't finish; a teacher can do both in their own courses. The certificate says the day, and the
page says who gave it.

- What was finished stays finished, also when you add a lesson later.
- A certificate comes by itself only when a learner finishes a lesson. Nothing you change on a course sends one. If you
  delete the only lesson somebody had left, they count as finished, and their certificate waits for your button.
- Nobody gets one for a course whose money was given back, or whose enrolment you ended. Nor can it be given by hand.
- A certificate keeps the name its holder had that day, also when they change it later. Correct a wrong one with the
  pencil under **Certificates**.
- A lesson without a film that was finished because its page stayed open long enough stays finished. From now on it takes
  **Mark done**.
- Instructors' shares of a membership month are worked out as before.

**Paid again, open again.** Somebody whose course was refunded, ended by you or past its last day can buy it again and has
it back, with everything they had done. Until now they could pay and the course stayed shut.

- It is theirs as long as that payment holds. If you give the money back, or the payment is withdrawn or disputed, the
  course closes again and brings no certificate. Somebody whose place from you was still running keeps it.
- **Look at your unpaid sales once after the update.** If somebody pays one that was made before it, for a course that is
  shut for them, the course stays shut: set their enrolment to **Ended** and then to **Active**.
- To give a place you had closed again without a payment, set the enrolment to **Ended** and then to **Active**. If the
  enrolment itself came from a purchase, take that purchase out of it too.
- A last day that had passed shows a date ten years on. The day it was before is kept beside it, and counts again when
  the money is given back. To let somebody in again after that, give them a new last day.
- A dispute you win opens the course again, unless you had ended it in the meantime.

**Blocked is blocked.** Somebody you set to **Blocked** can't sign in, and is signed out everywhere within a
minute. Until now they could go on.

**No way to pay, no Buy.** Where no payment service is connected, the course says "Ask the school".

**An offer's dates count.** Before its first and after its last day an offer can't be seen or bought. What the office
records itself isn't held to them.

**The sign-in stays** when a page is loaded again and on the way back from the payment page. It ends with the tab.

**A student list you import invites each new student once.** If you import people on Adminium's own page instead, they are
invited only when you press **Send again** in Admissions.

**Smaller things**

- Learners see their own certificates under **Grades** again. Until now the page could stay empty.
- A lesson's link, opened signed out, offers the sign-in and then opens the lesson.
- In test mode a guardian's yes is refused, because the purchase it makes would be a real one.
- Finance sees who a minor's parents and guardians are, to bill one of them, and nothing else of the link.
- An invoice for a company's seats moved to another buyer names the company again, not the new person.
- A receipt that didn't go out is listed in **Fees** as a receipt.

## Updating to 0.2.8

Update Adminium to 0.4.33 or later first, then the Invoices add-on to 1.0.70 or later if you use it, then
this app. Adminium asks you to allow more on the learners' pages: everybody can then read and change the details
their own invoices are made out to, and erasing an account deletes them.

**An invoice names whom it is made out to.** Until now it carried only the person's name. From 0.2.8 on:

- The payer types a company, address, VAT ID and reference once, under **Money › Invoices** in their account.
  Finance and the head can type them in **Fees** when they send the invoice.
- For seats bought by a company, what it gave when buying is already filled in. Its address was not asked then:
  type it in **Fees**. It stays on that invoice and is not kept as the address of the person who ordered.
- A draft whose buyer you change can't be sent with the address and VAT ID of the buyer before. Send it from **Fees**:
  it then takes the details of the buyer it has now. If you send it from its record instead, Adminium refuses until
  you have written the details there anew. Write all of them: company, address, VAT ID and reference.
- Sending an invoice keeps the details on it, with the buyer's order number and the days the teaching runs from
  and to. A later change of address does not change an invoice that was sent.
- **Invoices you already sent stay as they are.** No address is added to them.
- The office sees that an invoice is there and what it comes to, not the buyer's address.

**The printed invoice opens from the page.** The payer opens an invoice, and a credit note, from their account;
finance and the head open them in **Fees**.

**An invoice e-mail that failed can be sent again in Fees.** The page says why it failed and to which address it
goes now: the person's own address as it is in their record. Finance and the head can do this themselves; the owner
no longer has to change the message by hand.

**Somebody under age is not sent mail about money.** When an invoice bills a minor, Fees asks you to bill a parent
or guardian instead. You can still make it out to the minor with a second press; no invoice, reminder or receipt is
e-mailed then, so hand it over yourself. Reminders that already wait for a minor from before this update are still
under **E-mails** in Adminium: skip them there.

**A void invoice says so to its payer.** Their account no longer shows it as due.

**E-invoices.** If you turn on e-invoices in the settings of the Invoices add-on, Fees says what is still missing
on an invoice before it is sent, and sends it once that is filled in. It also says when the PDF can't show a
buyer's name as it is written, for example in Chinese. This follows the setting of the
Invoices add-on: if e-invoices are already on there, because another app uses them, they are on in Fees too from
this update. Look at that setting before you update.

**An invoice declared void has a paper of its own.** In Adminium its record prints a cancellation that names the
invoice it takes back.

**A link to somebody's own page asks them to sign in there.** Until now a link from an e-mail said "This page isn't
here" to anybody who was signed out.

**The school's currency stays while it is paid in.** It is changed in **Set up your school** only, no longer on Adminium's
own page **School settings**. While a membership or a course in parts runs, is being signed up for, or has lapsed and can
come back, it can't be changed: each is paid in the currency it was sold in, and payments in another one than the school's
were taken but not written down. The sample's memberships count too: remove the sample first. Did you change it earlier
while memberships ran? Open Payments › Activity in Adminium: "The payment service took EUR; the record is in GBP" names such a payment.
Set the currency back in the settings table of the app, and the payments that follow are written down again.

**A school that starts without the sample can finish "Set up your school".** Up to 0.2.7 the second step was refused with
"Some values were refused." If yours is stuck there, update and press Next again.

**A price set before its course is published goes on sale with the course.** Up to 0.2.7 it stayed a draft: the course was
live, but its page said "Ask the school" and nobody could buy it. Publishing now names the price first and asks. An offer
you paused or ended stays off sale. Is a live course of yours without its price? Open its **Ways in**: a line beside **Save**
says which price the save puts on sale.

**A course somebody enrolled in shows under "Continue where you stopped".** Up to 0.2.7 a new learner's course was missing
there: only the sample's learners saw theirs. It is there now, with **Resume**, but without "3 of 12".

**The pages no longer promise what the app doesn't do.** The sign-in said that an account is made when somebody first
enrols. That was never so: the school adds its learners. It says so now, and the pages about certificates
no longer say that one comes by itself. See "What it doesn't do yet" above.

**You can try your own checkout.** In Adminium's test mode, open the school's pages in the same browser and buy as one of
your learners: no money moves. Up to 0.2.7 the page said "That didn't go through." A purchase that a guardian approves
was a real one, also in test mode; since the version after it the yes is refused there.

**The age question comes on every way in**, also after a page is opened again and on a device kept signed in. A name
on the account page can no longer be saved empty.

## Updating to 0.2.7

**Adults who sign in for the first time get in again.** Up to 0.2.6 the page asks "Are you at least 16?"
(or your school's own minimum age), and the answer was refused with "Something went wrong. Try again."
Everybody without a tick at **Said they are at least the minimum age** was stopped at that question: every
adult your office had enrolled or invited, unless you had set the tick yourself. Students marked as minors
are not asked and were not stopped. In the same way, a changed name or language on the account page answered "Not
sent. Try again." and was not kept.

No wrong answer was stored and nothing was lost. After the update:

- **Tell the people who could not get in** to sign in again with the same e-mail address and answer the
  question once. You don't need to enrol or invite them again.
- To see who may have been stopped, open **People** in Adminium and look for adults without that tick.
- If you set the tick yourself for somebody, it stays as you set it.
- Somebody who tried to change their name or language does it once more on the account page.

## Updating to 0.2.6

**Invoice e-mails sent before this version may never have gone out.** Up to 0.2.5 the e-mail that sends
a fee or seat invoice failed, because the printed invoice did not say whom it bills. From 0.2.6 on it
goes out with the printed invoice attached.

The old ones are **not sent again by themselves**: some of those invoices are paid by now. To see them,
open **E-mails** in Adminium and look for the kind `invoice-sent` with the status `failed`. To send one
again, the owner of the Adminium opens that message and

1. checks **Sent to** first: the message keeps the address it was written with, and the person may have
   another one since. Correct it there if so;
2. sets **Status** to `queued` and saves. It goes out within a few minutes, with the printed invoice.

The finance role can't do this. Reminders wait for finance to approve them, as before; before approving one
for an older invoice, check that the invoice itself has arrived.

## This app's words

Every word the school's pages and the staff screens show is in `translations/` (format
`adminium-translations/1`), in eight languages: English (US), German, French, Danish, Czech,
Arabic (Egypt) and Chinese (Simplified and Traditional). The staff screens' words are in
`translations/staff/`, the school's pages' in `customer/`, words both use in `shared/`, and the
dashboard's labels for this app in `manifest/`, keyed by their English. Add a word to the English
file of its part and to each other language's file; `npm test` checks every language has every
key with the same holes. `npm run manifest` writes `manifest.json`'s labels from
`translations/manifest`.

## Local development

```bash
npm install
npm run dev
```

Then open the URL Vite prints (default http://localhost:5173). It runs the sample in the page,
which keeps nothing.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server (the sample). |
| `npm run gallery` | Open every screen's states side by side. |
| `npm run build` | Write `manifest.json`, type-check and build to `dist/`. |
| `npm run build:demo` | Build the website's demo. |
| `npm run build:surface` | Build the two sides Adminium serves (`dist-surface/`). |
| `npm run manifest` | Write `manifest.json` from `src/manifest/`. |
| `npm run sample` | Write the sample in `seeds/` and `db/`. |
| `npm run words` | Write `translations/` from the app's words. |
| `npm test` | Run the tests (the contract tests skip without a built Adminium). |

The contract tests install the app on a real server and drive it as each role. They need a
built Adminium checkout, and the add-ons' packages for the Forms, Earnings and Invoices cases.
SQLite always runs. Postgres and MySQL run when their URLs are set:

```bash
ADMINIUM_REPO=../adminium \
FORMS_ADD_ON=../add-ons/packages/forms EARNINGS_ADD_ON=../add-ons/packages/earnings INVOICES_ADD_ON=../add-ons/packages/invoices \
TEST_POSTGRES_URL=postgres://… TEST_MYSQL_URL=mysql://… \
npx vitest run src/contract
```

## Project structure

```
manifest.json  what Adminium installs (written from src/manifest/)
seeds/         the Tessera Languages sample (and its rows for Forms and Earnings)
db/            schema.sql and seed.sql of the sample
translations/  every word the pages and the staff screens show, and the dashboard's labels
src/
  manifest/    the tables and rules, pages, roles, public doors and e-mails
  screens/     the school's pages (customer/), the guardians' (guardian/) and the staff's (staff/)
  app/         the two sides' shells and routes
  data/        the learner's port: live (the public client) and the sample
  staff/       the staff port, the shell and its parts
  contract/    the contract tests, and the live walk of every screen as each role
  testing/     the contract harness
public/fonts/  the app's fonts (woff2)
```

## License

[MIT](LICENSE) © 2026 Mohamed Sofi.

## Building on this app with a coding agent

The Adminium skills teach Claude Code, Codex and other agents to build and change an app:
`npx skills add Adminiumjs/skills` — https://github.com/Adminiumjs/skills
