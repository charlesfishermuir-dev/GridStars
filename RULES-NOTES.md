# Rules notes: how the app reads Rookie v0.3.1

Where the rules left a gap, the app picks the reading that is simplest for kids. Each choice is listed here, so you can change it if the table plays it differently. Most numbers live in `src/rules/rookie-v0.3.1.ts`; the choices below are in `src/engine/game.ts`.

## Privacy (kids' game: applies to every change, now and later)

- **No accounts, no sign-in, no names** beyond the coach nicknames typed on the New game screen.
- **Everything stays in this device's local storage** (games, History, seasons, settings). Nothing is sent anywhere. The only network use is loading the app itself from Netlify.
- **No analytics, ads, tracking, crash reporting or third-party SDKs of any kind.** No outside fonts, scripts or images either. Any future change must keep it this way.

## Ball and downs

1. **Safety:** a loss that leaves the ball **at or behind** the offense's own goal line (yard 0 or less) is a safety.
2. **Fumbles and interceptions** have no return. The other team takes over at the line of scrimmage, 1st and 10.
3. A **touchdown on 4th down** counts as converting the 4th down (+1 Momentum).
4. After a **BIG PLAY**, the doubled gain is still capped at the goal line. For stats, a touchdown counts only the yards to the goal line.
5. **Every change of possession starts a new drive:** touchdown, field goal, punt, turnover, failed 4th down, missed field goal or safety. Drives always alternate, so each team gets exactly 4.

## Momentum

6. **"Forcing a turnover" (+2)** means a fumble or interception only. A failed 4th down gives the defense +1 (the 4th-down stop), not +2. A missed field goal gives no Momentum.
7. **Gains stack:** a sack that also stops a 4th down gives +1 (sack) and +1 (stop). A defensive doubles win that is also a sack gives +1 and +1.
8. **Cards are paid for first,** with the Momentum the coach held before the snap. Gains from the play come after.
9. **Rally** is checked with the score at the moment the drive starts.
10. **Wasted Momentum** counts every gain lost at the cap, including the +1 at the start of each drive.
11. Avalanche Blitz can't take the offense below 0 Momentum. Nothing is counted as wasted for a loss.

## Play cards

12. A card **works** when it fits the coach's call and the coach can pay. It then costs its Momentum **even if its condition misses.** Examples: Play Action against BLITZ, Hot Route against COVER, Fire Zone when the offense didn't call SHORT, Safety Over the Top against SHORT. It worked but added nothing. That is the bluffing risk.
13. **QB Power is the exception.** Its text says it "only works if the ball carrier is the QB", so with any other ball carrier it is a decoy and costs nothing.
14. **QB Spy +3** applies only when the offense called RUN and picked the QB as the ball carrier. Against SHORT or DEEP it is +1.
15. **Press Man** checks the COVER rating of the defense's *picked* Player, not the anchor.
16. **Lead Block** adds the BLOCK rating of the offense's starting TE. With no starting TE it adds +0 (Thunder Hawks have no TE).
17. **Safety Over the Top:** "the defense wins the play" means the defense total is higher (margin below 0).
18. **Avalanche Blitz:** "wins by 4 or more" means a margin of −4 or lower.
19. A card from the wrong side (a defense card played on offense) is a decoy, like any card that doesn't fit the call.

## Players

20. **Only starters play.** Bench Players aren't listed on the Playmakers screen and can't be picked.
20b. **The Playmakers screen lists only legal picks** (changed Dec 22 2026): the call's pick slots from the rules, never the anchor, never the bench, and only offense positions (QB, RB, WR, TE) for the offense and defense positions (DL, LB, CB, S) for the defense. Since Dec 22 2026 **every starting defender except the anchor can be picked for any defense call**, +0 included (a CB on RUN STOP, a DL on COVER), the same way any offense starter can carry on RUN. Each Player shows their number for the call, +0 included, best first.
21. The **anchor** is the first starter in that slot, and can't also be the picked Player.
22. **RUN: any starting QB, RB, WR or TE can carry the ball,** even with no RUN number (shown as +0). Changed Dec 22 2026; before, a RUN number above 0 was needed. The OL is the RUN anchor.

## End of game

23. **Early end** applies only before the game's last drive (the 8th with 4 drives each). If the team about to start it is ahead, the game ends.
24. **Shootout:**
    - The team that had the ball first in the game goes first.
    - Each round, each team runs one play from the opponent's 10, and 10+ yards scores.
    - Shootout points are **not** added to the score. The result shows the shootout winner, and the export's Winner column names them.
    - Cards and Momentum gains still work in the shootout. No drive-start Momentum, no 4th down, no kicks.

## Stats and playtest numbers

25. **Shootout plays are left out** of player and team stats, plays per drive, call mix and matchup numbers. Cards and dead hands from shootout plays still count.
26. **Plays per drive** counts punts and field-goal tries as plays.
27. **Sacks, interceptions and forced fumbles** go to the defense's picked Player.
28. **Passing yards** go to the anchor QB. A sack is not a target. An interception is a target.
29. **Turnovers** (team stat and playtest) count fumbles and interceptions. 4th-down results are listed on their own.
30. **"Defense guessed the matchup right"** means the defense won the matchup bonus. The summary also shows "offense won" and "even".
31. **Minutes per drive** run from the end of the previous drive's last play to the end of this drive's last play, in active (unpaused) time.
32. **Dead hand** is tapped once per play per coach. The export's Dead hands A/B add these up for Team A and Team B.
33. The **Settings screen** changes apply to *new* games. A game keeps the settings it started with, and they are saved with it and printed in the summary.

## Night Owls and the +3 matchup bonus (added Dec 22 2026)

34. **Three teams.** Any two of Thunder Hawks, Cyclones and Night Owls can play. Each game saves the two rosters and decks it started with, so editing a team later doesn't change an old game.
35. **Default matchup bonus is +3** (was +2). Games saved before the change keep +2 and replay the same. History shows each game's bonus.
36. **Stunt and Fire Zone** take away the offense's *whole* matchup bonus, whatever the setting (+3, +5…).
37. **Jump Ball** (changed Dec 22 2026): "Your TE must be the target. Add your TE's CONTEST number." It only works on a DEEP call when the starting TE (Abby Schiller for the Owls) is the picked Player, the same way QB Power needs the QB to carry. With any other target (like Jonah Pike) it's a decoy: no bonus and no Momentum paid. The app says "Jump Ball: your TE must be the target." on the Playmakers and Result screens. With Abby as the target it adds her CONTEST, +3, for 1 Momentum.
38. **Each Owls card is 1 copy** (12 cards), since the list gave no copy counts.
39. **Owls Stars and clubs** were added later on Dec 22 2026 (see note 88). Stars aren't used in Rookie play.
40. **Export team names** always come from the rules file ("Thunder Hawks", "Cyclones", "Night Owls"), even if a team is renamed in Settings, so the Playtest Log stays consistent.
41. If you had already edited teams in Settings, the **Night Owls are added** to your saved teams automatically.

## "Before the roll" screen (added Dec 22 2026)

42. Shows when **Check my math is off** and Settings → "Show the dice grid before the roll" is on (the default). With Check my math on, the kids add it up themselves as before.
43. **Starting totals and the grid come from the app's own play math**: each of the 36 dice pairs is run through the same code as a real play. That means the grid can't disagree with the result screen, including cards, decoys, Stunt/Fire Zone, doubles, 4th down, safeties and the shootout.
44. **Grid colors:** dark green = first down, touchdown or shootout score; green = gain of 7+; gray = smaller gain or incomplete ("Miss"); red = loss, sack, turnover, safety or a 4th-down stop ("Stop!"). Doubles boxes have a dashed gold border with "BIG ×2" (BIG PLAY), "D ⚡+1" (defense Momentum) or "dbl" (doubles, no bonus).
45. **Chances** are out of the 36 dice pairs. "First down" doesn't count touchdowns (they're listed on their own). "Turnover" counts interceptions, fumbles and 4th-down stops. Sacks and safeties are listed only when they can happen.
46. **"What you need"** lines use the difference between the two dice. Doubles always have a difference of 0, so they get their own line.

## WR Reverse and RB Screen (added Dec 22 2026)

47. **Decks are 13 cards:** Thunder Hawks and Night Owls each add 1 WR Reverse; Cyclones add 1 RB Screen. Nothing was removed.
48. **WR Reverse** (offense, RUN, 1 Momentum): "A WR carries the ball. Add the WR's YAC. RUN STOP gets no matchup bonus." The RUN playmaker must be a starting WR. The total is the OL anchor's RUN + the WR's RUN (often +0) + the WR's YAC. If the defense called RUN STOP, the defense's *whole* matchup bonus is taken away, the mirror of Stunt. Against BLITZ or COVER there's no defense bonus to take away (RUN vs BLITZ is even; RUN vs COVER goes to the offense, which keeps its bonus).
49. **RB Screen** (offense, SHORT, 1 Momentum): "Your RB is the target. Use his RUN number. +2 if the defense called RUN STOP." The SHORT playmaker must be the starting RB, who uses his RUN number instead of SHORT (Brooks Muir: +3, not +1). The card adds +2 more only against RUN STOP. Screens show the swap as "Brooks (RUN) +3". On the Playmakers screen, once RB Screen is played, Brooks is listed as "~~SHORT +1~~ RUN +3" and sorted by the number he'll really add. Any card that swaps a rating shows it this way.
50. **Wrong playmaker = decoy**, the same way as Jump Ball and QB Power: no effect, no Momentum paid. The Playmakers screen warns ("WR Reverse: a WR must carry the ball." / "RB Screen: your RB must be the target." / "QB Power: the QB must carry the ball."), and the result screen shows the same words.
51. Both cards run through the same play math as every other card, so the Before-the-roll totals, the dice grid, Check my math, stats and the export always agree. The play-by-play CSV writes the card name exactly ("WR Reverse", "RB Screen") and "worked" or "decoy".

## Season mode (added Dec 22 2026)

52. **A season is a list of finished games.** New games join the current season when they finish. Any game can be added or removed with the chip on its History row. The first time Season opens, Season 1 starts with every finished game already in History. "Start a new season" archives the current one (Past seasons, read-only) and starts an empty one.
53. **Only games played in the app count**, since every stat comes from the play-by-play. Games are replayed from their saved plays, so each one keeps the rules it was played with (e.g. +2 or +3 matchup bonus).
54. **Plays** = offensive scrimmage plays; punts and field goals are counted on their own. **Yards** include sack losses. Shootout plays are left out of stats (as in rule 25), but their cards and dead hands count.
55. **Passing** goes to the QB anchor on SHORT and DEEP: attempts don't include sacks; an interception is an attempt. **Receiving** goes to the playmaker on a completed SHORT or DEEP. **Rushing** goes to the playmaker on RUN; a fumble is a carry for 0 yards.
56. **Sacks** are split: half to the defense's anchor, half to its playmaker. **Interceptions** go to the defense's playmaker. **4th-down stops** are a team stat.
57. **Turnovers lost** = fumbles + interceptions thrown. **Takeaways** = fumbles + interceptions forced. **Stops** (Defense of the Year) = opponent punts forced + 4th-down stops + takeaways.
58. **MVP** = rushing + receiving + passing yards, plus 20 per rushing, receiving or passing TD. Ties are shared ("A & B"). **Big-Play Threat** needs at least 5 catches. An award with no qualifier shows "—".

## Play vs. the Computer (added Dec 22 2026)

59. **Either coach can be the Computer** (New game: 🧒 Person / 🤖 Computer, then Easy, Normal or Hard). A kid can play solo, or watch two computer teams ("Next play" one at a time, or "⏩ Sim to the end"). A computer coach is named "Computer". Its difficulty and a random seed are saved with the game, so a refresh or replay never changes what it did.
60. **The computer's hand:** the app shuffles the computer team's 13-card deck (from the seed) and deals it the same way a person draws: 3 cards to start, +1 at each new drive (rule: both coaches draw), +1 for each Safety Over the Top draw, minus the cards it played. It only plays cards from that hand, and only if it can pay the Momentum.
61. **How it picks a call (Normal):** for every call it could make, with each card in its hand that fits that call (or no card), against each of the other coach's 3 calls, it works out the average result over all 36 dice rolls using the real play math: ratings, the matchup bonus, card effects, the Result chart, doubles. It scores where each result leaves the game (down, distance, field position, points, turnovers, and Momentum spent at about 1/3 of a point each), so short yardage favors the call most likely to get the yards and near the end zone favors the call most likely to score. It assumes the other coach plays no card and their best-rated Player. Then it solves that small game for the mix the other side can't exploit, and picks from the mix at random.
62. **Easy** is predictable: 60% its best-rated call (anchor + best Player), 20% each of the other two, with its best card for that call. **Hard** starts from the Normal mix and, once the other coach has made 3 or more calls in that role (offense or defense), leans toward the best answer to their habits: up to half the time by about 6 calls.
63. **It never sees the kid's call.** Its call and card are decided from the game so far when the huddle opens, before anyone taps anything, and stay hidden ("🤫 Call picked") until the kid taps "Lock in my call". Its card shows face down until the snap.
64. **Its playmaker** is picked after the calls and cards are revealed, without waiting for the kid's pick. It takes the legal Player with the best head start, and if it played a card with a playmaker rule, a Player the card works with: Jump Ball → the TE, WR Reverse → a WR, RB Screen → the RB, QB Power → the QB.
65. **Dead hand (computer):** it played no card and no card in its hand fits its call. A computer that chooses not to play a card it has isn't a dead hand.
66. **Dice:** the app rolls the computer's die ("🎲 Roll for …"). The kid rolls a real die and taps it in, unless "App rolls my die too" was turned on for the game. Computer vs computer: the app rolls every die.
67. **4th down (computer offense):** on the game's last drive, behind or tied, it never punts and only kicks if it's down 1–3 (so the kick ties or wins) and the make chance is at least 50%. Otherwise Normal and Hard compare the value of going for it, punting and a field goal. Easy kicks if the make chance is 2/3 or better, goes for it on 4th & 2 or less or from the other team's 40 or closer, otherwise punts. The app rolls the kicker's die.

## The Lab (added Dec 22 2026)

68. **Settings → 🧪 Lab** (a small button at the bottom, so kids don't wander in). Pick two teams, a number of games (up to 1,000) and a seed. Both coaches are Normal; the games use the current Settings (matchup bonus, drives, Momentum cap and per-drive) and the current rosters and decks. The coin flip is random from the seed. **Same seed + same teams + same Settings = the same results.** Nothing is saved to History or the season.
69. **Reported:** win % (and wins, ties), average score, games decided in a shootout, plays per drive and per game, offense and defense call mix, yards per play by offense call (regular plays; sacks count as negative yards), % of coach-snaps with a dead hand (2 coach-snaps per play, shootouts included), and cards played per game for each team. "⬇️ Export CSV" saves the same numbers plus the Settings used.
70. Speed: about 20 seconds for 1,000 games on a laptop; a phone is slower. A progress bar shows how far it's got.

## Card Database (added Dec 22 2026)

71. **Home → 🃏 Cards:** every Player (every team, bench included) and every Rookie card, read-only. No collecting or unlocking. It reads the same rosters and decks the app plays with (including any roster edits in Settings).
72. **Filters** work on both lists: Team (Players on that team / cards in that team's deck), Position, Call (Players whose position plays in that call / cards that fit it) and Type (offense or defense).
73. **"Cards that use" a Player's numbers:** Jump Ball → the TE's CONTEST, Lead Block → the TE's BLOCK, WR Reverse → a WR's YAC, RB Screen → the RB's RUN, QB Power → the QB's RUN, Press Man → the picked defender's COVER. Each one says whether that card is in the Player's own team's deck. Every card for a call also adds to that call's number, so those aren't listed.
74. **A card shown once** even when several decks have it, with the copies in each deck (e.g. Quick Slant: Hawks ×2, Owls ×1).

## Balance changes and the Ironclads (Dec 22 2026)

75. **Why these changes:** Charlie ran a 3,000-games-per-matchup simulation. Two calls were too weak for their team, so a matchup kept going one way. The printed cards already have these numbers.
    - **Thunder Hawks, LB Kenji Vale: BLITZ +1 added** (now RUN STOP +2, BLITZ +1, COVER +1). Before, the Hawks' BLITZ was only Bram's +1 plus a +0 pick, so BLITZ was barely a threat and offenses could ignore it. Now Hawks BLITZ = Bram +1 + Kenji +1 = **+2**.
    - **Cyclones, QB Mateo Reyes: DEEP +1 → +2** (now SHORT +1, DEEP +2, RUN +2, READ +3). Cyclones DEEP = Mateo +2 + Bo +1 = **+3** (was +2), so DEEP is a real option for them instead of a call defenses could leave open.
    - **Ironclads, LB Dakota Rhee: RUN STOP +1** (lowered from +2 before the team shipped). Ironclads RUN STOP = Bruno +2 + Dakota or Quinn +1 = **+3**; BLITZ = Bruno +3 + Dakota +2 = **+5**.
76. **Old games keep their rosters.** Every game saves its own copy of both teams (rosters and decks) when it starts, so History, Season stats and exports of games played before Dec 22 still show and replay with the old numbers (Kenji BLITZ —, Mateo DEEP +1). New games use the new numbers.
77. **Teams edited in Settings** get the change too, as long as that Player's ratings were still exactly the old ones. If you had changed Kenji or Mateo yourself, your edit is kept.
78. **Ironclads** (color #B4530F; exact name "Ironclads" in every export). Starters: QB Cole Brannigan, RB Tank Okafor, WR Jalen Frost, TE Hollis Grey, OL Ed Lund, K Nils Ekberg, DL Bruno Vance, LB Dakota Rhee, CB Sage Whitfield, CB Remy Cole, S Quinn Mercer. Bench (not used in Rookie): DL Ty Abara, RB Leo Pratt, S Mack Ferris. Stars and clubs: see note 88. Any two of the four teams can play.
79. **Ironclads deck** (13 cards, 1 copy each): Inside Zone, Lead Block, Counter, Quick Slant, Check-Down, Play Action, Gap Control, QB Spy, Cover 2, Press Man, Zone Blitz, Stunt, Strip Sack. Every deck is now 13 cards.
80. **Strip Sack** (defense, BLITZ, 1 Momentum): "If this play is a sack, the ball comes loose: it's your ball."
    - Like any card that fits its call, it **works and is paid for** whenever the defense called BLITZ and has the Momentum. If the play isn't a sack it does nothing, but the Momentum is still spent.
    - **On a sack:** the 7-yard loss happens first, then it's a fumble. The defense takes over at the spot where the sack ended (e.g. sacked at the offense's 25 → offense's 18 → defense ball on the opponent's 18). The defense gets +1 Momentum for the sack and +2 for the turnover (cap still applies). The drive ends as a Turnover.
    - **Stats:** both a sack (game stats: the defense's playmaker; season: split anchor/playmaker as usual) and a **forced fumble** (the defense's playmaker). It counts as a turnover lost / takeaway. The play-by-play CSV writes the result as "strip sack".
    - **My reading:** a strip sack that ends in or behind the offense's own goal line is still a **safety** (2 points, and the defense gets the ball anyway). It can only happen from inside the offense's own 8.
    - Before the roll: sack cells show **"Strip! Ball"** in red, and strip sacks count as turnovers in the chances.
    - The computer coach knows Strip Sack: on a sack it values the result as a turnover at that spot.
81. **Forced fumbles now count in Season stats** for every fumble, not just strip sacks (to the defense's playmaker, like in game stats): a new FF column in the Defense leaders and the season CSV.

## Hawks lineup: Maddox Muir starts, Rio Banks to the bench (Dec 22 2026)

82. **Roster swap only; no ratings changed.** The Hawks' starting WRs are now Tre Kestrel and **Maddox Muir** (SHORT +1, DEEP +3). **Rio Banks** (SHORT +2, RUN +1, YAC +2) is a bench WR next to Dez Harlan, so he isn't a Rookie playmaker.
83. **Why:** with Maddox on the bench, the Hawks' Rookie DEEP was Everest +2 + 0 = **+2**, so their offense was SHORT or nothing, and defenses could sit in COVER (which beats SHORT). With Maddox starting, DEEP is Everest +2 + Maddox +3 = **+5**, which the balance simulation needs. In the app's Lab (Normal coaches, 500 games each, seed 11) Hawks vs Night Owls went from about 11% to 57% Hawks wins. It also went from 32% to 46% vs the Cyclones and from 38% to 56% vs the Ironclads.
84. **Playmakers screen:** Hawks DEEP offers Maddox +3 and Tre +0. SHORT offers Tre +3, Milo +2, Maddox +1. RUN offers Everest +1, Milo +1, Tre +0 and Maddox +0.
85. **WR Reverse still works for the Hawks:** with Tre carrying, the total is Gideon +1 + Tre RUN +0 + YAC +2 = +3 before the die. Maddox can carry it too, but he has no YAC, so the card adds +0.
86. **Old games keep their lineup:** each saved game has its own copy of the rosters, so games from before the swap still show Rio as a starter, replay the same way, and keep his stats in History and Season. Player ids didn't change.
87. **Teams edited in Settings** get the swap too, if Maddox was still on the bench and Rio still starting. If you had set the Hawks lineup yourself, it's kept.

## Stars and clubs for the Night Owls and Ironclads (Dec 22 2026)

88. **Every Player on all four teams now has 1–5 Stars and a club** (Dragons, Bighorns, Gales or Glaciers), matching the printed cards. No ratings changed, and Stars still don't affect Rookie play. They show where the Hawks' and Cyclones' already did: a Player's page in the Card database, and the roster editor in Settings (with each team's starter Stars total).
    - Night Owls: Cal Whitaker 3 Gales, Dante Ruiz 3 Bighorns, Jonah Pike 2 Glaciers, Abby Schiller 4 Gales, Hank Doyle 3 Bighorns, Lars Pettit 2 Glaciers, Marcus Kane 3 Dragons, Noah Schiller 4 Gales, Zoe Lindqvist 3 Glaciers, Ruby Okoro 2 Bighorns, Wes Calder 3 Dragons; bench Kit Navarro 2 Gales, Arlo Fenn 2 Glaciers, Sully Boone 2 Bighorns.
    - Ironclads: Cole Brannigan 2 Bighorns, Tank Okafor 3 Bighorns, Jalen Frost 3 Glaciers, Hollis Grey 2 Dragons, Ed Lund 2 Glaciers, Nils Ekberg 3 Glaciers, Bruno Vance 4 Dragons, Dakota Rhee 3 Gales, Sage Whitfield 3 Gales, Remy Cole 2 Bighorns, Quinn Mercer 3 Dragons; bench Ty Abara 2 Gales, Leo Pratt 2 Glaciers, Mack Ferris 2 Bighorns.
    - Teams saved from Settings get them too, for any Player who still had 0 Stars and no club. Games saved before this keep their old blank copies, which only matters for display, since Stars aren't used in play.

## Ironclads: Jalen Frost SHORT +3 (Dec 22 2026)

89. **Ironclads WR Jalen Frost: SHORT +2 → +3** (now SHORT +3, DEEP +2, YAC +1). Ironclads SHORT = Cole +1 + Jalen +3 = **+4** (was +3).
    - **Why:** with the Hawks lineup swap the Ironclads became the weakest team, losing 40–60 to both the Hawks and the Night Owls. Charlie compared three +1 SHORT/DEEP boosts in the Lab (Normal coaches, 1,000 games per matchup, seed 2026, first possession alternating). This one (version A) had the smallest average distance from 50% across all six matchups: 5.1 points (live was 5.9). The Ironclads went from 42% to 51.5% overall: Hawks–Ironclads 55–45, Night Owls–Ironclads 52–48. Cyclones–Ironclads moved to 39–61, now the biggest gap. With Hard coaches (500 games) it held: average 6.2 points from 50% (live 6.8), Ironclads 50.5% overall.
    - **Why Jalen and not the QB:** raising Cole's SHORT instead (version C) played identically in the Lab, because the computer always throws SHORT to Jalen. At the table it would help every SHORT throw. Raising Jalen only helps when a kid picks the right receiver. Charlie chose Jalen.
    - Old saved games keep Jalen at SHORT +2. Teams saved from Settings get +3 unless you had changed Jalen yourself.
    - **Worth watching:** Cyclones vs Ironclads (39–61 in the Lab).

## Cyclones: Eli Strand SHORT +3 (Dec 22 2026)

90. **Cyclones WR Eli Strand: SHORT +2 → +3** (now SHORT +3, CONTEST +1). Cyclones SHORT = Mateo +1 + Eli +3 = **+4** (was +3). No other ratings changed.
    - **Why:** after Jalen Frost's boost (note 89), Cyclones–Ironclads was the biggest gap: **39–61**. Charlie tested four one-point fixes in the Lab (Normal coaches, 1,000 games per matchup, seed 2026, first possession alternating; each win % can be off by about 1.5 points by chance):

      | | Live | Nova RUN STOP +1 | Mara COVER +3 | **Eli SHORT +3** | Tank RUN +2 |
      |---|---|---|---|---|---|
      | Cyclones – Ironclads | 39 – 61 | 57 – 43 | 48 – 52 | **51 – 49** | 60 – 40 |
      | Hawks – Cyclones | 48 – 52 | 48 – 52 | 22 – 78 | 45 – 55 | 48 – 52 |
      | Cyclones – Night Owls | 45 – 55 | 59 – 41 | 53 – 47 | 49 – 51 | 45 – 55 |
      | Furthest from 50% (all 6) | 11.2 | 8.9 | 28.3 | **5.7** | 19.7 |
      | Average distance from 50% | 5.1 | 5.1 | 7.7 | **3.2** | 9.7 |

    - With Eli at +3, every matchup is within 6 points of 50% (Normal coaches). Overall win %: Hawks 52, Cyclones 52, Night Owls 49, Ironclads 47. The Cyclones score 13.4 a game against the Ironclads (was 10.8).
    - **Why Eli and not Nova's RUN STOP:** the Cyclones' RUN STOP is weak (+2), so they called it on only 3% of snaps. But fixing it overshot: the Cyclones beat the Owls 59–41. Eli gives the Cyclones a real second offensive call next to their RUN (+5).
    - **Hard coaches** (500 games per matchup): it held. Cyclones–Ironclads 50–50. Average distance from 50% went from 6.2 to 4.5 points, the furthest from 11.6 to 10.0. The biggest gap left with Hard coaches is Hawks–Night Owls at 60–40, which this change doesn't touch.
    - **Playmakers with RB Screen:** Brooks (RUN +3 with the card) is now level with Eli (SHORT +3) at the top of the SHORT list.
    - Old saved games keep Eli at SHORT +2. Teams saved from Settings get +3 unless you had changed Eli yourself.

## Real hands vs the Computer (Dec 22 2026)

91. **Vs Computer games use real hands**, following the printed Rookie rules. Two-player games are unchanged: the card picker shows the whole deck, because players hold paper cards.
92. **The deal:** at kickoff each team's 13-card Rookie deck is shuffled, and the person and the computer are each dealt 3 cards. The first drive then starts, and both sides draw 1 for it (the app has always said "New drive: both coaches draw 1 card" at kickoff), so each side holds **4 cards at the first snap**.
93. **Redraw (the person only, once, before the first snap):** "🔄 Redraw my 3 starting cards" on the scoreboard. The 3 dealt cards go back into the deck, it's shuffled, and 3 new cards are drawn. The first drive's card is then drawn from the reshuffled deck, so all 4 cards can change.
94. **Every new drive:** each side draws 1 card, alongside the existing +1 Momentum.
95. **Playing a card:** the person's card picker shows only the cards in their hand. Any played card leaves the hand for that team's discard pile, whether it worked or was a trick (a decoy). **"Draw a card"** (Safety Over the Top winning the play) draws from that team's deck.
96. **Empty deck:** that team's discard pile is shuffled into a new deck.
97. **The computer** plays only from its own hand, and never sees the person's hand or call. On screen: "🃏 Your hand: 4 cards" (the cards are shown) and "🤖 Computer: 4 cards (face down)".
98. **Dead hand** (vs Computer, for both sides): the side has cards, but none of them fit its call (an offense card for an offense call, a defense card for a defense call). It's worked out automatically, so the "Dead hand" button is gone in vs Computer games. An empty hand isn't a dead hand. Two-player games keep the button.
99. **How it's saved:** hands are never stored. Like everything else, they're worked out from the saved game (a deck seed plus the plays so far), so Undo and replay always give the same hands. The redraw is saved as part of the game's setup.
100. **Games saved before this:** a vs Computer game still in progress gets fresh hands when it's reopened: 3 cards each, dealt from the next play on, then the usual draws. Its earlier plays aren't changed.
101. **The Lab** uses real hands too (both computers). This changes Lab numbers a little compared with runs before Dec 22 2026: the old Lab never reshuffled the discard pile, and an empty hand used to count as a dead hand.

## The broadcast look (Dec 22 2026)

102. **Looks only: no rule, number or saved game changed.** The new look reads the same game records as before. Nothing in `src/rules` or `src/engine` changed, and all 200 tests pass unchanged. Old saved games open and replay exactly as before.
103. **What's new on screen:**
     - A dark stadium background.
     - The scoreboard is a TV bar, with Momentum shown as glowing pips.
     - The field strip's ball, line of scrimmage (blue) and first-down line (yellow) slide when the ball moves.
     - Call tiles are big buttons, each with an icon: RUN 🏃, SHORT 🎯, DEEP 🚀, RUN STOP 🧱, COVER 🛡️, BLITZ 🔥.
     - Play cards look like trading cards, with the cost on a gold coin.
     - Each team's color is used wherever that team appears. Text in a dark team color (Night Owls purple) is lightened so it can be read on the dark background.
     - Every screen and button is still where it was.
104. **The moments:**
     - **The reveal:** both calls slide in and clash, then "MATCHUP! +3" flashes in the winner's color.
     - **The roll:** a tumbling 3D die, about 1 second, for each team. The roll uses the same dice as before: the computer's dice and "App rolls my die too" are unchanged, and a kid who taps a number on the die pad still decides that die.
     - **After the roll:** the running total counts up from the head start. The total is hidden while Check my math is on, so kids still add it up themselves. The dice grid stays visible during the roll and lights up the rolled box when the dice land.
     - **Big results** get a full-width banner: TOUCHDOWN (with confetti), BIG PLAY, INTERCEPTION, FUMBLE, SACK, SAFETY, STOPPED ON 4TH DOWN, FIELD GOAL IS GOOD, or NO GOOD. Other plays get a small toast such as "+7 yards, first down!".
     - **Doubles** shake the screen a little.
     - **Game over** shows a winner screen: the team name, the final score, and the longest play, most yards and turnovers.
105. **Nothing slows a game down:** every animation is 3 seconds or less, and a tap anywhere skips it. With the device's "Reduce motion" setting on, there's no shake, confetti, tumble or slide: just quick fades.
106. **Sound (OFF by default):** use the 🔇/🔊 button on the scoreboard. Sounds: a dice rattle, a whistle at the end of every play, a crowd cheer on touchdowns and made field goals, and an "ohhh" on turnovers. They're made in the browser (Web Audio), so there are no sound files and nothing is downloaded. The setting is saved on this device only.
107. **Privacy unchanged:** the scoreboard font (Bebas Neue) is bundled inside the app, not loaded from Google Fonts. It's cached for offline play like everything else. There are still no accounts, no analytics and no third-party calls.
108. **Home screen** (same day) now matches the broadcast look. It has a "GAME DAY · ROOKIE" tag, the glowing GridStars title, a small field strip, and a badge for each team in its own color, using team names as saved on this device. The menu buttons are big and chunky, each with an icon. They're the same buttons in the same order.

## Vs the Computer: call and card together in the Huddle (Dec 22 2026)

109. **The Huddle now follows the printed rules.** In a vs Computer game, the person picks their call **and** their card (or No card) together in the Huddle, then taps "Lock in my call & card". The computer has already picked its call and card, face down. The **Snap** then shows both calls and both cards at once.
     - **Before:** the person locked in a call, saw the computer's call, and only then chose a card. That let them pick a card knowing what the computer called.
110. **The computer never sees the person's call or card.** Its call and card are worked out from the game so far, when the Huddle opens, before anyone taps anything. Nothing the person picks changes them. It plays only from its own hand.
111. **No going back after the Snap.** Once everything is face up, Back is turned off on the Snap screen, so a call or card can't be changed after seeing the computer's. Back still works on later steps, and Undo still takes back a finished play.
112. **Two-player games are unchanged:** calls first, then cards (offense commits first, then defense), then the Snap. The app is only recording the paper cards there.
113. **Redraw** is now labelled "Redraw my starting hand". As before, it's offered only to the person, only once, and only before the first snap, in a game dealt from kickoff. After any play is recorded it's gone, and it's never offered in two-player games.
114. **Saved games are unaffected.** Only the screen order changed. The game record (calls, cards, Players, dice) and how it replays are the same.

## Polish: the printed-card look (Dec 22 2026)

115. **Looks only again.** No rule, number or saved game changed. All tests still pass.
     - **No emoji anywhere in the interface:** words instead, or nothing.
     - **Call icons** are one set of bold line icons drawn in the app: a runner (RUN), a short arrow (SHORT), a long arcing arrow (DEEP), a wall (RUN STOP), a shield (COVER) and a lightning bolt (BLITZ).
     - **Football and mute button:** the football on the field strip is a small drawn ball, and the mute button is a drawn speaker.
     - **Engine text with emoji:** text the engine writes with emoji (season award titles, the dice grid's "D ⚡+1" note) is shown without the emoji ("D Mom +1"). The engine's own text is unchanged, so its tests are too.
116. **Background and colors:** a very dark green-black turf with faint yard lines. Team colors are the only bright colors.
     - Main buttons are chalk white.
     - Gold appears only on the Momentum cost coin and the yellow first-down line.
     - The striped "highlighter" label is used only on the two team names in the scoreboard. Every other label is plain bold.
117. **Play cards look like the printed Rookie cards:**
     - Portrait shape, with a team-color frame.
     - The card name at the top, with the Momentum cost on a gold coin.
     - "Offense card" or "Defense card", the icon of the call it fits, and badges for the calls it fits (RUN, SHORT and so on).
     - The rules text at the bottom.
     - **Tapping:** in a vs Computer game, tapping a card in your hand shows it big. In the Huddle that big view has a "Play this card" button. Two-player games still pick with one tap, since they're recording paper cards.
118. **Player portraits:** a Player's card art goes in `src/assets/portraits`, named like `everest-muir.png`.
     - Those Players get a small round portrait on the playmaker list, the computer's pick, Stars of the game and the Cards page.
     - The images are bundled into the app, so they work offline and nothing is loaded from elsewhere.
     - Players without a file show no portrait.
119. **The "Powered by Netlify" badge** isn't part of the app. Netlify adds its own script (`/.netlify/scripts/hud`) to every page of sites on its free plan. Hiding the badge is locked to paid Netlify plans (Project configuration → General → "Powered by Netlify badge"). Hosting that adds nothing to the page, such as GitHub Pages (`npm run build:github`), avoids it.

## Stars match the printed cards (Dec 22 2026)

120. **Stars now follow the printed cards' rule.**
     - **The score:** every call rating (RUN, SHORT, DEEP, RUN STOP, COVER, BLITZ) counts in full, every extra (READ, YAC, CONTEST, BLOCK, BALL, KICK) counts half, and a named Pro ability adds +1.
     - **Score to Stars:** 0–1.5 = 1★, 2–3 = 2★, 3.5–4.5 = 3★, 5–6 = 4★, 6.5 and up = 5★.
     - The numbers live in `STAR_RULE` in the rules file. **Ratings and clubs didn't change.** Stars don't change any play math, so games, the Lab and saved games play exactly as before.
121. **Pro abilities:** ten printed cards have one (13 since note 126). Hawks: Tre Kestrel, Maddox Muir, Kenji Vale, Nia Castillo. Cyclones: Brooks Muir, Anders Wahl, Nova Sterling, Rook Halvorsen, Gus Varga, Ike Frostad. The Night Owls and Ironclads have none.
     - The app records only *that* a card has one (it counts toward Stars and shows as "Pro ability" on the Cards page). The ability itself isn't part of Rookie.
122. **New Stars** (32 Players changed):
     - **Hawks:** Everest 5, Milo 3, Tre 4, Maddox 4, Gideon 1, Pip 1, Bram 2, Kenji 4, Nia 3, Ari 1, Jude 3; bench Rio 3, Dez 3, Lucas 2.
     - **Cyclones:** Mateo 5, Brooks 4, Eli 3, Bo 2, Anders 3, Finn 1, Nova 3, Rook 4, Theo 2, Ines 2, Mara 3; bench Juno 3, Gus 3, Ike 3.
     - **Night Owls:** Cal 4, Dante 2, Jonah 3, Abby 4, Hank 2, Lars 1, Marcus 2, Noah 4, Zoe 2, Ruby 2, Wes 2; bench Kit 2, Arlo 3, Sully 2.
     - **Ironclads:** Cole 2, Tank 3, Jalen 4, Hollis 2, Ed 1, Nils 1, Bruno 4, Dakota 2, Sage 3, Remy 2, Quinn 2; bench Ty 2, Leo 2, Mack 2.
     - **Starter totals:** Hawks 31, Cyclones 32, Night Owls 28, Ironclads 26.
123. **1★ to 5★ everywhere:** the Cards page shows 1 to 5 stars, and the Stars box in Settings takes 1–5.
124. **Teams saved from Settings** get the new Stars only for Players whose Stars are still the old printed number. Stars a coach typed in are kept. Pro abilities are filled in from the rules file.
125. **A test recomputes every Player's Stars** from the rule and checks them against the rules file, so a later rating change that should move a Player's Stars fails the tests until the Stars are updated too.
126. **Pro abilities by name (13 cards).** Three more Players have a Pro ability: Everest Muir, Mateo Reyes and Jude Rennick. Each ability is now stored by its printed name, and the Cards page shows it ("Pro: Ball Hawk") instead of just "Pro ability".
     - **Hawks:** Everest Muir **Quick Rhythm**, Tre Kestrel **Slot Technician**, Maddox Muir **Deep Threat**, Kenji Vale **Thumper**, Nia Castillo **Ball Hawk**, Jude Rennick **Robber**.
     - **Cyclones:** Mateo Reyes **Read Master**, Brooks Muir **Downhill**, Anders Wahl **Road Grader**, Nova Sterling **Strip Rush**, Rook Halvorsen **Heat**, Gus Varga **Spy**, Ike Frostad **Run Stuffer**.
     - **No Stars change:** Everest (score 8) and Mateo (7.5) are already at the 5★ cap, and Jude (4.5) is still 3★.
     - **The test** checks every Pro ability against this printed list, by Player and name, not against Stars.
     - **Teams saved from Settings** get the ability names filled in, including teams saved earlier today with the yes/no version.
     - The abilities themselves still aren't part of Rookie play.

## Player portraits (Dec 22 2026)

127. **Small round portraits** now show in four places: the playmaker list (and the computer's pick), the Cards page (the list and each Player's page), and the game-over screen (the Longest play and Most yards highlights, and Stars of the game).
     - **With art:** Everest Muir, Brooks Muir, Maddox Muir, Abby Schiller and Noah Schiller show their card art.
     - **Without art:** every other Player shows their position (QB, WR, LB…) in a circle of their team's color.
128. **The art is a temporary AI placeholder.** It lives in its own folder, `src/assets/portraits/placeholder/`.
     - **Which set shows:** `src/portraits.json` (`{ "enabled": true, "set": "placeholder" }`) chooses the set.
     - **To use hand-drawn art later:** add a folder such as `hand-drawn/` with the same file names (`everest-muir.jpg`…) and change `"set"`. No code changes.
     - **To turn portraits off for everyone:** set `"enabled": false`.
     - **On one device:** Settings → "Show player portraits" turns them off there.
129. **Kept small:** the 512 × 512 originals were shrunk to 192 × 192 (about 28 KB each, 148 KB for all five). They're bundled with the app and cached for offline play. Nothing is loaded from anywhere else.
130. **Looks only:** no rule, number or saved game changed.
131. **No separate position column.** The playmaker list and the Cards page list no longer have a position column, since the portrait circle already shows the position. Players with card art keep their position on a small tag in the portrait's corner, so every row still shows it.
132. **Updates reach installed apps.** Before, an installed app kept running its cached version until it was fully closed, so new features (like the portraits) could seem missing.
     - **Now:** the app checks for a new version each time it's opened or brought back to the front, and once an hour while open. When a new version has downloaded, the app reloads into it.
     - **Never mid-play:** if a play is being entered (Huddle through the dice), the reload waits until that play is done.
     - **Nothing is lost:** saved games are in the device's storage, so a reload doesn't lose a game.
     - **One last manual step:** devices still on an older version need one full close and reopen to pick this up. After that, updates arrive by themselves.

133. **Play-by-play calls.** Every play now reads like a broadcast call using the Players on it, for example "Everest Muir 20-yard pass to Maddox Muir, first down!"
     - **Who is named:**
       - **The ball carrier or receiver** is the offense's picked Player.
       - **The passer** on SHORT and DEEP is the QB, who is the anchor for those calls.
       - **The defender** is the defense's picked Player.
       - **The kicker** is named on field goals. Punts name the team ("Hawks punt").
     - **Defender named only on defensive plays.** The defender is named only when the defense made the play: a stop for no gain or a loss, a break-up, an interception, a sack, or a forced fumble. A plain gain doesn't name a tackler.
     - **Cards named:** WR Reverse, RB Screen and Jump Ball are named at the front ("WR Reverse! Tre Kestrel 8 yards"), but only when the card worked. A decoy isn't named.
     - **Fumbles:** a fumble or strip sack names the team that recovers it ("recovered by the Cyclones"), because the defense always gets the ball.
     - **Add-ons:**
       - "BIG PLAY!" goes in front for doubles.
       - ", first down!" goes at the end.
       - Touchdowns are in the line itself ("20-yard TOUCHDOWN pass", "TOUCHDOWN run").
       - A safety adds ". SAFETY!" and a 4th-down stop adds ". Turnover on downs!".
     - **Where it shows:**
       - The result banner (under the big word) and the toast.
       - The "Last play" line on the scoreboard.
       - A new Play by play list on the game-over screen, which is also what History opens for a past game.
       - The longest-play highlight.
       - A new "Call" column at the end of the play-by-play CSV. Every other column, including Headline, is unchanged.
     - **Fallback:** if a Player it needs isn't known (no QB on a pass, or an older record), the old wording is used.
     - **Rules and saved games unchanged:** the call is only words. Results, yards and saved games replay exactly as before.
     - **Length:** calls stay under 80 characters, so they fit in two lines on a phone.

134. **WR Reverse and RB Screen show the number the card uses.** This is a display change only; the math and saved games are unchanged.
     - **WR Reverse:** the carrier shows his YAC ("Tre Kestrel YAC +2") instead of his RUN number.
       - The engine still adds the YAC as the card's bonus (note 48), so the YAC is moved onto the carrier's line and the card line no longer repeats it. The parts on screen still add up to the total.
       - A WR who also has a RUN number (Rio Banks, in old games) shows both: "Rio Banks RUN + YAC +3".
     - **RB Screen:** the target is labelled with RUN ("Brooks Muir RUN +3") everywhere, not only in the picker.
     - **Where:**
       - The playmaker picker.
       - The Check my math parts.
       - The Before-the-roll line.
       - The play-by-play CSV's Off Player column.
     - **Decoys:** a decoy card (wrong playmaker or not enough Momentum) changes nothing, so the plain number shows.

135. **Refill and Earn (Rookie card rule, on by default since Dec 23 2026).**
     - **Start of every drive:** both coaches draw up to 4 cards. A coach already holding 4 or more draws nothing. The starting deal is still 3, so both coaches have 4 at the first snap.
     - **Earned cards:**
       - The offense draws 1 after a first down or a touchdown.
       - The defense draws 1 after a sack, a turnover (interception, fumble or strip sack) or a 4th-down stop.
       - A strip sack is both a sack and a turnover, but earns just 1 card.
       - A sack in the end zone (a safety) is still a sack, so the defense draws 1.
       - Punts, field goals, incompletions and ordinary gains earn nothing.
       - The earned card is drawn right after the play, before the next drive's refill, so a touchdown card can leave a hand above 4.
       - There's no hand limit; the rule doesn't give one.
     - **Safety Over the Top** still draws its own card when it wins the play, under both rules.
     - **Empty deck:** that team's discard pile is shuffled into a new deck, the same as before.
     - **Decks are now 20 cards.** Every card added was already in that team's deck, so this only raises copy counts:
       - Hawks: Hot Route, Draw Play, Go Route, Gap Control, QB Spy, Fire Zone, Cover 2.
       - Cyclones: Check-Down, RB Screen, Lead Block, Gap Control ×2, Safety Over the Top, Stunt.
       - Night Owls: Quick Slant, Inside Zone, Screen Pass, Cover 2, Gap Control, Zone Blitz, Bracket Coverage.
       - Ironclads: Inside Zone, Quick Slant, Check-Down, Gap Control, Cover 2, Zone Blitz, Strip Sack.
       - Teams saved from Settings get the new copies too, unless the coach had changed that card's copies.
     - **"+1 card" toast:** when a coach earns a card, the result screen shows "+1 card: Hawks" in that team's color. It shows in two-player games too, as a reminder to draw a paper card.
     - **Setting:** Settings → Rules for new games → "Refill and Earn cards". Turn it off for the old rule: each new drive, both coaches draw 1, and nothing is earned.
     - **Saved games:** a game saved before this rule keeps the old draw-1 rule and its 13-card decks, because each game stores its own settings and teams. It replays exactly as before.
     - **Dead hands:** still counted the same way: cards in hand, but none fit the call.

136. **Onside kick (Rookie, on by default since Dec 23 2026).**
     - **When:** right after a touchdown, if the scoring team is still behind, it chooses: try an onside kick or kick it deep. Each team may try one onside kick per game.
       - Kicking it deep doesn't use up the try.
       - There are no onside kicks in a shootout. Field goals and safeties don't give the choice.
     - **The roll:** one die, shown with "Need a 6!".
       - **6:** the kicking team gets the ball at the 50 (1st & 10) with an extra drive. The extra drive doesn't count against its drives: the drive pips don't change, and the scoreboard shows "DRIVE EXTRA".
       - **1–5:** the other team starts its normal drive at the kicking team's 45. That drive counts as usual.
       - **Kick it deep:** the usual kickoff, so the other team starts at its 25.
       - A new drive starts either way, so both coaches gain their per-drive Momentum and draw cards the usual way (Refill and Earn: up to 4).
     - **Early end changed:**
       - The game doesn't end while a team that just scored can still try an onside kick, even when the other team is ahead and about to start the game's final drive.
       - A touchdown on the game's very last drive while still behind also gives that one chance.
       - If the onside kick misses, or the team kicks deep, the normal end rules apply again.
     - **The computer's choice:** it tries only when it's late: it has no regular drive left, or one left and is behind by more than a touchdown. Otherwise it kicks deep, because a miss gives the ball away at its own 45.
     - **Where it shows:**
       - The scoreboard shows the "Onside kick?" choice (or, vs the computer, what it decided).
       - The result screen shows the die with "Need a 6!". A recovery gets the ONSIDE KICK! banner.
       - Play by play: "ONSIDE KICK… RECOVERED by the Night Owls!", "ONSIDE KICK… Thunder Hawks recover at the Owls 45", or "Owls kick it deep".
       - The play-by-play CSV has a row with Off call "ONSIDE KICK" (or "KICKOFF"). The die is in Off die, "need 6" in Def total, and Result is "onside recovered" or "onside missed".
       - Stats and Season numbers don't count kickoffs as plays.
     - **Lab:** an "Onside kicks" choice (On / Off / Compare). Compare runs the same games with the same seed both ways and shows win %, scores and onside tries, recoveries and wins after a recovery side by side, with its own CSV.
       - 1,000 games each, seed 1: onside kicks move win rates by less than 1 point (Hawks–Cyclones 50.5 vs 50.6, Hawks–Owls 59.8 vs 59.2).
       - About 1 in 5 tries is recovered, and 3–9 games per 1,000 are won after a recovery.
     - **Setting:** Settings → Rules for new games → "Onside kicks".
     - **Saved games:** a game saved before this rule has no onsideKick setting, so it never offers the choice and replays exactly as before.
