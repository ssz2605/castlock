# CASTLOCK WORLD

Act out little movies with friends on a 3D island, then save them as video. Runs in the browser with no account and no per-video cost.

- **Rooms** for up to 6 friends: create one, share the 6-character code
- Walk, run, jump, sit, fight, cheer, talk and open the supply crate
- Four camera angles and one-button recording
- **Story mode** (`story.html`): write a story in English or Hinglish and watch it acted

## Run it

    git clone https://github.com/ssz2605/castlock
    cd castlock
    npm start

Open http://localhost:5173. Needs Node.js and an internet connection (Three.js and PeerJS load from jsDelivr).

    npm test    # story reader tests

## Limits

- Early prototype. Each player records their own view.
- Rooms use the free public PeerJS signalling server, which has no uptime guarantee. Some college or office networks block peer-to-peer connections.
- Connections are direct, so other players in a room may be able to see your IP address. Play with people you know.
- The story reader matches keywords; it is not AI.

## Credits

- Code: MIT (see LICENSE)
- [Three.js](https://threejs.org) and [PeerJS](https://peerjs.com): MIT
- Soldier character: loaded at run time from the [three.js examples](https://github.com/mrdoob/three.js/tree/r180/examples/models/gltf) (made with Mixamo); not included in this repository or covered by its licence
- Hooded character: Rogue (Hooded), [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg, CC0

Independent project, not affiliated with any game company.
