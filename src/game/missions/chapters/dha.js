// CHAPTER 1 — SILENT NEIGHBOURHOOD (DHA, Karachi). Tier: Normal. Night.
// Layout (x east, z south): checkpoint at the north end of the main road, residential blocks west, a market with a
// courtyard north-east, a park south-west, the school compound (safe zone) south-east, the evacuation lot at the far south.
import { MapBuilder } from '../../maps/MapBuilder.js'
import * as K from '../../maps/kit.js'

const PI = Math.PI
const NS = [[-66, -58], [-5, 5], [58, 66]]
const EW = [[-66, -58], [-7, 7], [58, 66]]

export function buildDha() {
  const B = new MapBuilder({ name: 'DHA — Silent Neighbourhood', x0: -100, z0: -110, x1: 100, z1: 110, seed: 1101, env: 'night', ground: 'dirt' })
  B.meta.id = 'dha'
  // ---- roads
  K.road(B, 'x', 0, -100, 100, 14, { cross: NS })
  K.road(B, 'x', -62, -100, 100, 8, { cross: NS, parked: 0.2 })
  K.road(B, 'x', 62, -100, 100, 8, { cross: NS, parked: 0.2 })
  K.road(B, 'z', 0, -110, 110, 10, { cross: EW })
  K.road(B, 'z', -62, -110, 110, 8, { cross: EW, parked: 0.2 })
  K.road(B, 'z', 62, -110, 110, 8, { cross: EW, parked: 0.2 })

  // ---- north-west block: two rows of bungalows
  K.houseRow(B, 'x', -55, -8, -55.6, -33, 'N', 15)
  const nwHouses = K.houseRow(B, 'x', -55, -8, -31, -9.4, 'S', 15)
  // ---- north: houses either side of the checkpoint road, facing street C
  K.houseRow(B, 'x', -55, -8, -92, -68.4, 'S', 15)
  K.houseRow(B, 'x', 8, 55, -92, -68.4, 'S', 15)
  // ---- market (north-east block)
  const shopsS = [[8, 17, 'SHIFA PHARMACY\nشفا فارمیسی'], [17.5, 26.5, 'REHMAN BAKERS\nرحمان بیکرز'], [33.5, 42.5, 'CITY MART'], [43, 52, 'NOOR ELECTRONICS']]
  const shopsN = [[8, 17, 'SEAVIEW CAFE'], [17.5, 26.5, 'SANA BOUTIQUE'], [33.5, 42.5, 'METRO TYRES'], [43, 52, 'AL-SAFA GROCERS']]
  const sInfo = shopsS.map(([a, b, n]) => K.shop(B, a, -20, b, -9.4, 'S', n))
  shopsN.forEach(([a, b, n]) => K.shop(B, a, -55.6, b, -45, 'N', n))
  // yard dressing: stalls, a police van, crates, cars, rickshaws, barrels
  K.tent(B, 14, -34, 0x6a7a52); K.tent(B, 22, -29, 0x7a5a3a); K.tent(B, 44, -37, 0x52626a); K.tent(B, 48, -28, 0x7a6a3a)
  B.van(30, -33, PI / 2, 0xe8e4d8); B.deco(27.6, 2.3, -34, 32.4, 2.42, -32, 'paint', { c: 0x1a3a7a })
  B.car(40, -24, PI / 2); B.car(16, -40, 0.3); B.rickshaw(36, -41, 1.2); B.rickshaw(12, -26, 0); B.bike(26, -26, 0.5)
  B.crate(20, -36, 1.1); B.crate(21.2, -36, 1.1); B.crate(20.6, -36, 1.1, 1.1); B.barrel(52, -34); B.barrel(52.9, -33.6); B.barrel(10, -42)
  B.crate(46, -30, 1); B.crate(15, -30, 1)
  // ---- south-west: park + bungalows facing the main road
  K.park(B, -55.6, 9.4, -32, 55.6, { trees: 16 })
  const swHouses = K.houseRow(B, 'z', 10, 55, -30, -7.4, 'E', 15)
  // ---- school compound = safe zone (south-east block)
  const sc = K.compound(B, 9, 12, 54, 54, 'W', 21, 6.4)
  const school = B.building({ x0: 30, z0: 16, x1: 50, z1: 30, floors: 2, mat: 'brick', entrance: { side: 'S', at: 10, w: 2.4 }, roofAccess: true, maxLights: 2, lightColor: '#e8f4ff' })
  B.deco(sc.x0 + 1, 0, sc.z0 + 24, sc.x1 - 1, 0.04, sc.z1 - 1, 'paving')
  B.sign(40, 5.6, 30.4, 0, 8, 1.1, 'GOVT. PUBLIC SCHOOL\nپبلک اسکول', { bg: '#1a3a7a' })
  B.tree(14, 20, 1.1); B.tree(14, 48, 1.1); B.tree(48, 48, 1.1); B.tree(22, 18, 0.9)
  K.tent(B, 18, 42, 0x6a7a52, 6, 4.4); K.tent(B, 18, 31, 0x52626a, 6, 4.4); K.tent(B, 28, 44, 0x6a7a52, 5, 4)
  B.crate(13, 38, 1); B.crate(14.1, 38, 1); B.barrel(52, 40); B.bench(36, 40, 0); B.bench(42, 44, 0)
  for (const [x, z] of [[12, 15], [52, 15], [12, 52], [52, 52], [30, 36]]) B.light(x, 6, z, { color: '#e8f4ff', intensity: 70, distance: 28 })
  B.lamp(24, 22, { dir: 0 }); B.lamp(44, 38, { dir: PI })
  // ---- west: apartment blocks
  const aptA = B.building({ x0: -92, z0: -46, x1: -72, z1: -16, floors: 3, mat: 'brick', entrance: { side: 'E', at: 15, w: 2.4 }, roofAccess: true, maxLights: 3 })
  const aptB = B.building({ x0: -92, z0: 16, x1: -72, z1: 46, floors: 3, mat: 'plaster', entrance: { side: 'E', at: 15, w: 2.4 }, roofAccess: true, maxLights: 3 })
  K.lootRooms(B, aptA, 4); K.lootRooms(B, aptB, 3)
  // ---- east: petrol station, apartment, houses
  const petrol = K.petrolStation(B, 70, -34, 98, -11)
  const aptC = B.building({ x0: 74, z0: 16, x1: 94, z1: 46, floors: 3, mat: 'plaster', entrance: { side: 'W', at: 15, w: 2.4 }, roofAccess: true, maxLights: 3 })
  K.lootRooms(B, aptC, 4)
  K.bungalow(B, 70, -62, 98, -40, 'W'); K.bungalow(B, 70, 58, 98, 82, 'W')
  // ---- south: houses, evacuation lot
  K.houseRow(B, 'x', -55, -8, 68.4, 92, 'N', 15)
  for (let i = 0; i < 3; i++) B.bus(14 + i * 11, 92, 0)
  B.barrier(8, 100, 'z', 6); B.barrier(56, 100, 'z', 6); B.barrier(32, 106, 'x', 8)
  K.tent(B, 24, 80, 0x52626a, 6, 4.4); K.tent(B, 44, 80, 0x6a7a52, 6, 4.4)
  for (const [x, z] of [[12, 72], [52, 72], [12, 104], [52, 104], [32, 88]]) B.light(x, 6.5, z, { color: '#eaf4ff', intensity: 80, distance: 30 })
  B.crate(26, 98, 1); B.crate(38, 98, 1); B.barrel(48, 96)
  // ---- checkpoint (spawn)
  B.barrier(-2.7, -86, 'x', 4.6); B.barrier(2.7, -81, 'x', 4.6)
  const kiosk = B.building({ x0: 9, z0: -99, x1: 17, z1: -91, floors: 1, mat: 'concrete', layout: 'open', entrance: { side: 'W', at: 4, w: 2.2 }, maxLights: 1, lightColor: '#e8f4ff' })
  B.van(-3.5, -94, 0, 0x1a3a7a); B.car(3.8, -102, 0); B.car(-3.8, -98, 0.2)
  for (const [x, z] of [[-9, -96], [9, -84], [-9, -78], [0, -104]]) B.light(x, 6, z, { color: '#e8f4ff', intensity: 55, distance: 26 })
  K.tent(B, -14, -100, 0x6a7a52, 6, 4.4)
  K.skyline(B, B.bounds, 40)

  // ---- named points
  B.point('spawn', 0, 0, -105, PI)
  B.point('kiosk_term', 11.5, 0, -90.2, PI)
  B.point('van_radio', 29, 0, -30.4)
  B.point('van_gun', 31.2, 0, -30.4)
  B.point('van_ammo', 32.6, 0, -30.8)
  B.point('market_c', 30, 0, -32)
  B.point('pharm', sInfo[0].rooms[0].x, 0, sInfo[0].rooms[0].z)
  B.point('nw_house', nwHouses[1].rooms[0].x, nwHouses[1].rooms[0].y, nwHouses[1].rooms[0].z)
  B.point('sw_house', swHouses[1].rooms[0].x, swHouses[1].rooms[0].y, swHouses[1].rooms[0].z)
  B.point('school_gate', 7.6, 0, 33.4)
  B.point('school_c', 24, 0, 38)
  B.point('beacon', 24, 0, 42)
  B.point('evac', 32, 0, 96)
  B.point('rec_1', sInfo[0].rooms[0].x + 2.5, 0, sInfo[0].rooms[0].z)
  B.point('rec_2', school.rooms[1].x, school.rooms[1].y, school.rooms[1].z)
  B.point('rec_3', petrol.kiosk.rooms[0].x, 0, petrol.kiosk.rooms[0].z)
  B.point('gun_roof', -82, aptA.box.top, -31)
  B.point('crate_cp', -8, 0, -92); B.point('crate_mk', 18, 0, -37.5); B.point('crate_sc', 15, 0, 41); B.point('crate_pt', 74, 0, -20); B.point('crate_ev', 32, 0, 98.5)
  for (const [n, x, z] of [['ws_1', 0, -40], ['ws_2', 0, 44], ['ws_3', -42, 0], ['ws_4', 36, 62], ['ws_5', 62, 24], ['ws_6', 62, -30]]) B.point(n, x, 0, z)
  // zombie anchor points (all open ground or interior rooms)
  const zp = { tut: [4, -74], nw1: [-30, -45], nw2: [-14, -45], mk1: [22, -32], mk2: [45, -33], mk3: [30, -14], mk4: [20, -50], aveW: [-35, 0], aveE: [42, 2], park: [-40, 32], petrol: [82, -24], evac: [30, 86], st1: [0, -50], st2: [-62, 20], st3: [62, 10], aptA: [aptA.rooms[0].x, aptA.rooms[0].z], aptC: [aptC.rooms[0].x, aptC.rooms[0].z], sw1: [swHouses[0].rooms[0].x, swHouses[0].rooms[0].z] }
  for (const [k, v] of Object.entries(zp)) B.point('zp_' + k, v[0], 0, v[1])
  // ---- npc anchor points
  for (const [n, x, z] of [['n_guard', 5.2, -95], ['n_police', -6, -90], ['n_rider', -12, -96], ['n_pump', 89, -17], ['n_sc1', 20, 36], ['n_sc2', 22, 46], ['n_sc3', 40, 46], ['n_sc4', 14, 26], ['n_med', 16, 32], ['n_kid', 19, 38], ['n_mom', 20.4, 38.4], ['n_elder', 36, 41], ['n_evac1', 20, 82], ['n_evac2', 44, 82]]) B.point(n, x, 0, z)
  B.zone('safe', 9.4, 12.4, 53.6, 53.6)
  B.zone('evac', 24, 88, 40, 102)
  B.zone('market', 7.4, -55.6, 55.6, -9.4)
  B.zone('checkpoint', -9, -105, 9, -80)
  return B.build()
}

const T_CRATE = (id, at, tb = 'supply') => ({ id, item: 'crate:' + tb, at })

const chapter = {
  id: 'dha', number: 1, title: 'SILENT NEIGHBOURHOOD', location: 'DHA PHASE 5, KARACHI', tier: 'Normal', mode: 'story',
  time: '02:40 AM', map: buildDha,
  brief: 'The streets of DHA are silent and the grid is dark. Recover the emergency radio, bring survivors to the school, hold it until the convoy arrives, then reach the evacuation point.',
  tips: ['Sprinting and gunfire wake sleeping infected — crouch (C) to creep past.', 'Items are never picked up automatically. Walk up and press E.', 'Use H to heal and G for armour packs. Armour absorbs 60% of damage.'],
  cinematic: { intro: 'dha_intro', outro: 'dha_outro' },
  parScore: 7500, par: 720,
  loadout: ['sidearm', null, null, null, null], startArmor: 25,

  zombieGroups: [
    { id: 'tut', type: 'standard', count: 1, at: 'zp_tut', posture: 'lie' },
    { id: 'nw1', type: 'standard', count: 3, at: 'zp_nw1', radius: 5, posture: ['stand', 'sit', 'stand'] },
    { id: 'nw2', mix: { standard: 2, fast: 1 }, at: 'zp_nw2', radius: 4 },
    { id: 'mk1', type: 'standard', count: 4, at: 'zp_mk1', radius: 5, posture: ['stand', 'kneel', 'sit', 'stand'] },
    { id: 'mk2', mix: { standard: 3, fast: 1 }, at: 'zp_mk2', radius: 5 },
    { id: 'mk3', type: 'standard', count: 2, at: 'zp_mk3', radius: 2.5 },
    { id: 'mk4', type: 'standard', count: 2, at: 'zp_mk4', radius: 3, posture: 'lie' },
    { id: 'aveW', type: 'standard', count: 3, at: 'zp_aveW', radius: 6, posture: ['stand', 'lie', 'stand'] },
    { id: 'aveE', mix: { standard: 2, fast: 1 }, at: 'zp_aveE', radius: 5 },
    { id: 'park', mix: { standard: 3, fast: 1 }, at: 'zp_park', radius: 7, posture: ['sit', 'stand', 'lie', 'stand'] },
    { id: 'petrol', mix: { standard: 2, fast: 1 }, at: 'zp_petrol', radius: 4 },
    { id: 'st1', type: 'standard', count: 2, at: 'zp_st1', radius: 4, posture: 'stand' },
    { id: 'st2', type: 'standard', count: 2, at: 'zp_st2', radius: 4 },
    { id: 'st3', type: 'standard', count: 2, at: 'zp_st3', radius: 4 },
    { id: 'aptA', type: 'standard', count: 2, at: 'zp_aptA', radius: 2 },
    { id: 'aptC', type: 'standard', count: 3, at: 'zp_aptC', radius: 3 },
    { id: 'sw1', type: 'standard', count: 2, at: 'zp_sw1', radius: 2 },
    { id: 'brute', type: 'heavy', count: 1, at: 'zp_evac', posture: 'stand' },
  ],

  npcs: [
    { id: 'police', role: 'police', at: 'n_police', behavior: 'idle', face: 'player', name: 'Constable Rashid', lines: ['Checkpoint Alpha is yours now. I am staying with the vehicles.', 'Keep to the main road. The side streets are not safe.'] },
    { id: 'guard', role: 'guard', at: 'n_guard', behavior: 'idle', name: 'Guard Ismail', lines: ['I have not seen anyone come out of Phase Five since midnight.', 'There is a police van at the market courtyard. It had a radio.'] },
    { id: 'rider', role: 'rider', at: 'n_rider', behavior: 'wait', name: 'Delivery Rider Zain', lines: ['I was here with an order when everything went quiet.', 'Please — find my family if you can. They live near the school.'] },
    { id: 'pump', role: 'petrol', at: 'n_pump', behavior: 'idle', brave: true, name: 'Attendant Gul', lines: ['The generator is still running. I am not leaving the station.'] },
    // survivors to rescue (follow mode: lead them to the school)
    { id: 'sv_farida', role: 'elder', female: true, at: 'nw_house', rescue: { mode: 'follow', zone: 'safe', line: 'Thank God. I will follow you — please walk slowly, beta.' }, name: 'Farida Bano' },
    { id: 'sv_danish', role: 'shopkeeper', at: 'pharm', rescue: { mode: 'follow', zone: 'safe', line: 'The shutters held, but I could not go out. Lead the way!' }, name: 'Danish (Pharmacist)' },
    { id: 'sv_hira', role: 'survivor', female: true, at: 'sw_house', rescue: { mode: 'follow', zone: 'safe', line: 'I locked myself in the study. Are we going to the school?' }, name: 'Hira' },
    // safe zone
    { id: 'rw1', role: 'rescue', at: 'n_sc4', behavior: 'idle', face: 'player', name: 'Rescue Lead Sadia', lines: ['Good to see you. We hold the school until the convoy gets through.', 'Bring every survivor you can find. Use the beacon when you are ready.'] },
    { id: 'rw2', role: 'rescue', at: 'n_sc3', behavior: 'patrol', patrol: ['n_sc3', 'n_sc1'], name: 'Rescue Worker Imtiaz' },
    { id: 'medic', role: 'medic', at: 'n_med', behavior: 'idle', face: 'player', name: 'Nurse Parveen', lines: ['I have set up a first-aid corner. Stay safe out there.'] },
    { id: 'res1', role: 'resident', at: 'n_sc1', state: 'safe', safe: 'safe', name: 'Resident' },
    { id: 'res2', role: 'woman', at: 'n_sc2', state: 'safe', safe: 'safe' },
    { id: 'mom', role: 'woman', at: 'n_mom', state: 'safe', safe: 'safe', name: 'Mother', lines: ['My little one has not slept. Thank you for being here.'] },
    { id: 'kid', role: 'child', at: 'n_kid', state: 'safe', safe: 'safe', name: 'Child', lines: ['Are you a soldier? Will you take us home?'] },
    { id: 'elder', role: 'elder', at: 'n_elder', state: 'safe', safe: 'safe', name: 'Elderly Resident' },
    { id: 'ev1', role: 'rescue', at: 'n_evac1', behavior: 'idle', name: 'Convoy Marshal' },
    { id: 'ev2', role: 'warden', at: 'n_evac2', behavior: 'idle' },
  ],
  animals: [
    { kind: 'dog', at: 'n_rider', dx: 2, dz: 1 }, { kind: 'dog', at: 'school_c', dx: -3, dz: 2, safe: 'safe' }, { kind: 'cat', at: 'zp_park', dx: 4, dz: 3 }, { kind: 'cat', at: 'n_sc2', dx: 1, dz: 0, safe: 'safe' },
  ],

  pickups: [
    { id: 'radio1', item: 'radio', at: 'van_radio' },
    { id: 'gun_carbine', item: 'weapon:carbine', at: 'van_gun' },
    { id: 'van_ammo', item: 'ammo_rifle', at: 'van_ammo' },
    { id: 'rec1', item: 'record', at: 'rec_1' }, { id: 'rec2', item: 'record', at: 'rec_2' }, { id: 'rec3', item: 'record', at: 'rec_3' },
    { id: 'roof_sg', item: 'weapon:scatter', at: 'gun_roof' },
    T_CRATE('c1', 'crate_cp', 'basic'), T_CRATE('c2', 'crate_mk'), T_CRATE('c3', 'crate_sc', 'medical'), T_CRATE('c4', 'crate_pt', 'basic'), T_CRATE('c5', 'crate_ev', 'military'),
  ],
  scatter: [{ prefix: 'loot_', p: 0.75, table: [['ammo_pistol', 4], ['ammo_rifle', 2], ['medkit', 2], ['health_pack', 2], ['battery', 2], ['water', 2], ['food', 1], ['armor_pack', 1]] }],

  interactables: [
    { id: 'kiosk', at: 'kiosk_term', kind: 'terminal', label: 'CHECK IN WITH CONTROL', actions: [
      { do: 'say', who: 'CONTROL', radio: true, text: 'Alpha-One, Control. You are logged in at Checkpoint Alpha. DHA Phase Five has gone dark — no signal, no power.' },
      { do: 'say', who: 'CONTROL', radio: true, text: 'A police van carrying our emergency radio was abandoned in the market courtyard. Recover it and we can call the convoy.', after: 0.2 },
      { do: 'give', item: 'medkit' }, { do: 'give', item: 'ammo_pistol' }, { do: 'checkpoint', name: 'checkin' },
    ] },
    { id: 'beacon', at: 'beacon', kind: 'beacon', label: 'ACTIVATE EMERGENCY BEACON', hold: 2.5, enabled: false, lockedMsg: 'BRING THE SURVIVORS INSIDE FIRST', actions: [
      { do: 'say', who: 'CONTROL', radio: true, text: 'Beacon confirmed. Convoy is twenty minutes out. Hold the school — they will come to the noise.' },
      { do: 'encounter', id: 'defend' }, { do: 'music', state: 'combat', dur: 4 },
    ] },
  ],

  encounters: [{
    id: 'defend', waves: [{ standard: 5, fast: 1 }, { standard: 6, fast: 2, heavy: 1 }], spawns: ['ws_1', 'ws_2', 'ws_3', 'ws_4', 'ws_5', 'ws_6'], drop: 'school_c', intermission: 8, cap: 8,
  }],

  triggers: [
    { id: 't_intro', zone: 'checkpoint', once: true, do: [{ do: 'say', who: 'CONTROL', radio: true, text: 'Alpha-One, Control. Welcome to DHA. Check in at the kiosk, then follow the road south to the market.' }] },
    { id: 't_market', zone: 'market', once: true, do: [{ do: 'say', who: 'CONTROL', radio: true, text: 'Movement in the courtyard. Keep your noise down. Crouch with C to stay quiet.' }, { do: 'checkpoint', name: 'market' }] },
    { id: 't_school', zone: 'safe', once: true, when: 'radioFound', do: [{ do: 'say', who: 'Rescue Lead Sadia', text: 'Welcome to the school. Every survivor you bring here is one more person we can get out.' }, { do: 'checkpoint', name: 'school' }] },
    { id: 't_radio', on: 'item:collected', filter: { key: 'emergency_radio' }, once: true, do: [{ do: 'flag', name: 'radioFound' }, { do: 'say', who: 'CONTROL', radio: true, text: 'Radio recovered. Clear the market, then find survivors — Control has three distress calls from this area.' }, { do: 'checkpoint', name: 'radio' }] },
    { id: 't_brute', zone: 'evac', once: true, do: [{ do: 'wake', group: 'brute', alert: true }, { do: 'say', who: 'CONTROL', radio: true, text: 'Large heat signature at the lot! Take it down or keep moving — the convoy cannot wait.' }] },
  ],

  mission: {
    id: 'dha_main', title: 'SILENT NEIGHBOURHOOD',
    onStart: [{ do: 'say', who: 'CONTROL', radio: true, text: 'Alpha-One, Control. You are clear at DHA Checkpoint Alpha. Follow the main road south and check in at the kiosk.', after: 1.2 }],
    objectives: [
      { id: 'o_kiosk', type: 'interact', target: 'kiosk', text: 'Check in at the checkpoint kiosk', score: 100 },
      { id: 'o_radio', type: 'collect', key: 'emergency_radio', count: 1, text: 'Recover the emergency radio from the police van in the market', marks: ['radio1'], label: 'POLICE VAN' },
      { id: 'o_market', type: 'clear', groups: ['mk1', 'mk2', 'mk3'], at: 'market_c', radius: 14, text: 'Clear the market courtyard ({n}/{total})', onStart: [{ do: 'wake', group: 'mk3', delay: 3 }], label: 'MARKET' },
      { id: 'o_rescue', type: 'rescue', count: 3, to: 'school_c', text: 'Rescue survivors and bring them to the school ({n}/{total})', onComplete: [{ do: 'enable', id: 'beacon' }, { do: 'safezone', on: true }, { do: 'say', who: 'CONTROL', radio: true, text: 'All three survivors are accounted for. Activate the beacon at the school.' }], score: 500 },
      { id: 'o_beacon', type: 'interact', target: 'beacon', text: 'Activate the emergency beacon at the school', label: 'BEACON', score: 150 },
      { id: 'o_defend', type: 'encounter', encounter: 'defend', at: 'school_c', text: 'Defend the school — wave {n}/{total}', label: 'DEFEND', score: 800, onComplete: [{ do: 'say', who: 'CONTROL', radio: true, text: 'Convoy has reached Phase Five. Get to the evacuation lot on the south road — now!' }, { do: 'checkpoint', name: 'defended' }] },
      { id: 'o_evac', type: 'reach', at: 'evac', r: 7, text: 'Reach the evacuation point', label: 'EVACUATION', score: 1000 },
    ],
    bonus: [
      { id: 'b_rec', type: 'collect', key: 'comm_record', count: 3, text: 'Recover 3 communication records ({n}/{total})', score: 600, marks: ['rec1', 'rec2', 'rec3'] },
      { id: 'b_roof', type: 'reach', at: 'gun_roof', r: 2.5, text: 'Find the weapon cache on the apartment roof', score: 400 },
    ],
  },
}

export default chapter
