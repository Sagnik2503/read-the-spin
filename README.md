# Read the Spin 🏓

Ever returned a serve straight into the net and had no idea why? Yeah, it was the spin.

This is a little 3D table tennis trainer that runs in your browser and helps you figure out what the ball is doing before it embarrasses you.

## How it goes

1. **Watch** the other player's racket in slow-mo.
2. **Guess** the spin. The ball freezes, so take your time.
3. **Hit** something back.
4. **See** the replay next to a better shot, with a quick reason why.

Then do it again until your brain just gets it.

## What you can do

- **Learn**: 19 bite-sized lessons, one new idea at a time.
- **Practice**: face any ball you like, work on your serves, or mess around in the contact lab and see what weird spin you can make.
- **Match**: first to 5 against the computer. Four difficulty levels, pick your pain.
- **Moves**: watch the shots, serves and footwork up close, and freeze them whenever you want.
- **Review players**: watch any stroke or a full rally from every angle, down to quarter speed.

## Play it

Download the folder and open `index.html`. That's it, nothing to install.

If your browser gets fussy about local files, run this in the folder and go to `http://localhost:8000`:

```
python3 -m http.server
```

## Keys

- `1` to `6`: pick a card
- `Space`: hit or continue
- `R`: watch again
- Drag to look around, and click the far side of the table to aim

## Is the physics legit?

It's based on real table tennis research, with some bits simplified or tuned by eye. The papers, coaching sources and honest limits are all in [SOURCES.md](SOURCES.md).

Poking at the code? `node tests/run.js` checks you haven't broken the laws of physics.

## Licence

MIT, so have fun with it. Three.js and the player models have their own licences in `lib/`, and there's a note about the motion data in [SOURCES.md](SOURCES.md).
