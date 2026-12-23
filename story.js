/* BACKROOMS: THE HUM — story, levels and text data */
(function () {
  'use strict';

  // Legend: # wall, P pillar, D exit door, T television, 1-5 cassette tapes, @ player start, S monster spawn
  var LEVEL0_MAP = [
    '########################',
    '#......#........#......#',
    '#.@....#..P..P..#..P...#',
    '#......#........#......#',
    '#..##..#..P..P..#..P...#',
    '#..##....#......#......#',
    '####...###..###..###...#',
    '#..1...#......#.....#..#',
    '#......#..P...#..T..#..#',
    '#####..#..P...#.....#..#',
    '#...#..#......#.....#..#',
    '#.S.#..###..###..####..#',
    '#...#.....#....2.......#',
    '#...#..P..#..P..#..P...#',
    '#...#..P..#..P..#..P...#',
    '#......#..#.....#......#',
    '#......#........#...D..#',
    '########################'
  ];

  var LEVEL2_MAP = [
    '######################',
    '#....................#',
    '#..PP..PP..PP..PP..PP#',
    '#....................#',
    '#..PP..PP..PP..PP..PP#',
    '#.........3..........#',
    '#..PP..PP..PP..PP..PP#',
    '#........####........#',
    '#.PP..PP#.T..#.PP..PP#',
    '#.PP..PP#....#.PP..PP#',
    '#.PP..PP#....#.....4.#',
    '#........#..#........#',
    '#..PP..PP..PP..PP..PP#',
    '#....................#',
    '#..PP..PP..PP..PP..PP#',
    '#.....5........S.....#',
    '#@.................D.#',
    '######################'
  ];

  window.BR_STORY = {
    title: 'BACKROOMS: THE HUM',
    tagline: 'A VHS survival horror in two levels',
    help: [
      'WASD or arrow keys: move and turn',
      'Mouse: look around (click the screen to lock the mouse)',
      'Shift: run (loud — the Wire hears you)',
      'F: camera flash (freezes the Wire, uses battery)',
      'E: take a tape, use the TV, or open a door',
      'Esc: pause or step away from the TV'
    ],
    introCard: 'In 1996 a videographer named Mara Voss stepped through a wall that was not there. She was never seen again. Her camera was found in an empty office. The tape inside was still running.',
    introLines: [
      'In 1996, a videographer named Mara Voss stepped through a wall that should not have opened.',
      'She was never seen again.',
      'Her camera was found in an empty office. The tape inside was still running.',
      'This is that tape. Keep the camera rolling.'
    ],
    deathTitle: 'THE TAPE CUTS OUT',
    deathLines: [
      'The camera falls. The Wire is all around you.',
      'The tape keeps recording for two more days.',
      'Your camera was found in an empty room. Nobody played the tape.'
    ],
    winTitle: 'END OF THE ARCHIVE',
    win1Lines: [
      'The tape ends. The hum stops. Somewhere behind you, a door clicks shut.',
      'You are out. The air is cold, and it is real.',
      'You hold the camera to your chest, and you do not look back.'
    ],
    win2Lines: [
      'But every camera in the world still remembers the hallways.',
      'And somewhere, in the dark, a red light is still blinking.',
      'The Wire is still recording.'
    ],
    credits: 'BACKROOMS: THE HUM — made by Buffy. Story, code and sound are original. Voice lines by Fish Audio.',
    voices: {
      intro: { file: 'audio/voice/intro.mp3' },
      win: { file: 'audio/voice/win.mp3' },
      win2: { file: 'audio/voice/win2.mp3' }
    },
    tapes: {
      t1: {
        label: '01', title: 'WELCOME TO THE HUM', by: 'Mara Voss', file: 'audio/voice/tape1.mp3',
        lines: [
          'If you found this tape, you are in the Lobby. Do not panic.',
          'The lights buzz, the carpet is damp, and the rooms go on forever.',
          'My name is Mara Voss. I fell in here in 1996.',
          'I have a camera and a flashlight, and you should keep both close.',
          'And listen. If you see a tall, thin thing made of wires, point the flash at it.',
          'It stops moving in the light. Just watch your battery.'
        ]
      },
      t2: {
        label: '02', title: 'THE WAY DOWN', by: 'Mara Voss', file: 'audio/voice/tape2.mp3',
        lines: [
          'The Lobby has no doors out. I checked for weeks.',
          'But I found a stairwell behind the yellow wallpaper, and it drops into water.',
          'I call it the Poolrooms. I hid my other tapes down there.',
          'Take every tape you find back to the television.',
          'It is the only thing in here that remembers how to play.',
          'And do not let the batteries die.'
        ]
      },
      t3: {
        label: '03', title: 'DROWNED HALLS', by: 'Mara Voss', file: 'audio/voice/tape3.mp3',
        lines: [
          'So you made it down. The water is warm, and it never drains.',
          'The columns go up forever. Keep moving, and keep quiet.',
          'The Wire hates the flash, but it loves the dark.',
          'If you hear static, turn around.'
        ]
      },
      t4: {
        label: '04', title: 'THE THING IN THE STATIC', by: 'Mara Voss', file: 'audio/voice/tape4.mp3',
        lines: [
          'I saw it clearly today.',
          'It has a head like a rotten sack, and arms like rusted wire.',
          'Once it wore a suit. Once it had a name.',
          'It learned to walk by watching us. It copies what we do.',
          'It wants to be seen.'
        ]
      },
      t5: {
        label: '05', title: 'MARA\'S LAST TAPE', by: 'Mara Voss', file: 'audio/voice/tape5.mp3',
        lines: [
          'If you are playing this, then the archive is complete.',
          'Look at the last frame. The Wire is not hunting you. It is waiting for you.',
          'I am the wire. I stopped recording, and I forgot my own face.',
          'Do not stop recording. Keep the camera running.',
          'Walk into the light, and do not look back.'
        ]
      }
    },
    levels: [
      {
        key: 'lobby',
        card: 'LEVEL 0',
        cardTitle: 'THE LOBBY',
        cardSub: 'Yellow wallpaper. Damp carpet. Rooms that never end.',
        map: LEVEL0_MAP,
        tex: { wall: 'wallpaper', pillar: 'lobbyWall', door: 'lobbyDoor' },
        ambient: 0.46, flashAmt: 0.85, fogD: 0.078, fog: [40, 37, 18],
        tapeCells: { '1': 't1', '2': 't2' },
        safe: { x0: 15, y0: 7, x1: 19, y1: 10 },
        exitLockedText: 'A stairwell door. It will not open. The archive here is not complete.',
        exitOpenText: 'Climb down into the dark water.',
        intro: 'Find the two tapes. Play them on the vintage TV. Then find the way down.'
      },
      {
        key: 'pool',
        card: 'LEVEL 2',
        cardTitle: 'THE POOLROOMS',
        cardSub: 'Warm water. White tiles. No sky.',
        map: LEVEL2_MAP,
        tex: { wall: 'poolWall', pillar: 'poolPillar', door: 'poolDoor' },
        ambient: 0.42, flashAmt: 0.72, fogD: 0.070, fog: [22, 56, 52],
        tapeCells: { '3': 't3', '4': 't4', '5': 't5' },
        safe: { x0: 9, y0: 8, x1: 12, y1: 10 },
        exitLockedText: 'A steel service door. It will not open. The archive here is not complete.',
        exitOpenText: 'Step through the service door, into the light.',
        intro: 'Three more tapes are hidden in the water. Play them all, then leave.'
      }
    ]
  };
})();
