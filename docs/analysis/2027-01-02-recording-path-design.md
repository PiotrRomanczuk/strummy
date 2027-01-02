# Recording path: design

**Date**: 2027-01-02
**Author**: Claude session with the owner
**Scope**: the owner's screen "Ścieżka nagrań" (`/dashboard/admin/recording-path`) and the list of steps behind it
**Status**: approach A approved by the owner on 2027-01-02; this document writes it down

## Intent

The owner wants to walk the whole path of a student himself, from the easiest
step to the hardest, 100% of it. His way of passing a step is to record a
teaching video (or audio) of it. The result is two things at once: a complete
set of training recordings, and the owner's own plan of what to record next.

## Goals

- One screen that shows every step in order, what is recorded, and the one thing to record next.
- A step passes by itself when the owner adds a link to his recording. Nothing is ticked by hand.
- The order can be changed in one sentence to a session.
- The percentage is honest: it counts all steps of the level, also the ones that wait for an exercise nobody has written yet.

## Non-goals

- Students, other teachers and parents do not see the screen. What a student sees is the recording on the song page, as today (SNG-18).
- No upload of files. Recordings stay links to YouTube and TikTok (owner decision 2026-12-28). Audio is an unlisted YouTube video with a still picture.
- No editing of the path in the app, no reordering by drag.
- No writing of the missing exercises. That is the next piece of work.

## Anti-goals

- A second place that stores "recorded": the path would then disagree with the song page.
- A locked step. The owner records in the order that suits the day.
- A percentage that grows because unwritten steps are left out.

## What exists today

- `song_recordings` (migration `20261228210000`): a link, its kind (`full`, `slow`, `fragment`, `short`), the song, who added it, when. Staff read all and add; the author or an admin removes.
- The card "Nagrania nauczyciela" on the song page with the "+ Dodaj" dialog (`components/songs/recordings/`), which refreshes whatever page it is on.
- Songs and exercises are rows of one table, `songs`. An exercise has a unique `exercise_key`. `lib/exercises` generates 37 exercises; none is loaded into a database yet.
- The only order of skills in the app is `skills.level` + `skills.lesson_group`: 11 beginner stages, 16 intermediate ones, none for advanced ([11-skills-assessment.md](../app-blueprint/11-skills-assessment.md)). The stages below follow the beginner ones.

## Approaches

1. **A. The path lives in the code, the progress in `song_recordings`** (chosen). No migration, the order is reviewed like any change, and passing a step is the thing the owner already does. Price: changing the order takes a session, not a click.
2. B. The path in two tables with an editor. The owner could reorder by himself, but it needs a migration, policies, an editor and its tests before the first recording is counted. Worth it only if the order changes often.
3. C. The "project of the week" card first, the path later. It nags sooner, but without a path it has nothing to suggest from.

## The path

A step is a song or an exercise. Recordings of the kinds "Całość" and "Wolno"
pass it. "Trudny fragment" and "Short" are shown and do not pass: the path
counts training recordings, and a TikTok cover is added as "Short".

Beginner level, 18 steps. An asterisk marks an exercise still to be written.

| #   | Stage                      | Exercise                                             | Song                                                      |
| --- | -------------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| 1   | Gitara gotowa do grania    | Strojenie gitary\*                                   | Gdy nie ma dzieci, Kult                                   |
| 2   | Akordy otwarte             | Rozkład akordu Em (`arpeggio-pattern-em-bass-32123`) | Three Little Birds, Bob Marley                            |
| 3   | Zmiany akordów             | Zmiana G–C–D\*                                       | Knockin' on Heaven's Door, Bob Dylan                      |
| 4   | Równe bicie z metronomem   | Ósemki na jednym akordzie\*                          | Zombie, The Cranberries                                   |
| 5   | Power chordy i palm muting | Palm mute na power chordzie\*                        | You Really Got Me, The Kinks                              |
| 6   | Pierwsze F                 | F krok po kroku\*                                    | Zawsze tam gdzie Ty, Lady Pank                            |
| 7   | Słuch                      | Dur czy moll, pary akordów\*                         | —                                                         |
| 8   | Kapodaster                 | Te same chwyty na różnych progach\*                  | Wonderwall, Oasis                                         |
| 9   | Kostkowanie i slajdy       | Gama C-dur, jedna oktawa (`major-scale-c-open`)      | Seven Nation Army, The White Stripes                      |
| 10  | Pierwszy cały utwór        | —                                                    | Have You Ever Seen The Rain, Creedence Clearwater Revival |

Stage 11 of the catalogue, a song from memory, repeats a song and needs no new
recording. Changing strings, care of the guitar, reading tab, singing while
playing and CAGED have no recording on the path.

## The screen

```
Ścieżka nagrań

┌ Początkujący · Następne ──────────────────────┐
│ Zombie                            [+ Dodaj]   │
│ Etap 4: Równe bicie z metronomem              │
│ ▓▓▓▓░░░░░░░░░░░░  4 z 18 · 22%                │
└───────────────────────────────────────────────┘

1. Gitara gotowa do grania
   Strojenie gitary · Ćwiczenie        do napisania
   Gdy nie ma dzieci · Kult     ✓ Całość · 5 sty   [+ Dodaj]
2. Akordy otwarte
   ...
Poza ścieżką: 3 nagrania
   Hallelujah      Short · 2 sty
```

- **Step states.** Recorded; ready (there is a song to hang the link on); waiting, with the reason in words: the exercise is not written, it is written but not in this database, or the song is not in the catalogue.
- **Next** is the first ready step. A step that waits is skipped, so the card never points at something that cannot be recorded. When nothing is ready, the card says so.
- **Every ready or recorded row** keeps "+ Dodaj" and lists all the owner's recordings with kind, date and a link to the site; several of one kind carry the numbers they have on the song page ("Trudny fragment 2"). The title opens the song page, where a link can be removed; a recording that hangs on another copy of the song has its own link to that copy.
- **Off the path** lists the owner's recordings of other songs, newest first, so nothing he recorded is lost from view.
- **A failed read is an error page with a retry**, never "0 z 18".

## Rules behind it

- A song on the path is named by title and author, compared through `normaliseSongText` and without spaces, because the ids differ between the databases. Case, accents, punctuation, a note in brackets and a "- Remastered" tail do not matter. An exercise is named by `exercise_key`.
- The catalogue can hold a song twice. A recording on any copy passes the step. "+ Dodaj" goes to the copy that has a recording, otherwise to the oldest one.
- Only the viewer's own recordings count (`created_by`), and only those of songs that are not deleted.
- The names of stages and exercises are content, in Polish, like `lib/exercises`. Everything around them is in `messages/{pl,en}.json`.

## Access

The page is under `/dashboard/admin`: `proxy.ts` turns others away first, the
page checks the role itself, and `admin-pages.rls.test.tsx` holds it. The menu
item shows to admins only. No new table, policy or grant.

## Left for later, in this order

1. Exercises: load the two that exist, write the seven that are missing, and let a student who has a song only in homework see its recordings. _Done the same day: SNG-20 in the blueprint (doc 03)._
2. The "project of the week" card suggests the next step of the path.
3. The intermediate level (16 stages), when beginner recordings come in regularly.

## Calls made in this document (for the owner to check)

- The address is under `/dashboard/admin` and the menu item sits under "Utwory".
- The step's row shows in words why an exercise waits, instead of hiding the step.
- An exercise and a song of one stage are two steps, so one evening can move the bar by two.
