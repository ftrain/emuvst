// STELLATE 88 system software: the transport, as a statechart (song version 3: the song is a chain of scenes). Paul:
// "I don't understand pattern and song as menu options vs modes." So there are no modes: PLAY plays the song (its
// sections in order, from the position), LOOP SCENE loops the scene you are on. Four states:
//
//   STOPPED         nothing plays.
//   PLAYING         the song plays: section after section (a ghost plays its scene again).
//   LOOPING SCENE   the current scene loops; launching another scene queues it at the next bar.
//   RECORDING       LOOPING SCENE, and what you play goes into the patterns (and perform gestures into lanes).
//
//   event            STOPPED                      PLAYING                         LOOPING SCENE / RECORDING
//   PLAY             PLAYING                      (already)                       PLAYING, from here
//   LOOP SCENE       LOOPING SCENE                LOOPING SCENE (the one playing) (already)
//   STOP             (all notes off)              STOPPED                         STOPPED
//   REC              arms: LOOP SCENE records     RECORDING (loops this scene)    RECORDING <-> LOOPING SCENE
//   launch scene     it is the current scene      it plays from the next bar      it loops from the next bar
//                    (the play position moves     (the position moves to it)
//                    to it)
//   launch pattern   it is the track's now        from the next bar               from the next bar
//
// Host sync: the host's play and stop move the chart as PLAY and STOP do. next(state, event) is pure: the new state
// and the effects for the screen to carry out (engine calls and song ops). Defines window.S88Transport.
(function (root) {
'use strict';
const X = {};
X.STATES = ['STOPPED', 'PLAYING', 'LOOPING SCENE', 'RECORDING'];
X.EVENTS = ['PLAY', 'LOOP', 'STOP', 'TOGGLE', 'REC', 'LAUNCH_SCENE', 'LAUNCH_PATTERN', 'HOST_PLAY', 'HOST_STOP'];
X.initial = (o = {}) => ({ state: 'STOPPED', armed: !!o.armed, sync: !!o.sync, last: o.last || 'PLAY' });
const playing = st => st.state !== 'STOPPED';
const looping = st => st.state === 'LOOPING SCENE' || st.state === 'RECORDING';

X.next = (st, ev) => {
  const e = typeof ev === 'string' ? { type: ev } : ev, s = Object.assign({}, st), fx = [];
  switch (e.type) {
    case 'PLAY':
      if (st.state === 'PLAYING') break;
      s.state = 'PLAYING'; s.last = 'PLAY';
      if (looping(st)) fx.push(['stop']);
      fx.push(['rec', false], ['mode', 'SONG'], ['play']);
      break;
    case 'LOOP':
      if (looping(st)) break;
      s.state = st.armed ? 'RECORDING' : 'LOOPING SCENE'; s.last = 'LOOP';
      if (st.state === 'PLAYING') fx.push(['stop']);
      fx.push(['sceneNow'], ['mode', 'PATTERN'], ['rec', s.state === 'RECORDING'], ['play']);
      break;
    case 'TOGGLE': return X.next(st, playing(st) ? 'STOP' : st.last === 'LOOP' ? 'LOOP' : 'PLAY');
    case 'HOST_PLAY': if (!playing(st)) s.state = st.last === 'LOOP' ? (st.armed ? 'RECORDING' : 'LOOPING SCENE') : 'PLAYING'; break;
    case 'STOP': case 'HOST_STOP':
      if (e.type === 'STOP') fx.push(playing(st) ? ['stop'] : ['allOff']);
      if (e.type === 'STOP' && playing(st)) fx.push(['allOff']);
      s.state = 'STOPPED';
      break;
    case 'REC':
      if (st.state === 'RECORDING') { s.state = 'LOOPING SCENE'; s.armed = false; fx.push(['rec', false]); break; }
      if (st.state === 'LOOPING SCENE') { s.state = 'RECORDING'; s.armed = true; fx.push(['rec', true]); break; }
      if (st.state === 'PLAYING') { s.state = 'RECORDING'; s.armed = true; s.last = 'LOOP'; fx.push(['sceneNow'], ['mode', 'PATTERN'], ['rec', true]); break; }
      s.armed = !st.armed; fx.push(['rec', s.armed]);
      break;
    case 'LAUNCH_SCENE':
      if (!playing(st)) fx.push(['sceneNow', e.i], ['locate', e.i]);
      else { fx.push(['curScene', e.i], ['scene', e.i]); if (st.state === 'PLAYING') fx.push(['locate', e.i]); }
      break;
    case 'LAUNCH_PATTERN':
      if (!playing(st)) fx.push(['cur', e.t, e.p]);
      else fx.push(['queue', e.t, e.p]);
      break;
    default: throw new Error('the transport has no event ' + e.type);
  }
  return { state: s, effects: fx };
};
// what the engine's status says, as a state (the chart follows the engine when the host moves it)
X.fromEngine = (st, T) => {
  const state = !T.playing ? 'STOPPED' : T.mode === 'SONG' ? 'PLAYING' : T.rec ? 'RECORDING' : 'LOOPING SCENE';
  return Object.assign({}, st, { state, armed: T.playing ? !!T.rec : st.armed });
};
X.LABEL = { STOPPED: 'STOP', PLAYING: 'SONG', 'LOOPING SCENE': 'LOOP', RECORDING: 'REC' };
root.S88Transport = X;
if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
