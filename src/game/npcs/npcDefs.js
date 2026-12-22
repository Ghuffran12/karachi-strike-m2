// Karachi civilian population: roles, outfits and dialogue. Respectful, varied, original.
const SKIN = [0xc8a080, 0xb98a6a, 0xa87a58, 0xd0a888, 0x8a5e44, 0xc49a78, 0x9a6f50]
const KAMEEZ = [0xf2efe6, 0xdfe3d4, 0xc9d6e6, 0x9fb7c9, 0xb7a58a, 0xd8c9a8, 0x8aa08a, 0x6b7d93, 0x5a6a5a, 0xe8dcc8]
const WOMEN = [0xc0392b, 0x2e7d6b, 0x8e44ad, 0xd4a017, 0x2f5a8a, 0xb85a7a, 0x3a7a8a, 0x7a4a2a]
const HAIR = [0x15110e, 0x20160f, 0x0c0a08, 0x2a1c12]
const SHOES = [0x222222, 0x3a2a1a, 0x1a1a22]

export const ROLES = {
  resident: { label: 'Resident', brave: false, speed: 1.15 },
  elder: { label: 'Elderly Resident', brave: false, speed: 0.8 },
  woman: { label: 'Resident', brave: false, speed: 1.1 },
  shopkeeper: { label: 'Shopkeeper', brave: false, speed: 1.1 },
  vendor: { label: 'Street Vendor', brave: false, speed: 1.1 },
  guard: { label: 'Security Guard', brave: true, speed: 1.2 },
  police: { label: 'Police Officer', brave: true, speed: 1.3 },
  warden: { label: 'Traffic Warden', brave: false, speed: 1.2 },
  driver: { label: 'Driver', brave: false, speed: 1.15 },
  biker: { label: 'Biker', brave: false, speed: 1.2 },
  rider: { label: 'Delivery Rider', brave: false, speed: 1.2 },
  passenger: { label: 'Bus Passenger', brave: false, speed: 1.1 },
  rickshaw: { label: 'Rickshaw Driver', brave: false, speed: 1.1 },
  petrol: { label: 'Petrol Station Staff', brave: false, speed: 1.1 },
  rescue: { label: 'Rescue Worker', brave: true, speed: 1.4 },
  medic: { label: 'Hospital Staff', brave: true, speed: 1.3 },
  office: { label: 'Office Worker', brave: false, speed: 1.15 },
  homeless: { label: 'Resident', brave: false, speed: 0.9 },
  survivor: { label: 'Survivor', brave: false, speed: 1.2 },
  child: { label: 'Child', brave: false, speed: 1.2 },
}

export function makeLook(role, rng, female = null) {
  const r = (a) => a[Math.floor(rng.next() * a.length)]
  const isF = female ?? (role === 'woman' || (!['guard', 'police', 'warden', 'biker', 'rider', 'rickshaw', 'petrol', 'driver', 'rescue'].includes(role) && rng.chance(0.4)))
  const L = { skin: r(SKIN), hair: r(HAIR), shoes: r(SHOES), top: r(KAMEEZ), bottom: r(KAMEEZ), scale: 0.96 + rng.next() * 0.1, kameez: false, scarf: null, cap: null, helmet: null, vest: null, coat: null, apron: null, tie: null, bag: null, cane: false, beard: false, hat: null, female: isF }
  switch (role) {
    case 'police': Object.assign(L, { top: 0xb09a5a, bottom: 0x7a6a3a, hat: 0xb09a5a, beard: rng.chance(0.4) }); break
    case 'guard': Object.assign(L, { top: 0x5a6068, bottom: 0x3a4048, cap: 0x3a4048, beard: rng.chance(0.5) }); break
    case 'warden': Object.assign(L, { top: 0xdfe6ee, bottom: 0x2a3a5a, hat: 0x2a3a5a, vest: 0xe0e64a }); break
    case 'rescue': Object.assign(L, { top: 0x3a4a5a, bottom: 0x2a3138, helmet: 0xe0e0e0, vest: 0xf0802a }); break
    case 'medic': Object.assign(L, { top: 0x4a8a9a, bottom: 0x4a8a9a, coat: 0xf2f2f2, female: isF }); break
    case 'rider': Object.assign(L, { top: r([0xd9822e, 0xc0392b, 0x2e7d6b]), bottom: 0x2a2f36, helmet: 0x222222, bag: 0xd9822e }); break
    case 'biker': Object.assign(L, { top: 0x2a2f36, bottom: 0x3a4a6a, helmet: r([0x222222, 0xaa2222, 0x2a4a8a]) }); break
    case 'rickshaw': Object.assign(L, { top: 0x8a8a4a, bottom: 0x3a3a3a, cap: 0xd0c8a0, beard: rng.chance(0.5) }); break
    case 'driver': Object.assign(L, { kameez: true, cap: rng.chance(0.5) ? 0xe8e4d8 : null, beard: rng.chance(0.4) }); break
    case 'petrol': Object.assign(L, { top: 0x2e7d4a, bottom: 0x2a2f36, cap: 0x2e7d4a }); break
    case 'office': Object.assign(L, { top: r([0xe8ecf0, 0xb8c8d8, 0xd8d0c0]), bottom: 0x2a2f3a, tie: isF ? null : r([0x8a2a2a, 0x2a3a6a, 0x2a2a2a]), bag: 0x3a3a3a, scarf: isF && rng.chance(0.5) ? r(WOMEN) : null }); break
    case 'shopkeeper': Object.assign(L, { kameez: true, apron: rng.chance(0.5) ? 0x8a7a5a : null, cap: rng.chance(0.5) ? 0xf2efe6 : null, beard: rng.chance(0.5) }); break
    case 'vendor': Object.assign(L, { kameez: true, apron: 0xa08a5a, cap: rng.chance(0.4) ? 0xe8e4d8 : null, beard: rng.chance(0.4) }); break
    case 'elder': Object.assign(L, { kameez: true, hair: 0xd8d8d8, cane: true, beard: !isF && rng.chance(0.7), cap: !isF && rng.chance(0.6) ? 0xf2efe6 : null, scarf: isF ? 0xe8e0d0 : null, scale: 0.93 }); break
    case 'homeless': Object.assign(L, { top: 0x6a6358, bottom: 0x4a463e, kameez: true, beard: !isF && rng.chance(0.6), bag: 0x5a5448, scale: 0.97 }); break
    case 'child': Object.assign(L, { top: r([0xd9822e, 0x2e7d6b, 0x2f5a8a, 0xc0392b]), bottom: 0x3a4a6a, scale: 0.68, bag: rng.chance(0.4) ? 0x2f5a8a : null }); break
    default: Object.assign(L, { kameez: true })
  }
  if (isF && !['police', 'guard', 'warden', 'rescue', 'medic', 'rider', 'biker', 'rickshaw', 'petrol', 'office', 'child'].includes(role)) {
    L.top = r(WOMEN); L.bottom = L.top; L.kameez = true; L.scarf = rng.chance(0.85) ? r(WOMEN) : null; L.beard = false; L.cap = null
  } else if (role === 'survivor') {
    L.kameez = rng.chance(0.6)
  }
  if (!L.kameez) L.bottom = L.bottom === L.top ? 0x34383f : L.bottom
  return L
}

export const LINES = {
  resident: ['Stay inside if you can. The streets are not safe.', 'We heard the announcement, then the line went dead.', 'Please — be careful out there.', 'My phone has had no signal since midnight.'],
  woman: ['Allah ka shukar, someone from the response unit.', 'Have you seen the others from my lane?', 'Please keep the safe zone clear for the families.'],
  elder: ['I have seen this city through worse nights. Go on, beta.', 'Go carefully. We will wait here.', 'The lights keep flickering... something is wrong with the grid.'],
  shopkeeper: ['Take whatever you need from the shop, officer. Stay safe.', 'I put the shutters down at midnight. Nobody has passed since.'],
  vendor: ['My cart is staying here. I am not leaving the chai on the stove!', 'Take some water. You will need it.'],
  guard: ['Gate is secured. I am holding this post until relief arrives.', 'I heard noises near the park. Be careful.'],
  police: ['We are escorting families to the checkpoint. Keep moving.', 'Dispatch says more units are coming — do not hold your breath.'],
  warden: ['Roads are blocked ahead. Take the service lane.', 'No traffic since 2 AM. Just abandoned vehicles.'],
  driver: ['My car will not start. Nothing works anymore.', 'The whole road was jammed, then everyone ran.'],
  biker: ['I tried to ride out but the flyover is blocked.', 'Fuel is almost gone. I am staying with the group.'],
  rider: ['I was delivering an order when it began. Now I just want to get home.', 'Take the energy drinks in my bag, you look like you need them.'],
  passenger: ['The bus just stopped. The driver told us to stay put.', 'Is it true the checkpoint is open?'],
  rickshaw: ['Meter is off today, sahab. Where do you need to go?', 'Nothing is moving. Even the rickshaws are afraid.'],
  petrol: ['Pumps are off. The generator is the only thing running.', 'There is water in the back if anyone needs it.'],
  rescue: ['Good, you are here. We hold the line until the convoy arrives.', 'We are moving survivors to the safe zone. Cover us if you can.'],
  medic: ['We set up a station inside. Bring anyone hurt.', 'Keep your medkits. We are short on everything.'],
  office: ['I was working late when the alarms started.', 'The building went dark all at once.'],
  homeless: ['I know the back lanes. Go slowly and stay quiet.', 'Thank you for stopping. Not many do.'],
  survivor: ['Please — are you with the response unit?', 'We thought no one was coming.'],
  child: ['Are we going home soon?', 'I am staying close to my family.'],
}

export const NAMES_M = ['Asif', 'Kamran', 'Farhan', 'Rizwan', 'Tariq', 'Shahid', 'Junaid', 'Waqas', 'Noman', 'Adeel', 'Salman', 'Omar']
export const NAMES_F = ['Sana', 'Maryam', 'Hira', 'Fatima', 'Saima', 'Rabia', 'Mehwish', 'Sadia', 'Bushra', 'Amna']
