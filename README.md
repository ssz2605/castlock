<div align="center">

# CASTLOCK WORLD

**Your friends are the cast.**

Hop onto a little island together, act out a scene, and take the movie home.

[**Play it in your browser**](https://ssz2605.github.io/castlock/) | [Story mode](https://ssz2605.github.io/castlock/story.html)

![Three players around an open supply crate, red smoke rising, one shouting "I TOLD you. RUN!"](docs/scene.jpg)

</div>

## Why I made this

Making even a tiny animated skit usually means learning heavy software or paying for AI video. I wanted something you could open in a tab, share a code with friends, and start messing around. No installs, no sign-up, no cost per video.

## What you can do

| | |
|---|---|
| **Play together** | Create a room and share the 6-character code (up to 6 players) |
| **Act** | Walk, run, talk and open the mysterious supply crate |
| **Drop in** | Parachute onto the island or fly around with a jetpack |
| **Drive** | Take the neon supercar and hit the ramp for a barrel roll. Friends can ride on top |
| **Fight** | Pick up a rifle for a friendly shootout, or team up against a giant boss |
| **Go big** | The host can set off explosions and slow motion |
| **Direct** | Switch between four camera angles |
| **Keep it** | Hit record, then save your movie |
| **Write** | Type a story in English or Hinglish and watch it play out |

The **hooded** character can also jump, cheer, fight, sit and dramatically fall over. The **soldier** looks cooler but only stands, walks and runs.

## How to play

1. Open the [live link](https://ssz2605.github.io/castlock/), pick a name and a character.
2. Press **Create room** and send the code to your friends.
3. Press **Record** and start acting.

| Key | Does |
|---|---|
| `W` `A` `S` `D` / arrows | Move |
| `Shift` | Run |
| `E` | Open the crate (stand close) |
| `T` | Talk |
| `1` to `4` | Change camera |
| `P` / `J` | Parachute drop / jetpack |
| `V` | Get in or out of the car |
| `G`, then hold `F` | Draw the rifle and fire (it aims at the nearest target) |
| `B` `N` `M` | Host only: boss, explosion, slow motion |
| `Space` `F` `C` `X` `Z` | Jump, fight, cheer, sit, fall (hooded only) |

## Run it yourself

```bash
git clone https://github.com/ssz2605/castlock
cd castlock
npm start      # then open http://localhost:5173
npm test       # story reader tests
```

You'll need Node.js and an internet connection, since Three.js and PeerJS load from a CDN.

## Honest notes

This is an early prototype, and there are rough edges:

- Rooms have only been tested on one laptop, not across separate devices.
- Gunfights and damage trust each player's browser, so someone could cheat. Play with friends.
- Each player records their own view.
- Rooms use PeerJS's free public server. Some college or office networks block the connection.
- Connections are direct, so people in your room may be able to see your IP address. Play with friends.
- The story reader spots keywords. It isn't AI, so it won't understand everything you write.
- It hasn't been properly tested on phones or Safari yet. If something breaks, please [open an issue](https://github.com/ssz2605/castlock/issues).

## What's next

A jet you can fly, more maps, more boss moves and better character animations. Ideas and pull requests are welcome.

## Credits

- [Three.js](https://threejs.org) and [PeerJS](https://peerjs.com), both MIT
- Soldier: loaded from the [three.js examples](https://github.com/mrdoob/three.js/tree/r180/examples/models/gltf) (made with Mixamo). It isn't stored in this repo or covered by its licence.
- Hooded character: Rogue from [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg, CC0

Code is [MIT](LICENSE). This is an independent project, not affiliated with any game company.
