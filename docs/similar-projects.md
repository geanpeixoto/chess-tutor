# What to take from similar chess projects

Researched on 2026-12-28.

Ideas 1, 2, and 3 below are now in the app. The next one to consider is lines that return for review. The text below describes the app as it was before those changes.

I read each project's README and, for Lichess, some of its source code. I did not install or run the projects, so the feature descriptions are their authors' claims.

## Recommendations

| Order | Idea | Taken from | Effort | Why |
|---|---|---|---|---|
| 1 | London puzzles for beginners | Lichess puzzle database | Medium | The tutor has no tactics practice, and tactics decide most beginner games. |
| 2 | An arrow that shows the threat you missed | Tintin's Chess Analysis | Small | The coach already knows the reply. It only describes it in text today. |
| 3 | Practice from your own mistakes | Second, Tintin's Chess Analysis | Medium | The coach already detects the mistakes, then forgets them. |
| 4 | Lines that return for review | tabia, Listudy | Small | A line marked complete never comes back, so you can forget it. |
| 5 | An opponent that errs like a person | Maia | Large | The current opponent picks weaker moves at random, which can look unnatural. |

### 1. London puzzles for beginners

Lichess publishes [6,217,718 rated and tagged puzzles](https://database.lichess.org/#puzzles) under the CC0 license, which allows any use. Each puzzle lists its themes, and many also name the opening of the original game.

I checked the first 30 MiB of the 311 MB file, which held 627,778 puzzles:

- 2,783 came from London System games.
- 828 of those had a rating of 1100 or less and a popularity of 80 or more.
- You play White in 533 of the 828.
- 531 are mate in one. Forks (78), discovered attacks (40), and hanging pieces (30) also appear.

The sample is about a tenth of the database, so the full file should hold several thousand suitable puzzles. A few hundred are enough. The build needs a script that picks a balanced set, because an unfiltered set would be mostly mate in one.

The first move in each puzzle belongs to the opponent. The puzzle starts after that move. In mate-in-one puzzles, any checkmate counts as correct.

### 2. An arrow that shows the threat you missed

[Tintin's Chess Analysis](https://github.com/Chess-analysis-mcp/tintins-chess-analysis) draws a red arrow for the reply that punishes your move. Our coach writes "Black can play Rxh7 and take your queen" and draws nothing. `review()` in `src/coach.js` already reads that reply from Stockfish, so it can return the squares for the arrow.

### 3. Practice from your own mistakes

[Second](https://github.com/Mohammed-Ashour/second) shows you the position just before your mistake and asks what you would play this time. It imports games from Lichess and Chess.com to find those positions. We do not need the import, because the coach sees each mistake as you make it. The tutor can save the position when the coach stops you, then offer it again on another day.

A mistake position can have several good answers. Accept any move that `review()` does not call a mistake, not only Stockfish's first choice.

### 4. Lines that return for review

[tabia](https://github.com/daxaur/tabia) is the closest project to ours. It is a static page that runs Stockfish in the browser and keeps progress in `localStorage`. A line you play cleanly stays away for a while, and a line you miss returns soon.

Start with fixed gaps, such as 1, 3, 7, and 21 days. The [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) library calculates better gaps, but four lines do not justify it. Reconsider it when puzzles and mistakes also need a schedule.

### 5. An opponent that errs like a person

[Maia](https://github.com/CSSLab/maia3) predicts the move a person of a given rating would play. A [version for browsers](https://huggingface.co/bqrio/maia3-onnx) exists, and its smallest model is 6.7 MB. That model alone would more than triple our 2.6 MB file, before the runtime that it also needs.

Wait until you have played some Gentle and Casual games. If the opponent's mistakes feel random, test Maia then. We would also need to confirm that it loads from a local file, because Chrome blocked Stockfish from loading that way at first.

## A check on our coach

Lichess's [practice mode](https://github.com/lichess-org/lila/blob/master/ui/analyse/src/practice/practiceCtrl.ts) judges moves by the drop in winning chances, as our coach does. The formula is the same and the limits are close:

| Drop in winning chances | Lichess | Our coach |
|---|---|---|
| Small error | 6 points | 7 points, "Careful" |
| Serious error | 14 points, "blunder" | 15 points, stops you |

Lichess also has a middle grade, "mistake", between 6 and 14 points. We have no reason to change our limits.

## What to leave out

- **AI-written explanations.** [stefan-kp/chess_tutor](https://github.com/stefan-kp/chess_tutor) and [Chess Rocket](https://github.com/suvojit-0x55aa/chess_rocket) use a language model as the tutor. chess_tutor needs a Google Gemini API key and Chess Rocket needs Claude Code, so neither fits an offline app with no account. Tintin's makes AI optional and explains moves with Stockfish alone, which suits this project better.
- **A large opening library.** chess_tutor lists 12,379 openings. You are learning one.
- **Accounts and game import.** These help people who already have many games on other sites.
- **Streaks, ratings, and timed modes.** They reward volume. Slow, careful moves matter more for a beginner.

## Projects reviewed

Stars and dates come from GitHub on 2026-12-28.

| Project | What it is | License | Stars | Last push |
|---|---|---|---|---|
| [Lichess](https://github.com/lichess-org/lila) | Full chess site with lessons and practice | AGPL-3.0 | 19,214 | 2026-12-28 |
| [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant) | Desktop chess database and analysis | GPL-3.0 | 2,196 | 2026-12-20 |
| [Listudy](https://github.com/ArneVogel/listudy) | Training site with spaced repetition | AGPL-3.0 | 412 | 2026-09-27 |
| [Maia-3](https://github.com/CSSLab/maia3) | Engine that predicts human moves | AGPL-3.0 | 262 | 2026-05-25 |
| [lichess-puzzler](https://github.com/ornicar/lichess-puzzler) | Code that finds and tags Lichess puzzles | AGPL-3.0 | 184 | 2026-10-23 |
| [Maia platform](https://github.com/CSSLab/maia-platform-frontend) | Training site built on Maia | GPL-3.0 | 75 | 2026-12-28 |
| [Tintin's Chess Analysis](https://github.com/Chess-analysis-mcp/tintins-chess-analysis) | Game review and puzzles, optional AI | MIT | 72 | 2026-12-27 |
| [Chessdriller](https://github.com/gtim/chessdriller) | Opening practice from Lichess studies | None stated | 64 | 2025-12-02, archived |
| [tabia](https://github.com/daxaur/tabia) | Opening trainer in one static site | MIT | 29 | 2026-06-21 |
| [Chess Rocket](https://github.com/suvojit-0x55aa/chess_rocket) | Tutor that runs in Claude Code | GPL-3.0 | 25 | 2026-02-19 |
| [chess_tutor](https://github.com/stefan-kp/chess_tutor) | Stockfish opponent with an AI tutor | GPL-3.0 | 16 | 2026-11-20 |
| [Second](https://github.com/Mohammed-Ashour/second) | Turns your past mistakes into puzzles | MIT | 9 | 2026-12-28 |

## Licenses

Ideas are free to reuse. Code is not always.

- MIT code can go into this project if we keep its copyright notice.
- Our app is GPL-3.0. Adding AGPL-3.0 code, or the browser version of Maia, would bring AGPL terms with it. That matters if you put the app online.
- Do not copy code from Chessdriller, because GitHub reports no license for it.

## If you want lessons on the rules

Lichess orders its [beginner lessons](https://github.com/lichess-org/lila/tree/master/ui/learn/src/stage) as short tasks with one goal each, such as "escape" or "protect this piece". That structure is worth copying if you need to learn how the pieces move. Write our own positions, because the lesson code is AGPL-3.0.
