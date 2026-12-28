# Chess tutor

Open `chess-tutor.html` in a browser. It works offline and needs no account.

- **Learn the London** teaches four lines with arrows, then asks you to play them from memory.
- **Practice** gives you puzzles from London games. It also brings back positions where the coach stopped you, after 1, 3, 7, and 21 days.
- **Play with a coach** lets you play Stockfish. After a serious mistake, the coach stops you, shows the threat, and offers to take the move back.

The difficulty follows your results. Puzzles have a rating that rises when you solve one and falls when you miss one or use a hint. The opponent has nine levels. A win raises the level, unless you needed more than three hints or moves taken back. A loss lowers it, and so does leaving a game that you are losing badly.

Pawns that reach the last rank become queens. To choose another piece, type the move, such as `e8=N`.

Progress is saved in the browser you use.

## Change it

Run `npm install`, edit the files in `src`, then run `npm run build`. Lessons are in `src/lessons.js`, and the difficulty rules are in `src/level.js`. `npm test` checks every lesson move with Stockfish.

The app includes Stockfish and Chessground, both under GPL-3.0. If you share it, share the source under the same license.

## Update the puzzles

The puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), which is free to use under CC0. To pick a new set, run these commands. The download is about 311 MB.

```sh
curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst
zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-puzzles.mjs
npm run build
```

Ideas for new features are in [What to take from similar chess projects](docs/similar-projects.md).
