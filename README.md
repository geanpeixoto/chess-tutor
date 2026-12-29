# Chess tutor

[![CI](https://github.com/geanpeixoto/chess-tutor/actions/workflows/ci.yml/badge.svg)](https://github.com/geanpeixoto/chess-tutor/actions/workflows/ci.yml)

Learn the London System with short daily lessons, puzzles, and a coach that explains your mistakes. It is free and needs no account.

**[Open Chess tutor](https://geanpeixoto.github.io/chess-tutor/)**

The whole app is one HTML file. To use it offline, save the page from your browser, then open the saved file.

The first page is today's plan. The app builds it from your progress: mistakes that are due, a line to learn, puzzles, and a game. On your first visit, the plan has one lesson. To learn a different line, select **Change line** or pick one on the opening map. You can also go straight to puzzles, saved mistakes, or a game.

- **Lines** teach four ways to play the London with arrows, then ask you to play them from memory. The opening map shows where the lines branch and which ones you have learned.
- **Puzzles** come from London games. They keep coming until you stop.
- **Mistakes** are positions where the coach stopped you. They come back after 1, 3, 7, and 21 days.
- **Games** are against Stockfish. After a serious mistake, the coach stops you, shows the threat, and offers to take the move back.

In puzzles, mistakes, and games, the coach's comments stay in a record next to the board. Select a move or a comment to see that position again. In games, the pieces each side has taken are above and below the board, with the difference in points. If you start a new game, the app keeps one unfinished game for you to return to.

The difficulty follows your results. Puzzles have a rating that rises when you solve one and falls when you miss one or use a hint. The opponent has nine levels. The app suggests one for each new game, and you can choose another when you select **New game**. A win raises your suggested level, unless you needed more than three hints or moves taken back. A loss lowers it, and so does leaving a game that you are losing badly. Beating an easier opponent or losing to a harder one does not change it.

Progress is saved in the browser you use. It does not move between browsers, or between the website and a saved file.

## Change it

You need Node.js 22 or later.

```sh
npm install
npm run build
```

The build writes `chess-tutor.html`. Open that file in a browser to try your change.

- Lessons are in `src/lessons.js`.
- The difficulty rules are in `src/level.js`.
- The rules for today's plan are in `src/session.js`.

`npm test` checks the rules, and every lesson move with Stockfish. The browser tests play through the built page:

```sh
npx playwright install chromium
npm run build
npm run test:browser
```

GitHub Actions runs both sets of tests on every pull request. When a change reaches `main` and the tests pass, it publishes the page they tested to GitHub Pages.

## Update the puzzles

The puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), which is free to use under CC0. To pick a new set, run these commands. The download is about 311 MB.

```sh
curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst
zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-puzzles.mjs
npm run build
```

Ideas for new features are in [What to take from similar chess projects](docs/similar-projects.md).

## License

Chess tutor is licensed under [GPL-3.0-or-later](LICENSE), because it includes Stockfish and Chessground. If you share a changed version, share its source under the same license. [Third-party notices](THIRD_PARTY_NOTICES.md) lists the work it includes.
