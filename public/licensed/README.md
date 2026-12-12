# Licensed tracks (not in the repository)

The game can play recorded music instead of its built-in synth soundtrack (Settings -> "Licensed tracks", on by default).
The audio files are copyrighted by their owners, so they are **not** committed (`public/licensed/*.mp3` is git-ignored).
Without the files the option does nothing and the synth soundtrack plays.

Install them from a folder that holds the extracted files (names end with the label):

```bash
npm run licensed -- "/path/to/folder"
```

| File | Original label | Plays |
|---|---|---|
| `house.mp3` | HOUSE | home scenes before floors 1-3 |
| `houseLate.mp3` | HOUSELate | home scenes after the third mission (before floor 4 and later, and the epilogue) |
| `fight1.mp3` ... `fight4.mp3` | FIGHT1-4 | floors 1-4 of a run |
| `fight5.mp3` ... `fight8.mp3` | FIGHT5-8 | the non-boss floors of endless laps (floors 6-9 ...) |
| `boss1.mp3` | BOSS1 | boss floors |
| `ending.mp3` | ENDING | victory screen |

Menu, casino and game over have no recorded track and keep the synth music.
