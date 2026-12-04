import type { CharacterAction } from "../characterState";

/** The member of `CharacterAction` with the given `type`. */
export type ActionOf<T extends CharacterAction["type"]> = Extract<CharacterAction, { type: T }>;
