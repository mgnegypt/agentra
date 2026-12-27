import type { AgentRole, OfficeRoomId } from '../data/types.ts';

export const PALETTE = {
  night: 0x19171b,
  slate: 0x252628,
  slateLight: 0x313337,
  gold: 0xd29f22,
  goldSoft: 0xe3b94a,
  burgundy: 0x5d0018,
  burgundyLight: 0x7a122c,
  ivory: 0xf2ead8,
  blocked: 0xe5484d,
  amber: 0xf5a623,
  verified: 0xd29f22,
  review: 0x5ca4e6,
} as const;

export const ROLE_COLORS: Readonly<Record<AgentRole, number>> = {
  ceo: 0xd29f22,
  manager: 0x9b2c46,
  dev: 0x3d8fb8,
  designer: 0xd96b43,
  qa: 0x3d9970,
  hr: 0x8b6bb1,
  guest: 0x9aa0a6,
};

export interface RoomSpec {
  readonly id: OfficeRoomId;
  readonly label: string;
  readonly centerX: number;
  readonly centerZ: number;
  readonly width: number;
  readonly depth: number;
  readonly accent: number;
  readonly hasRug: boolean;
  readonly seats: readonly (readonly [number, number])[];
}

export const ROOM_WIDTH = 7.4;
export const ROOM_DEPTH = 5.4;
export const ROOM_GAP = 0.45;

const LEFT_X = -(ROOM_WIDTH + ROOM_GAP) / 2;
const RIGHT_X = (ROOM_WIDTH + ROOM_GAP) / 2;
const TOP_Z = -(ROOM_DEPTH + ROOM_GAP);
const MID_Z = 0;
const BOT_Z = ROOM_DEPTH + ROOM_GAP;

/**
 * Matches PLAN.md Section 6 layout:
 * [ CEO Office    | Meeting Room  ]
 * [ Dev Desks     | Design Studio ]
 * [ QA Room       | HR + Lounge   ]
 */
export const ROOMS: readonly RoomSpec[] = [
  {
    id: 'ceo',
    label: 'مكتب CEO',
    centerX: LEFT_X,
    centerZ: TOP_Z,
    width: ROOM_WIDTH,
    depth: ROOM_DEPTH,
    accent: PALETTE.gold,
    hasRug: true,
    seats: [
      [LEFT_X - 1.2, TOP_Z - 0.6],
      [LEFT_X + 1.4, TOP_Z + 0.5],
      [LEFT_X - 0.2, TOP_Z + 1.2],
    ],
  },
  {
    id: 'meeting',
    label: 'غرفة اجتماعات',
    centerX: RIGHT_X,
    centerZ: TOP_Z,
    width: ROOM_WIDTH,
    depth: ROOM_DEPTH,
    accent: PALETTE.burgundyLight,
    hasRug: true,
    seats: [
      [RIGHT_X - 1.5, TOP_Z + 0.4],
      [RIGHT_X + 1.5, TOP_Z + 0.4],
      [RIGHT_X, TOP_Z - 1.3],
      [RIGHT_X, TOP_Z + 1.6],
    ],
  },
  {
    id: 'dev',
    label: 'مكاتب dev',
    centerX: LEFT_X,
    centerZ: MID_Z,
    width: ROOM_WIDTH,
    depth: ROOM_DEPTH,
    accent: 0x3d8fb8,
    hasRug: false,
    seats: [
      [LEFT_X - 1.7, MID_Z + 0.55],
      [LEFT_X + 1.3, MID_Z + 0.55],
      [LEFT_X - 1.7, MID_Z + 1.7],
      [LEFT_X + 1.3, MID_Z + 1.7],
    ],
  },
  {
    id: 'design',
    label: 'استوديو تصميم',
    centerX: RIGHT_X,
    centerZ: MID_Z,
    width: ROOM_WIDTH,
    depth: ROOM_DEPTH,
    accent: 0xd96b43,
    hasRug: false,
    seats: [
      [RIGHT_X - 1.3, MID_Z + 0.8],
      [RIGHT_X + 1.4, MID_Z + 0.6],
      [RIGHT_X, MID_Z + 1.6],
    ],
  },
  {
    id: 'qa',
    label: 'غرفة QA',
    centerX: LEFT_X,
    centerZ: BOT_Z,
    width: ROOM_WIDTH,
    depth: ROOM_DEPTH,
    accent: 0x3d9970,
    hasRug: false,
    seats: [
      [LEFT_X - 1.4, BOT_Z + 0.65],
      [LEFT_X + 1.1, BOT_Z + 0.65],
      [LEFT_X - 0.15, BOT_Z + 1.65],
    ],
  },
  {
    id: 'hr',
    label: 'HR + استراحة',
    centerX: RIGHT_X,
    centerZ: BOT_Z,
    width: ROOM_WIDTH,
    depth: ROOM_DEPTH,
    accent: 0x8b6bb1,
    hasRug: true,
    seats: [
      [RIGHT_X - 1.4, BOT_Z + 0.8],
      [RIGHT_X + 1.2, BOT_Z + 0.9],
      [RIGHT_X + 0.1, BOT_Z - 0.6],
    ],
  },
];

export const ROOM_BY_ID: ReadonlyMap<OfficeRoomId, RoomSpec> = new Map(
  ROOMS.map((room) => [room.id, room]),
);

export const OFFICE_BOUNDS = {
  width: ROOM_WIDTH * 2 + ROOM_GAP + 1.1,
  depth: ROOM_DEPTH * 3 + ROOM_GAP * 2 + 1.1,
} as const;
