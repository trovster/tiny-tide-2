import type { Isle } from '../sea/Land'
import type { MoodName } from '../sea/Light'

/** A course is a closed loop of corners: [x, z, radius of its middle], in metres, east and south. */
export type Corner = [x: number, z: number, radius: number]
/** town: houses along the front. farm: a few houses, and sheep. wild: trees. */
export interface Place extends Isle { look?: 'town' | 'farm' | 'wild' }
export interface CourseDef {
  id: string; name: string; light: MoodName
  laps: number
  /** From the middle to the buoys (m). */
  half: number
  /** Half the height of the swell (m). */
  chop: number
  /** The start line, from the first corner along the first straight (m). */
  start: number
  corners: Corner[]
  /** Floating ramps: how far round (a share of a lap), and how far right of the middle (m). */
  ramps: [at: number, d: number][]
  /** The islands. Any that would be in the way are cut back to the edge of the course. */
  isles: Place[]
  lighthouse?: [x: number, z: number]
}
export const WIDTH = 470, DEPTH = 340

export const COURSES: CourseDef[] = [
  { // wide corners round one big island
    id: 'regatta', name: 'Regatta Bay', light: 'morning', laps: 3, half: 12, chop: 0.14, start: 150,
    corners: [[80, 262, 42], [372, 262, 42], [404, 150, 38], [330, 60, 42], [238, 104, 40], [140, 52, 42], [52, 120, 40]],
    ramps: [[0.02, 5], [0.775, -4]],
    isles: [
      { name: 'Stampsay', look: 'town', hills: 5, shape: [[120, 225], [190, 218], [260, 226], [335, 215], [360, 160], [318, 100], [240, 140], [150, 92], [96, 130], [92, 180]] },
      { name: 'Puffin Rock', kind: 'rock', hills: 6, shape: [[198, 4], [276, 6], [262, 44], [238, 66], [212, 46]] },
      { name: 'Mullet', look: 'farm', hills: 4, shape: [[436, 206], [520, 180], [520, 390], [330, 390], [350, 312], [414, 286]] },
      { name: 'Ewist', look: 'wild', hills: 6, shape: [[-40, -40], [130, -40], [112, 28], [50, 76], [26, 150], [-40, 176]] },
    ],
  },
  { // tight and twisty
    id: 'pots', name: 'Pot Luck', light: 'noon', laps: 2, half: 11, chop: 0.2, start: 90,
    corners: [[60, 262, 32], [210, 262, 28], [250, 196, 28], [330, 210, 30], [396, 266, 30], [418, 150, 34], [340, 112, 26], [376, 46, 26], [250, 40, 30], [214, 110, 28], [130, 92, 28], [56, 50, 28]],
    ramps: [[0.505, 3], [0.83, -4], [0.985, 4]],
    isles: [
      { name: 'Eggsay', look: 'farm', hills: 4, shape: [[92, 226], [180, 226], [214, 170], [170, 136], [110, 128], [90, 170]] },
      { name: 'Lampay', look: 'wild', hills: 5, shape: [[290, 172], [350, 186], [384, 216], [388, 164], [330, 144], [276, 134], [240, 146]] },
      { name: 'Hen', kind: 'rock', hills: 4, shape: [[272, 74], [336, 76], [310, 108], [268, 112]] },
      { name: 'Camp Coll', look: 'town', hills: 3, shape: [[238, 330], [262, 262], [318, 250], [352, 296], [350, 360], [230, 360]] },
      { name: 'Chick', kind: 'rock', hills: 4, shape: [[106, 6], [206, 4], [192, 66], [140, 58]] },
      { name: 'Stampsay', look: 'town', hills: 3, shape: [[56, 300], [190, 298], [200, 390], [24, 390]] },
      { name: 'Puffin Rock', kind: 'rock', hills: 6, shape: [[404, 74], [520, 60], [520, 190], [444, 190], [426, 120]] },
    ],
  },
  { // long, fast curves between the rocks
    id: 'skerry', name: 'Skerry Go Round', light: 'sunset', laps: 2, half: 11.5, chop: 0.26, start: 70,
    corners: [[90, 282, 36], [250, 246, 70], [396, 286, 34], [424, 172, 40], [344, 146, 26], [404, 48, 32], [230, 66, 70], [76, 40, 34], [138, 152, 30], [44, 204, 32]],
    ramps: [[0.02, -4], [0.13, 4], [0.51, 0], [0.615, 4]],
    isles: [
      { name: 'Big Skerry', kind: 'rock', hills: 9, shape: [[178, 200], [250, 206], [310, 196], [312, 130], [300, 102], [230, 104], [180, 122], [176, 160]] },
      { name: 'Wee Skerry', kind: 'rock', hills: 4, shape: [[350, 196], [390, 200], [382, 244], [340, 236]] },
      { name: 'Far Skerry', kind: 'rock', hills: 5, shape: [[440, 70], [500, 60], [500, 140], [420, 130], [396, 112]] },
      { name: 'Ewist', look: 'farm', hills: 6, shape: [[-30, 70], [50, 84], [86, 150], [30, 168], [-30, 190]] },
      { name: 'Stampsay', look: 'town', hills: 4, shape: [[170, 330], [240, 296], [320, 314], [330, 370], [160, 370]] },
      { name: 'Gull Rock', kind: 'rock', hills: 6, shape: [[160, -40], [340, -40], [306, 28], [200, 36]] },
      { name: 'Mullet', look: 'farm', hills: 4, shape: [[438, 246], [520, 236], [520, 390], [376, 390], [408, 318]] },
    ],
  },
  { // big waves, so everything is a ramp
    id: 'choppy', name: 'Choppy Channel', light: 'storm', laps: 2, half: 13, chop: 0.7, start: 90,
    corners: [[60, 60, 40], [240, 92, 70], [410, 50, 40], [424, 274, 44], [300, 232, 36], [210, 290, 36], [60, 270, 42]],
    ramps: [[0.31, 0], [0.82, 3]],
    isles: [
      { name: 'Lampay', look: 'wild', hills: 8, shape: [[104, 120], [200, 132], [330, 110], [374, 130], [376, 214], [300, 184], [214, 236], [116, 222], [96, 170]] },
      { name: 'Gull Rock', kind: 'rock', hills: 6, shape: [[180, -20], [300, -20], [276, 40], [232, 54], [200, 36]] },
      { name: 'Mullet', look: 'town', hills: 4, shape: [[264, 370], [280, 300], [310, 274], [370, 300], [390, 370]] },
      { name: 'Ewist', look: 'farm', hills: 5, shape: [[448, 84], [520, 70], [520, 310], [452, 290], [446, 190]] },
      { name: 'Wee Skerry', kind: 'rock', hills: 5, shape: [[-40, 110], [16, 124], [20, 236], [-40, 250]] },
    ],
    lighthouse: [150, 172],
  },
  { // round the houses, in the dark
    id: 'night', name: 'Night Boat', light: 'night', laps: 2, half: 10.5, chop: 0.16, start: 80,
    corners: [[50, 48, 28], [186, 48, 28], [196, 132, 25], [284, 132, 25], [294, 48, 28], [416, 48, 30], [416, 186, 30], [336, 200, 26], [344, 288, 28], [200, 288, 30], [184, 208, 26], [52, 212, 28]],
    ramps: [[0.365, 3], [0.6, -3], [0.865, 0]],
    isles: [
      { name: 'Mullet', look: 'town', hills: 3, shape: [[86, 84], [150, 82], [164, 160], [150, 178], [88, 178], [80, 130]] },
      { name: 'Stampsay', look: 'town', hills: 3, shape: [[326, 84], [384, 84], [384, 152], [310, 172], [306, 254], [230, 254], [218, 172], [300, 166]] },
      { name: 'Hen', kind: 'rock', hills: 4, shape: [[220, 0], [262, 0], [256, 96], [226, 96]] },
      { name: 'Eggsay', look: 'farm', hills: 4, shape: [[380, 232], [440, 222], [500, 230], [500, 370], [380, 370]] },
      { name: 'Camp Coll', look: 'town', hills: 3, shape: [[-30, 250], [140, 246], [160, 300], [150, 370], [-30, 370]] },
      { name: 'Ewist', look: 'wild', hills: 4, shape: [[-40, 66], [16, 78], [18, 178], [-40, 190]] },
    ],
    lighthouse: [440, 296],
  },
  { // between the icebergs
    id: 'ice', name: 'Ice Breaker', light: 'snow', laps: 2, half: 11, chop: 0.3, start: 78,
    corners: [[70, 274, 26], [190, 232, 40], [304, 284, 36], [418, 246, 34], [384, 152, 30], [424, 54, 32], [312, 40, 30], [272, 122, 28], [170, 56, 34], [56, 66, 36], [112, 170, 30]],
    ramps: [[0.09, 3], [0.2, -3], [0.645, 3]],
    isles: [
      { name: 'Berg', kind: 'ice', hills: 9, shape: [[150, 190], [200, 196], [290, 240], [360, 226], [346, 160], [330, 120], [280, 160], [190, 108], [140, 110], [152, 150]] },
      { name: 'Bergy Bit', kind: 'ice', hills: 6, shape: [[210, 0], [280, 0], [262, 60], [240, 70], [206, 44]] },
      { name: 'Growler', kind: 'ice', hills: 5, shape: [[424, 110], [490, 90], [490, 200], [420, 190], [412, 150]] },
      { name: 'Floe', kind: 'ice', hills: 4, shape: [[-20, 120], [50, 118], [70, 170], [40, 226], [-20, 240]] },
      { name: 'Camp Coll', look: 'town', hills: 5, shape: [[130, 370], [150, 296], [200, 270], [250, 306], [260, 370]] },
      { name: 'Pack', kind: 'ice', hills: 6, shape: [[446, 236], [520, 226], [520, 390], [330, 390], [356, 322], [428, 290]] },
    ],
  },
]
