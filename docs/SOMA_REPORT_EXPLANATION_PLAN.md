# Plan: SOMA explains a patient's report

Status: step 1 is built and tested on a laptop with made-up patients (not committed). Steps 2 and 3 are not started.
Reading aloud uses the voice server on the laptop (`/portal/soma/speak`); a real deployment needs one on a server.

## What your backend already does

You do not need Gemma to write summaries. The backend already makes a **patient report in everyday language**:

1. The hospital writes standard explanations for each kind of result (for example "uncertain significance"). A second
   approver has to approve the wording.
2. For each patient, those explanations are filled in from the signed lab results.
3. The approver who signed the report approves this patient version.
4. The patient downloads it as a PDF. The portal's download button already gives this file.

No AI writes any of it. So the missing part is small: **SOMA cannot read it yet.**

## Step 1: SOMA reads the approved report (English)

The patient asks "What does my report say?"

SOMA answers: "I can read the summary your doctor approved. Other people near you may hear it. Shall I read it?"

After a yes, SOMA shows it on screen and reads: what was found, what it means, what it does not tell you, and the next
steps. It then offers to book an appointment.

Work needed:

| Where | Change |
|---|---|
| Backend | One new address that returns the approved wording as text, only to the patient it belongs to, and records that it was read |
| Portal | SOMA shows and reads that text |
| Server | A voice that can speak new text. SOMA's current lines are recorded in advance, and report text differs between patients |

Until there is a server voice, step 1 can show the text on screen and speak only a recorded line such as "Here is your
summary."

## Step 2: Hindi

Today the backend accepts English wording only, and its PDF cannot print Hindi letters.

1. Let the backend store Hindi wording (a database change).
2. Gemma on your laptop writes a first Hindi draft of the standard explanations. This uses no patient data.
3. A doctor who reads Hindi corrects it, and a second one approves it.
4. SOMA shows and speaks the Hindi version. The PDF stays in English for now.

## Step 3: A screen for doctors

I found no page in the staff website for writing or approving this wording; it appears to be possible only through the
backend directly. Doctors will need a simple screen for it.

## Rules SOMA follows

- It reads only approved text. It never adds, shortens or rewords anything.
- No approved patient report: "Your doctor has not approved a summary yet."
- A withdrawn or replaced report is never read.
- A follow-up question about what it means for the patient gets: "Please ask your doctor", with an offer to book.

## Questions for a doctor

1. Is it acceptable for results to be read aloud, or should they only be shown on screen?
2. Should serious results (pathogenic, likely pathogenic) be read at all, or should SOMA only offer an appointment?
3. Who writes and approves the Hindi wording?
