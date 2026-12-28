/* Everything the coach knows: shots, serves, footwork and the challenge path.
   Text is written for a right-hander; "racket side" wording keeps it valid for left-handers. */
(function (root) {
  'use strict';
  const TT = (root.TT = root.TT || {});

  /* speed: racket m/s. elev: swing direction in degrees above horizontal. e: liveliness (soft hands = low).
     side: sideways brush. u: ideal contact (0 = just bounced, 1 = top of bounce, 2 = falling low).
     z: usual landing depth. wings: which sides can play it. */
  const shots = [
    { id: 'push', name: 'Push', group: 'Touch', wings: 'FB', speed: 3.4, elev: 4, e: 0.66, maxTilt: 48, u: 0.8, z: -1.05,
      use: 'Backspin that is too short or low to attack',
      why: 'The open racket slides under the ball. Incoming backspin already wants to drop off your racket, and the open face cancels that drop.',
      risk: 'Against topspin the open face sends the ball sky high. Against no-spin it floats up and gets smashed.',
      stance: 'Square to the table, knees bent, playing-side foot stepping under the table for short balls.', angle: 'Open, about 30 to 50 degrees back.', contact: 'Bottom-back of the ball, in front of your chest.', timing: 'Just before the top of the bounce.', follow: 'Short and forward, towards the target. Do not chop down.', recover: 'Push off the front foot and get back to an arm\'s length from the table.' },
    { id: 'drop', name: 'Short touch', group: 'Touch', wings: 'FB', speed: 1.9, elev: 14, e: 0.4, maxTilt: 45, u: 0.4, z: -0.45, maxClear: 0.14,
      use: 'Short backspin or no-spin, to stop the opponent attacking',
      why: 'Soft hands absorb the speed, so the ball lands close to the net and bounces twice before the end line.',
      risk: 'Tense hands or a long incoming ball make it drift long and high: an easy kill.',
      stance: 'Playing-side foot deep under the table, body weight over it.', angle: 'Open, less than for a deep push.', contact: 'Under the ball, with almost no swing.', timing: 'Early, right after the bounce.', follow: 'None. The racket stops with the ball.', recover: 'Spring straight back. The next ball may come fast.' },
    { id: 'block', name: 'Block', group: 'Control', wings: 'FB', speed: 0.7, elev: 5, e: 0.58, u: 0.55, z: -1.0,
      use: 'Fast topspin: loops, drives and counter-hits',
      why: 'The ball brings its own speed. A quiet, slightly closed racket turns topspin back without letting it climb.',
      risk: 'Against backspin there is no lift, so it drops into the net. Too open against heavy topspin and it flies long.',
      stance: 'Close to the table, square, on the balls of your feet.', angle: 'Closed a little. The heavier the topspin, the more closed.', contact: 'Back to upper-back of the ball, in front of the body.', timing: 'Early, on the rise.', follow: 'A few centimetres forward. Let the ball do the work.', recover: 'You barely moved, so be ready at once.' },
    { id: 'punch', name: 'Punch / counter-hit', group: 'Control', wings: 'FB', speed: 4, elev: 12, e: 0.66, u: 0.75, z: -1.1,
      use: 'Medium topspin, no-spin and high floating balls',
      why: 'A flat, firm push through the ball takes time away from the opponent.',
      risk: 'A flat hit has little spin to pull it down, so a small angle error costs the point.',
      stance: 'Square, elbow slightly in front of the body.', angle: 'Near vertical, a little closed for topspin.', contact: 'Centre-back of the ball.', timing: 'Late rise or top of the bounce.', follow: 'Forearm extends towards the target, then relaxes.', recover: 'Elbow returns in front of the body.' },
    { id: 'chopblock', name: 'Chop block', group: 'Control', wings: 'FB', speed: 2.6, elev: -42, e: 0.55, u: 0.5, z: -0.8,
      use: 'Loops, to break the rhythm',
      why: 'Cutting down the back of a topspin ball keeps its rotation going, so it returns as backspin.',
      risk: 'Against backspin or no-spin there is nothing to redirect, and the ball falls short.',
      stance: 'Close to the table, square.', angle: 'Near vertical.', contact: 'Back of the ball, cutting down.', timing: 'Early, just after the bounce.', follow: 'Short and downward.', recover: 'Lift the racket straight away: the reply is often a slow lift.' },
    { id: 'drive', name: 'Drive', group: 'Attack', wings: 'FB', speed: 5.5, elev: 28, e: 0.66, u: 1, z: -1.1,
      use: 'Light topspin and no-spin at medium height',
      why: 'A forward and slightly upward swing adds enough topspin to bring the ball down safely.',
      risk: 'Against heavy backspin the lift is too small and the ball hits the net.',
      stance: 'Playing-side foot slightly back, knees bent, waist turned.', angle: 'Slightly closed.', contact: 'Back of the ball, beside and in front of the hip.', timing: 'Top of the bounce.', follow: 'Forward and up, finishing in front of the forehead.', recover: 'Let the arm drop back to the middle as your weight returns to both feet.' },
    { id: 'loop', name: 'Topspin loop', group: 'Attack', wings: 'FB', speed: 10, elev: 38, e: 0.62, u: 1, z: -1.15,
      use: 'Long topspin, no-spin or light backspin',
      why: 'A fast brush creates heavy topspin. The spin curves the ball down, so you can swing hard and still land it.',
      risk: 'Too closed and it goes into the net. Facing backspin with this forward path, you must open up or lift more.',
      stance: 'Wide, playing-side foot back, weight loaded on the back leg.', angle: 'Closed against topspin, near vertical against no-spin.', contact: 'Upper-back of the ball, a thin brush.', timing: 'Top of the bounce.', follow: 'Through the ball to eye level, hips finishing square.', recover: 'Use the weight transfer to step back into the ready position.' },
    { id: 'lift', name: 'Opening loop (lift)', group: 'Attack', wings: 'FB', speed: 9.5, elev: 62, e: 0.6, u: 1.25, z: -1.1,
      use: 'Long backspin',
      why: 'A steep upward brush beats the backspin, which is trying to drag the ball into the net. The spin you add keeps it on the table.',
      risk: 'Used against topspin, the upward swing throws the ball long.',
      stance: 'Low, playing-side foot back, racket starting below the knee.', angle: 'Near vertical or slightly open for heavy backspin.', contact: 'Back of the ball, brushing up.', timing: 'Let it drop slightly after the top.', follow: 'Up to the forehead, driven by the legs.', recover: 'Land on both feet. A block often comes back quickly.' },
    { id: 'counterloop', name: 'Counter-loop', group: 'Attack', wings: 'FB', speed: 10, elev: 22, e: 0.6, u: 0.75, z: -1.15,
      use: 'Incoming loops, on the rise or from mid-distance',
      why: 'A closed racket brushes over the topspin and uses its energy to send back even more.',
      risk: 'If the racket is not closed enough, the incoming spin kicks the ball long.',
      stance: 'Wide and low, half a step off the table.', angle: 'Strongly closed.', contact: 'Top-back of the ball.', timing: 'On the rise, before the kick carries it past you.', follow: 'Mostly forward, compact.', recover: 'Stay low and re-centre.' },
    { id: 'hook', name: 'Sidespin loop', group: 'Attack', wings: 'F', speed: 10, elev: 38, e: 0.62, side: -0.65, u: 1.1, z: -1.1,
      use: 'Long wide balls you can reach around',
      why: 'Brushing round the outside of the ball adds curve that drags the opponent off the table.',
      risk: 'Mistimed contact sends it wide.',
      stance: 'Playing-side foot back, ball level with the back hip.', angle: 'Closed, tip of the racket dropped.', contact: 'Outside-back of the ball.', timing: 'Top of the bounce or slightly later.', follow: 'Forward, up and across the body.', recover: 'Cross back quickly: the swing leaves your wide side open.' },
    { id: 'fade', name: 'Fade loop', group: 'Attack', wings: 'F', speed: 10, elev: 38, e: 0.62, side: 0.6, u: 1, z: -1.1, spot: 0.35,
      use: 'Long balls in the middle or on your backhand corner after a pivot',
      why: 'Brushing the inside of the ball curves it the opposite way to a hook, away from where the opponent expects it.',
      risk: 'The wrist lies back, so there is less speed and a thin contact is easy to miss.',
      stance: 'Playing-side foot back, ball a little closer to the body than for a normal loop.', angle: 'Closed, wrist laid back so the tip trails behind the hand.', contact: 'Inside-back of the ball, the side nearest your body.', timing: 'Top of the bounce.', follow: 'Forward, up and out, away from your body.', recover: 'Your swing ends open, so bring the racket back to the middle first.' },
    { id: 'flick', name: 'Flick', group: 'Attack', wings: 'FB', speed: 4.2, elev: 42, e: 0.62, u: 1, z: -0.95,
      use: 'Short balls that sit up: no-spin, topspin or light backspin',
      why: 'The wrist gives quick topspin over the table, where there is no room for a full swing.',
      risk: 'Heavy backspin needs far more lift than a small swing can give.',
      stance: 'Playing-side foot under the table, chest close to the ball.', angle: 'Near vertical, opened slightly for backspin.', contact: 'Back of the ball.', timing: 'Exactly at the top of the bounce.', follow: 'Short, wrist and forearm only.', recover: 'Push back off the front foot at once.' },
    { id: 'banana', name: 'Banana flick', group: 'Attack', wings: 'B', speed: 7, elev: 46, e: 0.6, side: 0.6, u: 1, z: -1.0,
      use: 'Short backspin or sidespin serves',
      why: 'The racket wraps round the side of the ball, so you avoid most of its spin while adding topspin and sidespin.',
      risk: 'Needs a high elbow. With a low elbow the ball goes into the net.',
      stance: 'Playing-side foot under the table, elbow high and forward.', angle: 'Closed, racket tip pointing back at you before the swing.', contact: 'Side-back of the ball.', timing: 'Top of the bounce.', follow: 'Curved, up and out to the racket side.', recover: 'Step out and get the elbow down.' },
    { id: 'strawberry', name: 'Reverse (strawberry) flick', group: 'Attack', wings: 'B', speed: 6.5, elev: 40, e: 0.6, side: -0.6, u: 1, z: -0.95, spot: 0.4,
      use: 'Short balls, when the opponent expects the banana flick',
      why: 'The mirror image of the banana: the racket wraps round the other side of the ball, so it curves the other way.',
      risk: 'The wrist bends against its strong side. It is slower and harder to control.',
      stance: 'Playing-side foot under the table, elbow in front of the body.', angle: 'Closed, tip starting on the racket side.', contact: 'The far side-back of the ball, on your racket side.', timing: 'Top of the bounce.', follow: 'Across your body, forearm turning over.', recover: 'Step out and square up.' },
    { id: 'sidepush', name: 'Sidespin push', group: 'Touch', wings: 'FB', speed: 4, elev: -4, e: 0.62, side: -0.8, maxTilt: 48, u: 0.9, z: -1.05, spot: 0.4,
      use: 'Backspin, when a plain push has become predictable',
      why: 'Cutting under and across adds sidespin to the backspin, so the ball bends and kicks off their racket.',
      risk: 'The sideways cut needs a finer touch. Against topspin it flies up like any push.',
      stance: 'Same as a push: playing-side foot in, chest close to the ball.', angle: 'Open, about 30 to 50 degrees back.', contact: 'Bottom of the ball, cutting across it.', timing: 'Top of the bounce.', follow: 'Short, sideways and forward.', recover: 'Back to neutral at once.' },
    { id: 'sideblock', name: 'Sidespin block', group: 'Control', wings: 'FB', speed: 2.8, elev: 0, e: 0.52, side: -1.3, u: 0.55, z: -0.95, spot: 0.2,
      use: 'Loops, to pull the opponent wide',
      why: 'A sideways wipe takes speed off the ball and bends it away, so they must move and slow down their next loop.',
      risk: 'Wipe too early or too much and the ball drifts off the side.',
      stance: 'Close to the table, square.', angle: 'Closed a little, as for a normal block.', contact: 'Back of the ball, wiping sideways.', timing: 'Early, on the rise.', follow: 'A short sideways wipe with soft hands.', recover: 'Racket back in front of the chest.' },
    { id: 'smash', name: 'Smash', group: 'Attack', wings: 'F', speed: 11, elev: -8, e: 0.66, maxTilt: 20, u: 1, z: -1.0,
      use: 'Any ball that bounces well above net height',
      why: 'From above the net there is a straight line down to the table, so you can hit flat and hard.',
      risk: 'On a low ball no straight line exists: it is net or long.',
      stance: 'Side-on, weight on the back foot, racket high.', angle: 'Closed, pointing at the target.', contact: 'Upper-back of the ball, above shoulder height.', timing: 'Top of the bounce.', follow: 'Forward and down across the body.', recover: 'Stay balanced. Good defenders get it back.' },
    { id: 'chop', name: 'Chop', group: 'Defence', wings: 'FB', speed: 5.5, elev: -42, e: 0.55, u: 1.6, z: -1.05,
      use: 'Loops and drives, away from the table',
      why: 'Slicing down keeps the topspin rotating the same way, which becomes heavy backspin for your opponent.',
      risk: 'Against no-spin or backspin the ball floats up and long.',
      stance: 'One or two steps back, side-on, knees bent.', angle: 'Near vertical against heavy topspin, more open for light spin.', contact: 'Back-bottom of the ball at waist height or lower.', timing: 'Late, as the ball falls.', follow: 'Down and forward.', recover: 'Watch for the drop shot and move back in.' },
    { id: 'fish', name: 'Fish', group: 'Defence', wings: 'FB', speed: 5, elev: 42, e: 0.6, u: 1.55, z: -1.1, maxClear: 0.8,
      use: 'Hard attacks when you are pushed back',
      why: 'A soft topspin return with safe height lands deep and buys time.',
      risk: 'Short fishing balls get smashed.',
      stance: 'Two steps back, low.', angle: 'Slightly closed.', contact: 'Back of the ball.', timing: 'As it falls.', follow: 'Relaxed, up and forward.', recover: 'Move in as soon as the opponent softens.' },
    { id: 'lob', name: 'Lob', group: 'Defence', wings: 'FB', speed: 7.5, elev: 66, e: 0.6, u: 1.75, z: -1.15, maxClear: 2.6,
      use: 'Smashes, when you are far from the table',
      why: 'Height gives you time to recover, and topspin makes the ball kick up at the opponent.',
      risk: 'Anything short is an easy smash.',
      stance: 'Three steps back, legs wide.', angle: 'Open, facing up.', contact: 'Under-back of the ball, low.', timing: 'Late.', follow: 'High, finishing above the head.', recover: 'Get to the middle and watch the smash direction.' },
  ];

  /* Serves. spin ranges in revolutions per second (top>0 topspin, side>0 curves to the receiver's right for a right-hander). */
  const serves = [
    { id: 'pendulum', name: 'Pendulum', grip: 'Serving grip. Pinch the blade between thumb and index finger, and curl the other three fingers into a loose fist behind the handle. That frees the wrist.', touch: 'Backspin: lower back of the ball, low on the blade near the tip. Side-topspin: catch it later, higher on the blade, as that part moves up.', top: -45, side: -45, fake: true, how: 'Forehand serve from the backhand corner. The racket swings like a pendulum across the body.', tell: 'Racket tip points down. Contact early in the swing is side-topspin, contact late in the swing is side-backspin.', reply: 'The ball kicks off your racket towards the server\'s backhand side, so aim the other way.' },
    { id: 'reverse', name: 'Reverse pendulum', grip: 'Serving grip: thumb and index finger pinch the blade, three fingers curled behind the handle. The wrist has to curl in first.', touch: 'The far side of the ball, brushed outwards. It is the mirror image of a pendulum contact.', top: -35, side: 45, fake: true, how: 'Same set-up as the pendulum, but the racket swings outwards from the body.', tell: 'The elbow lifts and the racket moves away from the body before contact.', reply: 'The sidespin is the opposite of the pendulum. Aim to the other half.' },
    { id: 'tomahawk', name: 'Tomahawk', grip: 'Normal shakehand grip with loose fingers. The racket stands up, handle down.', touch: 'Starts on the upper outside of the ball, then the wrist takes the racket round the side and down underneath.', top: 15, side: 50, cork: 18, fake: false, how: 'Forehand serve with the racket tip up, swinging across the ball.', tell: 'The racket is upright, like an axe.', reply: 'It bends and kicks sideways. Wait for the bounce and move with it.' },
    { id: 'backhandserve', name: 'Backhand serve', grip: 'Normal shakehand grip, relaxed, thumb a little higher on the rubber.', touch: 'Lower back of the ball with the backhand side, close to the free-arm hip.', top: -40, side: 30, fake: false, how: 'Struck in front of the body with the backhand side.', tell: 'The elbow is high. The swing direction is easy to see.', reply: 'Follow the brush: downward is backspin, across is sidespin.' },
    { id: 'hook', name: 'Hook serve', grip: 'Serving grip: thumb and index finger pinch the blade, three fingers curled behind the handle.', touch: 'The outside of the ball, almost level with its middle, so nearly all the spin is sideways.', top: 10, side: 55, fake: true, how: 'Racket curls round the outside of the ball with a bent wrist.', tell: 'The wrist is cocked inwards and the racket comes round the ball.', reply: 'Mostly pure sidespin. Aim against the curve and keep a normal angle.' },
    { id: 'shovel', name: 'Shovel serve', grip: 'Loose shakehand grip with the wrist laid back.', touch: 'Right underneath the ball, near the tip of the blade, where it moves fastest.', top: -55, side: 5, fake: true, how: 'Racket flat, hand low, sliding under the ball.', tell: 'Heavy and no-spin versions look almost identical. A dead ball travels faster and bounces up more.', reply: 'If it floats and slows down, it is backspin: push. If it comes through, flick it.' },
    { id: 'dead', name: 'No-spin (dead) serve', grip: 'Same loose grip as the heavy version. If the grip looks different, the disguise is gone.', touch: 'Same swing, but the ball meets the blade near the handle, which moves about half as fast as the tip. Little brush, little spin.', top: -2, side: 0, fake: true, how: 'Same motion as backspin, but the ball meets the thick part of the racket near the handle.', tell: 'Big swing, but the printed mark on the ball hardly turns.', reply: 'Attack it. Pushing with an open racket pops it up.' },
    { id: 'fast', name: 'Fast long serve', grip: 'Normal shakehand grip. The wrist stays firmer than in a spin serve.', touch: 'Upper back of the ball, middle of the blade, solid contact.', top: 40, side: 0, fake: false, how: 'Hit flat and hard, first bounce near your own end line.', tell: 'A quick forward swing and a long, low first bounce.', reply: 'Take a small step back and drive or block it.' },
  ];

  const footwork = [
    { id: 'stay', name: 'Hold position', max: 0.16, speed: 2, dir: 'any', use: 'The ball is already in your hitting zone.', how: 'Stay on the balls of your feet with a small bounce as the opponent hits.', wrong: 'Standing still and reaching with the arm.' },
    { id: 'onestep', name: 'One-step', max: 0.5, speed: 2.9, dir: 'any', use: 'Small adjustments, mostly blocking and close-table play.', how: 'The foot nearest the ball steps, the other foot stays as an anchor.', wrong: 'Leaning instead of stepping.' },
    { id: 'shuffle', name: 'Side shuffle', max: 1.15, speed: 3.4, dir: 'side', use: 'Medium sideways moves. The everyday pattern in topspin rallies.', how: 'A small quick step with the far foot, then the near foot lands wide, then the far foot follows. Feet never cross.', wrong: 'Bringing the feet together so you lose your base.' },
    { id: 'crossover', name: 'Crossover', max: 2.1, speed: 4.4, dir: 'side', use: 'Wide balls you cannot reach with a shuffle.', how: 'Turn the near foot out, cross the far foot in front with one long step, then swing the other foot round to plant and hit.', wrong: 'Using it for small moves, which leaves you off balance.' },
    { id: 'stepin', name: 'Step in', max: 0.95, speed: 3.2, dir: 'in', use: 'Short balls over the table.', how: 'A small step with the other foot, then the playing-side foot goes deep under the table and your chest follows.', wrong: 'Reaching with a straight arm and staying back.' },
    { id: 'stepback', name: 'Step back', max: 1.3, speed: 3.1, dir: 'out', use: 'Deep, fast or heavy topspin balls.', how: 'The playing-side foot goes back first and the other follows. Stay low.', wrong: 'Falling backwards on your heels.' },
    { id: 'pivot', name: 'Pivot (step around)', max: 1.05, speed: 3.6, dir: 'bh', use: 'Playing a forehand from your backhand corner.', how: 'The non-playing foot steps out wide, then the playing-side foot swings behind it.', wrong: 'Not going round far enough, so the ball jams your body.' },
  ];

  /* Plain-language cards. does = what your hand does, vs = the spin the shot is built for (used in live play). */
  const plain = {
    push: ['Slide under it, softly', 'back'], drop: ['Barely touch it, keep it short', 'back'], block: ['Hold still, racket tilted down', 'top'], punch: ['Flat, firm push through it', 'none'], chopblock: ['Chop down early', 'top'],
    drive: ['Swing forward, a little up', 'none'], loop: ['Brush fast, up and forward', 'top'], lift: ['Brush steeply up from below', 'back'], counterloop: ['Brush over the top of it', 'top'], hook: ['Brush round the outside', 'top'],
    flick: ['Quick wrist, over the table', 'none'], banana: ['Wrist curls round the ball', 'back'], fade: ['Brush round the inside', 'top'], strawberry: ['Wrist curls the other way', 'back'], sidepush: ['Slide under and across', 'back'], sideblock: ['Wipe sideways, softly', 'top'], smash: ['Hit down, hard and flat', 'any'], chop: ['Slice down, far from the table', 'top'], fish: ['Soft, high and deep', 'top'], lob: ['Way up high, from far back', 'top'],
  };
  // Usual meeting point on the blade, +1 tip to -1 handle. Spin shots use the faster tip half, touch and power shots the livelier middle.
  const SPOT = { loop: 0.35, lift: 0.35, counterloop: 0.3, hook: 0.4, banana: 0.45, chop: 0.3, push: 0.2 };
  shots.forEach((q) => { if (q.spot == null) q.spot = SPOT[q.id] || 0; q.does = plain[q.id][0]; q.vs = plain[q.id][1]; });

  /* The visible stages of each serve. Times are seconds from ball contact, matching the animation. */
  const tossStep = [-1.4, 'Ball on a flat, open palm, behind the end line and above table height.'], upStep = [-0.42, 'Toss it straight up, at least 16 cm. The racket goes back while the ball rises.'];
  const steps = {
    pendulum: [tossStep, upStep, [-0.12, 'Elbow stays up and bent at about a right angle. The forearm swings down like a pendulum, tip towards the floor.'], [0, 'Brush under and across the ball with a loose wrist. Thin contact, lots of spin.'], [0.13, 'Short finish. Shoulders and hips keep turning towards the table.'], [0.6, 'Back to ready before the return arrives.']],
    reverse: [tossStep, upStep, [-0.12, 'Elbow lifted away from your side. The wrist is curled in and the tip points back at you.'], [0, 'Flick outwards: brush the ball outwards, the opposite way to a pendulum.'], [0.13, 'The racket finishes pointing at the net post.'], [0.6, 'Weight has rocked from back foot to front foot. Get back to ready.']],
    hook: [tossStep, upStep, [-0.12, 'Elbow high, wrist cocked inwards, racket close to the body.'], [0, 'The racket curls round the ball and out, giving almost pure sidespin.'], [0.13, 'Finish wide and level.'], [0.6, 'Back to ready.']],
    tomahawk: [[-1.4, 'Squat low, more square to the table. Ball on an open palm.'], upStep, [-0.12, 'Racket up like an axe: the tip points at the ceiling and the elbow is out.'], [0, 'Brush the outside of the ball with the forehand side.'], [0.13, 'The wrist wraps round and finishes across, slightly down.'], [0.6, 'Stand up out of the squat and get ready.']],
    backhandserve: [[-1.4, 'Racket-side shoulder towards the table. Ball on an open palm.'], [-0.42, 'Toss it up. The racket winds back beside the other arm.'], [-0.12, 'Unwind: the body turns and the elbow leads.'], [0, 'Brush under and across, in front of the body.'], [0.13, 'Short finish towards the racket side.'], [0.6, 'You are already facing the table: ready.']],
    shovel: [tossStep, [-0.42, 'Toss it up. Lay the wrist back so the racket face is wide open.'], [-0.12, 'Hand low, racket nearly flat like a tray.'], [0, 'Slide under the bottom of the ball. Fast wrist gives heavy backspin.'], [0.13, 'Very short finish, to hide how much spin you gave.'], [0.6, 'Back to ready.']],
    fast: [[-1.4, 'Same calm start as a short serve, so it is a surprise.'], [-0.42, 'Toss it up and draw the racket further back.'], [-0.12, 'Drive forward from the hip.'], [0, 'Hit through the ball, low and hard. First bounce near your own end line.'], [0.13, 'Long finish towards the target.'], [0.6, 'Recover fast: the return comes back quickly.']],
  };
  steps.dead = [tossStep, [-0.42, 'Everything looks like the shovel serve so far. That is the point.'], [-0.12, 'Racket open and low, as if for heavy backspin.'], [0, 'Meet the ball near the handle and push instead of brushing. Hardly any spin.'], [0.13, 'Copy the backspin finish to sell the disguise.'], [0.6, 'Expect a high return and attack it.']];
  serves.forEach((q) => { q.steps = steps[q.id]; });

  /* The path. Each chapter adds ONE new decision. asks: read | feet | shot | time.
     gen: which balls appear (rev/s, m/s). learn: the short lesson shown first. */
  const T = (a, b, sp, o) => Object.assign({ top: [a, b], side: 0, speed: sp, depth: 'long' }, o);
  const L = (o) => Object.assign({ balls: 5, pace: 0, hint: false, asks: ['read', 'shot'] }, o);
  const top = T(35, 60, [7, 9]), back = T(-50, -32, [4.5, 5.5]), dead = T(-3, 3, [5.5, 6.5]), backS = T(-40, -28, [3.7, 4], { depth: 'short' }), deadS = T(-3, 3, [3.7, 4], { depth: 'short' });
  const levels = [
    L({ id: 'intro', ch: 'Spin', name: 'What spin does', explain: true, goal: 'Five short pictures. No playing yet.' }),
    L({ id: 'top1', ch: 'Spin', name: 'Topspin', hint: true, balls: 4, goal: 'The ball that jumps at you.', learn: ['Their racket swings up.', 'The ball dips, then jumps forward.', 'Tilt your racket down, or it flies long.'], gen: [top] }),
    L({ id: 'back1', ch: 'Spin', name: 'Backspin', hint: true, balls: 4, goal: 'The ball that stops.', learn: ['Their racket slices down.', 'The ball floats, then slows on the table.', 'Tilt your racket up or brush upwards, or it drops into the net.'], gen: [back, backS] }),
    L({ id: 'dead1', ch: 'Spin', name: 'No-spin', hint: true, balls: 4, goal: 'The easy ball that fools people.', learn: ['Their racket pushes straight through.', 'The ball does nothing special.', 'Attack it. If you push it like backspin, it pops up.'], gen: [dead, deadS] }),
    L({ id: 'mix1', ch: 'Spin', name: 'All three, mixed', balls: 6, goal: 'No more hints. Read the racket.', learn: ['Up is topspin.', 'Down is backspin.', 'Straight through is no-spin.'], gen: [top, back, dead] }),
    L({ id: 'time1', ch: 'Timing', name: 'Hit at the right moment', hint: true, asks: ['shot', 'time'], goal: 'You swing now, not the coach.', learn: ['A ring closes in on the ball.', 'Press Space or click when it touches the ball.', 'Blocks come early. Lifts come later.'], gen: [top, back] }),
    L({ id: 'depth1', ch: 'Timing', name: 'Short or long?', asks: ['read', 'shot', 'time'], balls: 6, goal: 'Short balls need small swings.', learn: ['A short ball would bounce twice on your side.', 'There is no room for a big swing over the table.', 'Push or flick short balls. Save loops for long ones.'], gen: [backS, deadS, top, back] }),
    L({ id: 'feet1', ch: 'Footwork', name: 'Side to side', hint: true, asks: ['feet', 'shot'], balls: 6, goal: 'Move first, then swing.', learn: ['Small gap: one step.', 'Medium gap: side shuffle.', 'Big gap: cross over.'], gen: [T(35, 55, [7, 8], { wide: -1 }), T(35, 55, [7, 8], { wide: 1 }), T(35, 55, [7, 8])] }),
    L({ id: 'feet2', ch: 'Footwork', name: 'In, out and around', asks: ['feet', 'shot'], balls: 6, goal: 'Short, deep and into your backhand corner.', learn: ['Short ball: step in under the table.', 'Deep, fast ball: step back.', 'Slow ball to your backhand: pivot and use your forehand.'], gen: [backS, T(70, 100, [10, 12]), T(20, 40, [6, 7], { wide: -1 })] }),
    L({ id: 'side1', ch: 'Sidespin', name: 'Left or right?', hint: true, asks: ['side', 'shot'], goal: 'The ball that bends.', learn: ['Their racket swings across the ball.', 'The ball bends the other way: a swing to your right bends it left.', 'It kicks the other way off your racket. Read it right and your aim corrects for it.'], gen: [T(5, 15, [6, 7.5], { side: [42, 60] }), T(5, 15, [6, 7.5], { side: [-60, -42] })] }),
    L({ id: 'combo', ch: 'Sidespin', name: 'Two spins at once', asks: ['read', 'side', 'shot'], balls: 6, goal: 'Sidespin mixed with topspin or backspin.', learn: ['Ask two questions.', 'Up or down? That sets your racket angle.', 'Left or right? That sets your aim.'], gen: [T(35, 60, [6, 8], { side: [35, 55] }), T(35, 60, [6, 8], { side: [-55, -35] }), T(-50, -32, [4.5, 5.5], { side: [35, 55] }), T(-50, -32, [4.5, 5.5], { side: [-55, -35] })] }),
    L({ id: 'touch1', ch: 'Contact', name: 'Where was it brushed?', hint: true, asks: ['touch', 'shot'], balls: 6, goal: 'One picture instead of two questions.', learn: ['Think of the ball as a clock face.', 'The path of the brush across it tells you everything.', 'Up or down gives topspin or backspin. Sideways bends the ball the opposite way.'], gen: [top, back, T(5, 15, [6, 7.5], { side: [42, 60] }), T(5, 15, [6, 7.5], { side: [-60, -42] }), T(-50, -32, [4.5, 5.5], { side: [35, 55] }), T(-50, -32, [4.5, 5.5], { side: [-55, -35] })] }),
    L({ id: 'touch2', ch: 'Contact', name: 'Contact on a serve', asks: ['touch', 'shot'], balls: 8, goal: 'Tip, middle or handle. Under, side or top.', learn: ['Near the tip is fast: heavy spin.', 'Near the handle is slow: a dead ball with the same swing.', 'Look at the contact, not the finish.'], gen: [{ serve: ['pendulum', 'reverse', 'hook', 'shovel', 'dead', 'tomahawk', 'backhandserve'], fake: true }] }),
    L({ id: 'serve1', ch: 'Serves', name: 'Read a serve', hint: true, asks: ['read', 'shot'], balls: 6, goal: 'Honest serves, with hints.', learn: ['Ignore the wind-up.', 'Take a snapshot in your mind at contact.', 'Down is backspin, up is topspin.'], gen: [{ serve: ['pendulum', 'reverse', 'backhandserve', 'shovel', 'fast'] }] }),
    L({ id: 'serve2', ch: 'Serves', name: 'Disguised serves', asks: ['read', 'side', 'shot'], balls: 8, goal: 'The finish lies. The contact does not.', learn: ['Servers copy one motion and change the contact.', 'If the finish and the bounce disagree, trust the bounce.', 'Backspin slows down. No-spin and topspin come through.'], gen: [{ serve: ['pendulum', 'reverse', 'hook', 'shovel', 'dead', 'tomahawk'], fake: true }] }),
    L({ id: 'heavy', ch: 'Pressure', name: 'Heavy loops', asks: ['shot', 'time'], balls: 6, goal: 'Very fast, very spinny.', learn: ['Heavy topspin climbs hard off your racket.', 'Tilt the racket down more than feels natural.', 'Do not add speed. Borrow theirs.'], gen: [T(90, 120, [11, 13]), T(80, 110, [10, 12], { side: [20, 40] })] }),
    L({ id: 'speed', ch: 'Pressure', name: 'Live, half speed', pace: 2, balls: 8, asks: [], goal: 'No pauses. One key per shot.', learn: ['Keys 1 to 6 are your shots.', 'Press one as the ring closes on the ball.', 'The key you choose is your read, so choose the shot for the spin you see.'], gen: [top, back, dead] }),
    L({ id: 'rally1', ch: 'Full games', name: 'Beat the club player', rally: 0.5, goal: 'First to 5 points, with pauses.', learn: ['Each ball depends on the one you just hit.', 'Your push brings back a push or a loop.', 'You serve twice, then they serve twice.'] }),
    L({ id: 'rally2', ch: 'Full games', name: 'Beat the tournament player', rally: 0.85, asks: ['read', 'side', 'shot'], goal: 'Heavier spin and disguised serves.', learn: ['They hide their serves and aim wide.', 'Keep your returns low.', 'Attack anything that sits up.'] }),
  ];

  TT.data = { shots, serves, footwork, levels, shot: (id) => shots.find((s) => s.id === id), foot: (id) => footwork.find((s) => s.id === id), serve: (id) => serves.find((s) => s.id === id) };
})(typeof window !== 'undefined' ? window : globalThis);
