// Every pickup/loot type. kind drives behaviour in inventory.js / pickups.js.
export const ITEMS = {
  // ---- ammunition
  ammo_pistol:    { kind: 'ammo', ammo: 'pistol', qty: 18, label: 'PISTOL AMMO', msg: 'AMMUNITION COLLECTED', snd: 'pickup_ammo', model: 'ammo', color: 0xe8c25a, cat: 'Ammo' },
  ammo_rifle:     { kind: 'ammo', ammo: 'rifle', qty: 30, label: 'RIFLE AMMO', msg: 'AMMUNITION COLLECTED', snd: 'pickup_ammo', model: 'ammo', color: 0xd98a3a, cat: 'Ammo' },
  ammo_precision: { kind: 'ammo', ammo: 'precision', qty: 8, label: 'PRECISION AMMO', msg: 'AMMUNITION COLLECTED', snd: 'pickup_ammo', model: 'ammo', color: 0xb8d0e8, cat: 'Ammo' },
  ammo_heavy:     { kind: 'ammo', ammo: 'heavy', qty: 10, label: 'HEAVY SHELLS', msg: 'AMMUNITION COLLECTED', snd: 'pickup_ammo', model: 'ammo', color: 0xd95a4a, cat: 'Ammo' },
  ammo_cell:      { kind: 'ammo', ammo: 'cell', qty: 12, label: 'ENERGY CELLS', msg: 'AMMUNITION COLLECTED', snd: 'pickup_ammo', model: 'ammo', color: 0x5ac8ff, cat: 'Ammo' },
  ammo_mixed:     { kind: 'ammo_pack', give: { pistol: 15, rifle: 24, heavy: 6, cell: 6, precision: 4 }, label: 'GENERAL AMMO PACK', msg: 'AMMUNITION COLLECTED', snd: 'pickup_ammo', model: 'ammo_big', color: 0x8a9a5a, cat: 'Ammo' },
  // ---- medical
  medkit:         { kind: 'store', store: 'medkit', qty: 1, label: 'MEDKIT', msg: 'MEDKIT ADDED', snd: 'pickup_medkit', model: 'medkit', color: 0xf2f2f2, cat: 'Medical', heal: 55 },
  medkit_adv:     { kind: 'store', store: 'medkit_adv', qty: 1, label: 'ADVANCED MEDKIT', msg: 'ADVANCED MEDKIT ADDED', snd: 'pickup_medkit', model: 'medkit', color: 0xffd34a, cat: 'Medical', heal: 100 },
  health_pack:    { kind: 'instant_heal', heal: 30, label: 'HEALTH RECOVERY PACK', msg: 'HEALTH RECOVERED', snd: 'pickup_medkit', model: 'pack', color: 0x6ad07a, cat: 'Medical' },
  food:           { kind: 'store', store: 'food', qty: 1, label: 'FOOD RATION', msg: 'SUPPLIES COLLECTED', snd: 'pickup_generic', model: 'can', color: 0xc99a4a, cat: 'Supplies', heal: 12 },
  water:          { kind: 'store', store: 'water', qty: 1, label: 'WATER BOTTLE', msg: 'SUPPLIES COLLECTED', snd: 'pickup_generic', model: 'bottle', color: 0x6aa8ff, cat: 'Supplies', heal: 8 },
  // ---- protection / gear
  armor_pack:     { kind: 'store', store: 'armor_pack', qty: 1, label: 'ARMOUR PACK', msg: 'ARMOUR PACK ADDED', snd: 'pickup_armor', model: 'armor', color: 0x4a5a6a, cat: 'Gear', armor: 50 },
  armor_vest:     { kind: 'vest', label: 'PROTECTIVE VEST', msg: 'ARMOUR RECOVERED', snd: 'pickup_armor', model: 'armor', color: 0x2a3a4a, cat: 'Gear' },
  battery:        { kind: 'store', store: 'battery', qty: 1, label: 'FLASHLIGHT BATTERY', msg: 'BATTERY COLLECTED', snd: 'pickup_generic', model: 'battery', color: 0xffd34a, cat: 'Gear' },
  // ---- mission items (key: value is the inventory key)
  radio:          { kind: 'mission', key: 'emergency_radio', label: 'EMERGENCY RADIO', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'radio', color: 0x3aa0ff, cat: 'Mission' },
  key_card:       { kind: 'mission', key: 'access_card', label: 'ACCESS CARD', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'card', color: 0x3aff9a, cat: 'Mission' },
  key_gate:       { kind: 'mission', key: 'gate_key', label: 'GATE KEY', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'key', color: 0xffd34a, cat: 'Mission' },
  record:         { kind: 'mission', key: 'comm_record', label: 'COMMUNICATION RECORD', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'disk', color: 0xff9a3a, cat: 'Mission', stack: true },
  fuse:           { kind: 'mission', key: 'power_fuse', label: 'POWER FUSE', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'battery', color: 0xff5a3a, cat: 'Mission' },
  beacon_part:    { kind: 'mission', key: 'beacon_part', label: 'BEACON COMPONENT', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'disk', color: 0x9a6aff, cat: 'Mission', stack: true },
  // exploration collectible (Free Roam)
  log:            { kind: 'mission', key: 'radio_log', label: 'RADIO LOG', msg: 'MISSION ITEM FOUND', snd: 'pickup_item', model: 'disk', color: 0x7affd0, cat: 'Mission', stack: true },
}

export const CRATE_TABLES = {
  supply: [['ammo_pistol', 3], ['ammo_rifle', 3], ['medkit', 2], ['armor_pack', 1], ['battery', 2], ['ammo_heavy', 1], ['health_pack', 2], ['water', 1], ['food', 1]],
  military: [['ammo_rifle', 3], ['ammo_precision', 2], ['ammo_heavy', 2], ['ammo_cell', 2], ['medkit_adv', 2], ['armor_pack', 2], ['ammo_mixed', 2]],
  medical: [['medkit', 3], ['medkit_adv', 2], ['health_pack', 3], ['water', 1]],
  basic: [['ammo_pistol', 3], ['food', 2], ['water', 2], ['battery', 1], ['health_pack', 1]],
}

export const STORE_LIMITS = { medkit: 5, medkit_adv: 3, armor_pack: 4, battery: 6, food: 6, water: 6 }
export const STORE_LABELS = { medkit: 'Medkit', medkit_adv: 'Advanced Medkit', armor_pack: 'Armour Pack', battery: 'Flashlight Battery', food: 'Food Ration', water: 'Water Bottle' }
