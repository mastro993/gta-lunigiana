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
/** Speed above which a vehicle knocks people down, m/s. */
export const KNOCK_SPEED = 3
/** World distance covered for each metre of nominal vehicle movement; speed readings remain nominal. */
export const VEHICLE_TRAVEL_SCALE = 2
/** A nominal vehicle displacement expressed as its effective world displacement, m. */
export const vehicleTravel = (distance: number): number => distance * VEHICLE_TRAVEL_SCALE
/** A vehicle's nominal speed expressed as its effective world speed, m/s. */
export const vehicleWorldSpeed = (speed: number): number => speed * VEHICLE_TRAVEL_SCALE
/** A vehicle's effective world speed expressed as its nominal speed, m/s. */
export const vehicleNominalSpeed = (speed: number): number => speed / VEHICLE_TRAVEL_SCALE
