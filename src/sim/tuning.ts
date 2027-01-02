/** Gameplay tuning shared by systems and projections. */

/** Metres between the player and a vehicle's body (or a train's door) within which the action key enters it. */
export const ENTER_GAP = 2
/** Gap between a vehicle's or a train's body and a person getting out of it, m. */
export const DOOR_GAP = 0.6
/** Radius of a person's collision circle, metres. */
export const PERSON_RADIUS = 0.35
/** How tall a person stands, m: under a bridge's deck someone goes only where its underside stands at least this high over the ground (the walls under the decks, src/tools/deck-walls.ts). */
export const PERSON_HEIGHT = 1.8
/** On-foot speeds, m/s. */
export const WALK_SPEED = 2.2
export const SPRINT_SPEED = 5.5
/** Stepping any way with a gun held up, m/s. */
export const AIM_SPEED = 1.3
/** Speed above which a vehicle knocks people down, m/s. */
export const KNOCK_SPEED = 3
