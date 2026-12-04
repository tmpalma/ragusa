import { ammunitionPackSize, ammunitionRemainingValue, type Character, type CharacterAction, clampClassFeatureUses, clearPreferredAmmoSourceForStack, isShield, type MagicAmmunitionStack, normalizeAmmunitionRemaining, normalizeMagicAmmoRemaining, normalizeWeaponQuantity, optionalAttuned, optionalVariantKey, stripAttuned, variantPairRejected, weaponQuantityValue } from "../characterState";
import type { TableRules } from "../../domain/tableRules";
import type { ActionOf } from "./types";
import { armoryVariantAutoAttunes, armoryVariantCanAttune, hasFreeAttunementSlot } from "../../domain/attunement";
import { armoryEquipmentActionKey, gearEquipmentActionKey, isEquipmentActionEligible, removeEquipmentActionKeys } from "../../domain/equipmentActions";
import { maxUsesForEquipmentRestStorageKey, removeArmoryEquipmentRestUses, removeGearEquipmentRestUses } from "../../domain/equipmentRestUses";
import { isEnspelledVariantKey, isValidEnspelledSpellPick } from "../../domain/enspelledVariants";
import { addAttunedMagicItem, attunementEligibleCarriedKeys, removeAttunedMagicItem } from "../../domain/magicItems";
import { addAdventuringGear, removeAdventuringGear, setAdventuringGearQuantity } from "../../domain/adventuringGear";
import { magicItemChargeMax, removeMagicItemChargeKey } from "../../domain/magicItemCharges";
import { setPackContentRemaining } from "../../domain/gearPacks";
import {
  applyAmmunitionStored,
  applyItemStoredIn,
  clampAmmunitionStored,
  parseStorableItemRef,
  purgeStoredInForContainer,
  sanitizeContainerState,
} from "../../domain/itemContainers";

function handleAddWeapon(state: Character, action: ActionOf<"ADD_WEAPON">): Character {
  if (variantPairRejected("weapon", action.key, action.variantKey)) return state;
  const quantity = normalizeWeaponQuantity(action.quantity ?? 1);
  const attuned = armoryVariantAutoAttunes(action.variantKey) && hasFreeAttunementSlot(state);
  return {
    ...state,
    weapons: [
      ...state.weapons,
      {
        id: action.id,
        key: action.key,
        quantity,
        ...optionalVariantKey(action.variantKey),
        ...optionalAttuned(attuned),
      },
    ],
  };
}

function handleSetItemStoredIn(state: Character, action: ActionOf<"SET_ITEM_STORED_IN">): Character {
  const ref = parseStorableItemRef(action.itemRef);
  if (!ref) return state;
  const updated = applyItemStoredIn(state, ref, action.containerKey);
  return updated ?? state;
}

function handleSetAmmunitionStored(state: Character, action: ActionOf<"SET_AMMUNITION_STORED">): Character {
  const updated = applyAmmunitionStored(state, action.ammoType, action.containerKey, action.count);
  return updated ?? state;
}

function handleRemoveWeapon(state: Character, action: ActionOf<"REMOVE_WEAPON">): Character {
  const { [action.id]: _removed, ...enspelledSpellPicks } = state.enspelledSpellPicks;
  return {
    ...state,
    weapons: state.weapons.filter((w) => w.id !== action.id),
    enspelledSpellPicks,
    equipmentActionKeys: removeEquipmentActionKeys(
      state.equipmentActionKeys,
      armoryEquipmentActionKey(action.id),
    ),
    equipmentRestUsesRemaining: removeArmoryEquipmentRestUses(
      state.equipmentRestUsesRemaining,
      action.id,
    ),
  };
}

function handleSetWeaponAttuned(state: Character, action: ActionOf<"SET_WEAPON_ATTUNED">): Character {
  const weapon = state.weapons.find((entry) => entry.id === action.id);
  if (!weapon) return state;
  if (action.attuned) {
    if (weapon.attuned) return state;
    if (!armoryVariantCanAttune(weapon.variantKey)) return state;
    if (!hasFreeAttunementSlot(state)) return state;
    return {
      ...state,
      weapons: state.weapons.map((entry) =>
        entry.id === action.id ? { ...entry, attuned: true } : entry,
      ),
    };
  }
  if (!weapon.attuned) return state;
  return {
    ...state,
    weapons: state.weapons.map((entry) => (entry.id === action.id ? stripAttuned(entry) : entry)),
    equipmentActionKeys: removeEquipmentActionKeys(
      state.equipmentActionKeys,
      armoryEquipmentActionKey(action.id),
    ),
  };
}

function handleSetWeaponQuantity(state: Character, action: ActionOf<"SET_WEAPON_QUANTITY">): Character {
  const weapon = state.weapons.find((entry) => entry.id === action.id);
  if (!weapon) return state;
  const quantity = normalizeWeaponQuantity(action.value);
  if (weaponQuantityValue(weapon) === quantity) return state;
  return {
    ...state,
    weapons: state.weapons.map((entry) =>
      entry.id === action.id ? { ...entry, quantity } : entry,
    ),
  };
}

function handleAddAmmunitionPack(state: Character, action: ActionOf<"ADD_AMMUNITION_PACK">): Character {
  const packSize = ammunitionPackSize(action.ammoType);
  if (packSize <= 0) return state;
  const current = ammunitionRemainingValue(state.ammunitionRemaining, action.ammoType);
  return {
    ...state,
    ammunitionRemaining: {
      ...state.ammunitionRemaining,
      [action.ammoType]: current + packSize,
    },
  };
}

function handleSetAmmunitionRemaining(state: Character, action: ActionOf<"SET_AMMUNITION_REMAINING">): Character {
  const value = normalizeAmmunitionRemaining(action.value);
  const current = ammunitionRemainingValue(state.ammunitionRemaining, action.ammoType);
  if (current === value) return state;
  const ammunitionRemaining =
    value === 0
      ? (() => {
          if (!(action.ammoType in (state.ammunitionRemaining ?? {}))) return state.ammunitionRemaining;
          const { [action.ammoType]: _removed, ...rest } = state.ammunitionRemaining;
          return rest;
        })()
      : { ...state.ammunitionRemaining, [action.ammoType]: value };
  if (value === 0 && !(action.ammoType in (state.ammunitionRemaining ?? {}))) return state;
  return sanitizeContainerState({
    ...state,
    ammunitionRemaining,
    ammunitionStored: clampAmmunitionStored(ammunitionRemaining, state.ammunitionStored),
  });
}

function handleAddMagicAmmunitionPack(state: Character, action: ActionOf<"ADD_MAGIC_AMMUNITION_PACK">): Character {
  const packSize = ammunitionPackSize(action.ammoType);
  if (packSize <= 0) return state;
  const stack: MagicAmmunitionStack = {
    id: action.id,
    ammoType: action.ammoType,
    variantKey: action.variantKey,
    remaining: packSize,
  };
  return {
    ...state,
    magicAmmunition: [...state.magicAmmunition, stack],
  };
}

function handleRemoveMagicAmmunition(state: Character, action: ActionOf<"REMOVE_MAGIC_AMMUNITION">): Character {
  const stack = state.magicAmmunition.find((entry) => entry.id === action.id);
  if (!stack) return state;
  return {
    ...state,
    magicAmmunition: state.magicAmmunition.filter((entry) => entry.id !== action.id),
    preferredAmmoSource: clearPreferredAmmoSourceForStack(state.preferredAmmoSource, action.id),
  };
}

function handleSetMagicAmmunitionRemaining(state: Character, action: ActionOf<"SET_MAGIC_AMMUNITION_REMAINING">): Character {
  const stack = state.magicAmmunition.find((entry) => entry.id === action.id);
  if (!stack) return state;
  const value = normalizeMagicAmmoRemaining(action.value);
  if (stack.remaining === value) return state;
  if (value === 0) {
    return {
      ...state,
      magicAmmunition: state.magicAmmunition.filter((entry) => entry.id !== action.id),
      preferredAmmoSource: clearPreferredAmmoSourceForStack(state.preferredAmmoSource, action.id),
    };
  }
  return {
    ...state,
    magicAmmunition: state.magicAmmunition.map((entry) =>
      entry.id === action.id ? { ...entry, remaining: value } : entry,
    ),
  };
}

function handleSetPreferredAmmoSource(state: Character, action: ActionOf<"SET_PREFERRED_AMMO_SOURCE">): Character {
  const current = state.preferredAmmoSource[action.ammoType] ?? null;
  const nextId = action.magicStackId;
  if (current === nextId) return state;
  if (nextId) {
    const stack = state.magicAmmunition.find((entry) => entry.id === nextId && entry.ammoType === action.ammoType);
    if (!stack || stack.remaining <= 0) return state;
  }
  const preferredAmmoSource = { ...state.preferredAmmoSource };
  if (nextId) preferredAmmoSource[action.ammoType] = nextId;
  else delete preferredAmmoSource[action.ammoType];
  return { ...state, preferredAmmoSource };
}

function handleAddArmor(state: Character, action: ActionOf<"ADD_ARMOR">): Character {
  if (variantPairRejected("armor", action.key, action.variantKey)) return state;
  const attuned = armoryVariantAutoAttunes(action.variantKey) && hasFreeAttunementSlot(state);
  return {
    ...state,
    armor: [
      ...state.armor,
      {
        id: action.id,
        key: action.key,
        worn: !state.armor.some((armor) => armor.worn && isShield(armor.key) === isShield(action.key)),
        ...optionalVariantKey(action.variantKey),
        ...optionalAttuned(attuned),
      },
    ],
  };
}

function handleRemoveArmor(state: Character, action: ActionOf<"REMOVE_ARMOR">): Character {
  const { [action.id]: _removed, ...enspelledSpellPicks } = state.enspelledSpellPicks;
  return {
    ...state,
    armor: state.armor.filter((a) => a.id !== action.id),
    enspelledSpellPicks,
    equipmentActionKeys: removeEquipmentActionKeys(
      state.equipmentActionKeys,
      armoryEquipmentActionKey(action.id),
    ),
    equipmentRestUsesRemaining: removeArmoryEquipmentRestUses(
      state.equipmentRestUsesRemaining,
      action.id,
    ),
  };
}

function handleSetEnspelledSpell(state: Character, action: ActionOf<"SET_ENSPELLED_SPELL">): Character {
  const piece =
    state.weapons.find((entry) => entry.id === action.instanceId) ??
    state.armor.find((entry) => entry.id === action.instanceId);
  if (!piece?.variantKey || !isEnspelledVariantKey(piece.variantKey)) return state;
  if (action.spellKey != null && !isValidEnspelledSpellPick(piece.variantKey, action.spellKey)) {
    return state;
  }
  const enspelledSpellPicks = { ...state.enspelledSpellPicks };
  if (action.spellKey == null) {
    delete enspelledSpellPicks[action.instanceId];
  } else {
    enspelledSpellPicks[action.instanceId] = action.spellKey;
  }
  return { ...state, enspelledSpellPicks };
}

function handleSetArmorAttuned(state: Character, action: ActionOf<"SET_ARMOR_ATTUNED">): Character {
  const selectedArmor = state.armor.find((entry) => entry.id === action.id);
  if (!selectedArmor) return state;
  if (action.attuned) {
    if (selectedArmor.attuned) return state;
    if (!armoryVariantCanAttune(selectedArmor.variantKey)) return state;
    if (!hasFreeAttunementSlot(state)) return state;
    return {
      ...state,
      armor: state.armor.map((entry) =>
        entry.id === action.id ? { ...entry, attuned: true } : entry,
      ),
    };
  }
  if (!selectedArmor.attuned) return state;
  return {
    ...state,
    armor: state.armor.map((entry) => (entry.id === action.id ? stripAttuned(entry) : entry)),
    equipmentActionKeys: removeEquipmentActionKeys(
      state.equipmentActionKeys,
      armoryEquipmentActionKey(action.id),
    ),
  };
}

function handleSetArmorWorn(state: Character, action: ActionOf<"SET_ARMOR_WORN">): Character {
  const selectedArmor = state.armor.find((armor) => armor.id === action.id);
  if (!selectedArmor) return state;

  return {
    ...state,
    armor: state.armor.map((armor) => {
      if (armor.id === action.id) return { ...armor, worn: action.worn };
      if (action.worn && isShield(armor.key) === isShield(selectedArmor.key)) {
        return { ...armor, worn: false };
      }
      return armor;
    }),
  };
}

function handleAddAttunedMagicItem(state: Character, action: ActionOf<"ADD_ATTUNED_MAGIC_ITEM">): Character {
  if (!hasFreeAttunementSlot(state)) return state;
  if (!state.adventuringGear.some((entry) => entry.key === action.itemKey)) return state;
  const attunedMagicItemKeys = addAttunedMagicItem(
    state.attunedMagicItemKeys,
    action.itemKey,
    attunementEligibleCarriedKeys(state.adventuringGear),
  );
  if (!attunedMagicItemKeys) return state;
  return { ...state, attunedMagicItemKeys };
}

function handleRemoveAttunedMagicItem(state: Character, action: ActionOf<"REMOVE_ATTUNED_MAGIC_ITEM">): Character {
  if (!state.attunedMagicItemKeys.includes(action.itemKey)) return state;
  return {
    ...state,
    attunedMagicItemKeys: removeAttunedMagicItem(state.attunedMagicItemKeys, action.itemKey),
    equipmentActionKeys: removeEquipmentActionKeys(
      state.equipmentActionKeys,
      gearEquipmentActionKey(action.itemKey),
    ),
  };
}

function handleAddAdventuringGear(state: Character, action: ActionOf<"ADD_ADVENTURING_GEAR">): Character {
  const adventuringGear = addAdventuringGear(state.adventuringGear, action.itemKey);
  if (!adventuringGear) return state;
  return { ...state, adventuringGear };
}

function handleRemoveAdventuringGear(state: Character, action: ActionOf<"REMOVE_ADVENTURING_GEAR">): Character {
  if (!state.adventuringGear.some((entry) => entry.key === action.itemKey)) return state;
  const adventuringGear = removeAdventuringGear(state.adventuringGear, action.itemKey);
  const attunedMagicItemKeys = state.attunedMagicItemKeys.includes(action.itemKey)
    ? removeAttunedMagicItem(state.attunedMagicItemKeys, action.itemKey)
    : state.attunedMagicItemKeys;
  return sanitizeContainerState(
    purgeStoredInForContainer(
      {
        ...state,
        adventuringGear,
        attunedMagicItemKeys,
        equipmentActionKeys: removeEquipmentActionKeys(
          state.equipmentActionKeys,
          gearEquipmentActionKey(action.itemKey),
        ),
        magicItemChargeRemaining: removeMagicItemChargeKey(
          state.magicItemChargeRemaining,
          action.itemKey,
        ),
        equipmentRestUsesRemaining: removeGearEquipmentRestUses(
          state.equipmentRestUsesRemaining,
          action.itemKey,
        ),
      },
      action.itemKey,
    ),
  );
}

function handleSetAdventuringGearQuantity(state: Character, action: ActionOf<"SET_ADVENTURING_GEAR_QUANTITY">): Character {
  const adventuringGear = setAdventuringGearQuantity(state.adventuringGear, action.itemKey, action.value);
  if (!adventuringGear) return state;
  const attunedMagicItemKeys =
    action.value <= 0 && state.attunedMagicItemKeys.includes(action.itemKey)
      ? removeAttunedMagicItem(state.attunedMagicItemKeys, action.itemKey)
      : state.attunedMagicItemKeys;
  const equipmentActionKeys =
    action.value <= 0
      ? removeEquipmentActionKeys(state.equipmentActionKeys, gearEquipmentActionKey(action.itemKey))
      : state.equipmentActionKeys;
  const magicItemChargeRemaining =
    action.value <= 0
      ? removeMagicItemChargeKey(state.magicItemChargeRemaining, action.itemKey)
      : state.magicItemChargeRemaining;
  const equipmentRestUsesRemaining =
    action.value <= 0
      ? removeGearEquipmentRestUses(state.equipmentRestUsesRemaining, action.itemKey)
      : state.equipmentRestUsesRemaining;
  const next =
    action.value <= 0
      ? purgeStoredInForContainer(
          {
            ...state,
            adventuringGear,
            attunedMagicItemKeys,
            equipmentActionKeys,
            magicItemChargeRemaining,
            equipmentRestUsesRemaining,
          },
          action.itemKey,
        )
      : {
          ...state,
          adventuringGear,
          attunedMagicItemKeys,
          equipmentActionKeys,
          magicItemChargeRemaining,
          equipmentRestUsesRemaining,
        };
  return sanitizeContainerState(next);
}

function handleSetPackContentRemaining(state: Character, action: ActionOf<"SET_PACK_CONTENT_REMAINING">): Character {
  const index = state.adventuringGear.findIndex((entry) => entry.key === action.packKey);
  if (index < 0) return state;
  const updated = setPackContentRemaining(state.adventuringGear[index], action.itemKey, action.value);
  if (!updated) return state;
  const adventuringGear = state.adventuringGear.map((entry, entryIndex) =>
    entryIndex === index ? updated : entry,
  );
  return { ...state, adventuringGear };
}

function handleAddEquipmentAction(state: Character, action: ActionOf<"ADD_EQUIPMENT_ACTION">): Character {
  if (state.equipmentActionKeys.includes(action.actionKey)) return state;
  if (!isEquipmentActionEligible(state, action.actionKey)) return state;
  return { ...state, equipmentActionKeys: [...state.equipmentActionKeys, action.actionKey] };
}

function handleRemoveEquipmentAction(state: Character, action: ActionOf<"REMOVE_EQUIPMENT_ACTION">): Character {
  if (!state.equipmentActionKeys.includes(action.actionKey)) return state;
  return {
    ...state,
    equipmentActionKeys: removeEquipmentActionKeys(state.equipmentActionKeys, action.actionKey),
  };
}

function handleSetMagicItemChargeRemaining(state: Character, action: ActionOf<"SET_MAGIC_ITEM_CHARGE_REMAINING">): Character {
  const max = magicItemChargeMax(action.itemKey);
  if (max == null) return state;
  const value = clampClassFeatureUses(Math.round(action.value), max);
  if (value === max) {
    if (!(action.itemKey in state.magicItemChargeRemaining)) return state;
    return {
      ...state,
      magicItemChargeRemaining: removeMagicItemChargeKey(
        state.magicItemChargeRemaining,
        action.itemKey,
      ),
    };
  }
  if (state.magicItemChargeRemaining[action.itemKey] === value) return state;
  return {
    ...state,
    magicItemChargeRemaining: {
      ...state.magicItemChargeRemaining,
      [action.itemKey]: value,
    },
  };
}

function handleSetEquipmentRestUses(state: Character, action: ActionOf<"SET_EQUIPMENT_REST_USES">): Character {
  const max = maxUsesForEquipmentRestStorageKey(state, action.storageKey);
  if (max == null) return state;
  const value = clampClassFeatureUses(Math.round(action.value), max);
  if (value === max) {
    if (!(action.storageKey in state.equipmentRestUsesRemaining)) return state;
    const { [action.storageKey]: _removed, ...rest } = state.equipmentRestUsesRemaining;
    return { ...state, equipmentRestUsesRemaining: rest };
  }
  if (state.equipmentRestUsesRemaining[action.storageKey] === value) return state;
  return {
    ...state,
    equipmentRestUsesRemaining: {
      ...state.equipmentRestUsesRemaining,
      [action.storageKey]: value,
    },
  };
}

export function reduceEquipmentActions(
  state: Character,
  action: CharacterAction,
  _tableRules: TableRules,
): Character | undefined {
  switch (action.type) {
    case "ADD_WEAPON":
      return handleAddWeapon(state, action);
    case "REMOVE_WEAPON":
      return handleRemoveWeapon(state, action);
    case "SET_WEAPON_ATTUNED":
      return handleSetWeaponAttuned(state, action);
    case "SET_WEAPON_QUANTITY":
      return handleSetWeaponQuantity(state, action);
    case "ADD_AMMUNITION_PACK":
      return handleAddAmmunitionPack(state, action);
    case "SET_AMMUNITION_REMAINING":
      return handleSetAmmunitionRemaining(state, action);
    case "ADD_MAGIC_AMMUNITION_PACK":
      return handleAddMagicAmmunitionPack(state, action);
    case "REMOVE_MAGIC_AMMUNITION":
      return handleRemoveMagicAmmunition(state, action);
    case "SET_MAGIC_AMMUNITION_REMAINING":
      return handleSetMagicAmmunitionRemaining(state, action);
    case "SET_PREFERRED_AMMO_SOURCE":
      return handleSetPreferredAmmoSource(state, action);
    case "ADD_ARMOR":
      return handleAddArmor(state, action);
    case "REMOVE_ARMOR":
      return handleRemoveArmor(state, action);
    case "SET_ENSPELLED_SPELL":
      return handleSetEnspelledSpell(state, action);
    case "SET_ARMOR_ATTUNED":
      return handleSetArmorAttuned(state, action);
    case "SET_ARMOR_WORN":
      return handleSetArmorWorn(state, action);
    case "ADD_ATTUNED_MAGIC_ITEM":
      return handleAddAttunedMagicItem(state, action);
    case "REMOVE_ATTUNED_MAGIC_ITEM":
      return handleRemoveAttunedMagicItem(state, action);
    case "ADD_ADVENTURING_GEAR":
      return handleAddAdventuringGear(state, action);
    case "REMOVE_ADVENTURING_GEAR":
      return handleRemoveAdventuringGear(state, action);
    case "SET_ADVENTURING_GEAR_QUANTITY":
      return handleSetAdventuringGearQuantity(state, action);
    case "SET_PACK_CONTENT_REMAINING":
      return handleSetPackContentRemaining(state, action);
    case "ADD_EQUIPMENT_ACTION":
      return handleAddEquipmentAction(state, action);
    case "REMOVE_EQUIPMENT_ACTION":
      return handleRemoveEquipmentAction(state, action);
    case "SET_MAGIC_ITEM_CHARGE_REMAINING":
      return handleSetMagicItemChargeRemaining(state, action);
    case "SET_EQUIPMENT_REST_USES":
      return handleSetEquipmentRestUses(state, action);
    case "SET_ITEM_STORED_IN":
      return handleSetItemStoredIn(state, action);
    case "SET_AMMUNITION_STORED":
      return handleSetAmmunitionStored(state, action);
    default:
      return undefined;
  }
}
