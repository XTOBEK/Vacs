import { useEffect, useState } from "react";

export type NigeriaRegion =
  | "North Central"
  | "North East"
  | "North West"
  | "South East"
  | "South South"
  | "South West";

export interface NigeriaStateEntry {
  state: string;
  region: NigeriaRegion;
  defaultHubId: string;
  lgas: string[];
}

export interface VacsDispatchHub {
  id: string;
  label: string;
  region: NigeriaRegion;
  address?: string;
  phone?: string;
  leadCoordinator?: string;
  isCustom?: boolean;
}

export const NIGERIA_REGIONS: NigeriaRegion[] = [
  "South East",
  "South West",
  "North Central",
  "South South",
  "North West",
  "North East",
];

export const VACS_DISPATCH_HUBS: VacsDispatchHub[] = [
  { id: "owerri", label: "VACS Central Dispatch: Owerri HQ (Imo)", region: "South East" },
  { id: "enugu", label: "VACS South East Hub: Enugu / Awka / Umuahia / Abakaliki", region: "South East" },
  { id: "lagos", label: "VACS Lagos Hub: Victoria Island / Ikeja / Lekki", region: "South West" },
  { id: "ibadan", label: "VACS South West Hub: Ibadan / Abeokuta / Akure / Osogbo / Ado-Ekiti", region: "South West" },
  { id: "abuja", label: "VACS FCT Abuja & North Central Hub: Wuse II / Jos / Ilorin / Lokoja", region: "North Central" },
  { id: "portharcourt", label: "VACS South South Hub: Port Harcourt / Uyo / Benin / Warri / Calabar", region: "South South" },
  { id: "kano", label: "VACS North West Hub: Kano / Kaduna / Katsina / Sokoto", region: "North West" },
  { id: "bauchi", label: "VACS North East Hub: Bauchi / Gombe / Yola / Maiduguri", region: "North East" },
];

export function getStoredCustomBranches(): VacsDispatchHub[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("vacs_custom_branches");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveStoredCustomBranches(branches: VacsDispatchHub[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("vacs_custom_branches", JSON.stringify(branches));
    window.dispatchEvent(new CustomEvent("vacs-branches-updated"));
  } catch {
    // ignore
  }
}

export function getAllDispatchHubs(customHubs?: VacsDispatchHub[]): VacsDispatchHub[] {
  const custom = customHubs || getStoredCustomBranches();
  const mergedMap = new Map<string, VacsDispatchHub>();
  for (const h of VACS_DISPATCH_HUBS) {
    mergedMap.set(h.id.toLowerCase(), h);
  }
  for (const c of custom) {
    if (c?.id) {
      mergedMap.set(c.id.toLowerCase(), { ...c, isCustom: true });
    }
  }
  return Array.from(mergedMap.values());
}

export function findDispatchHub(
  branchId?: string | null,
  customHubs?: VacsDispatchHub[]
): VacsDispatchHub {
  const hubs = getAllDispatchHubs(customHubs);
  const cleanId = String(branchId || "owerri").toLowerCase().trim();
  return hubs.find((h) => h.id.toLowerCase() === cleanId) || hubs[0] || VACS_DISPATCH_HUBS[0];
}

let branchSyncPromise: Promise<VacsDispatchHub[]> | null = null;
let lastBranchSyncAt = 0;

export async function syncDispatchHubsFromServer(force = false): Promise<VacsDispatchHub[]> {
  if (typeof window === "undefined") return [];
  const now = Date.now();
  if (!force && branchSyncPromise) return branchSyncPromise;
  if (!force && now - lastBranchSyncAt < 30000) {
    return getStoredCustomBranches();
  }

  branchSyncPromise = (async () => {
    const byId = new Map<string, VacsDispatchHub>();
    for (const c of getStoredCustomBranches()) {
      if (c?.id) byId.set(c.id.toLowerCase(), { ...c, isCustom: true });
    }

    try {
      const res = await fetch("/api/branches");
      if (res.ok) {
        const data = await res.json();
        const rows = Array.isArray(data?.branches) ? data.branches : [];
        for (const r of rows) {
          const id = String(r?.id || "").toLowerCase().trim();
          const label = String(r?.label || "").trim();
          if (!id || !label) continue;
          byId.set(id, {
            id,
            label,
            region: (r.region || "South East") as NigeriaRegion,
            address: r.address || "",
            phone: r.phone || "",
            leadCoordinator: r.leadCoordinator || r.lead_coordinator || "",
            isCustom: true,
          });
        }
      }
    } catch {
      // keep existing
    }

    try {
      const [{ doc, getDoc }, { db }] = await Promise.all([
        import("firebase/firestore"),
        import("./firebase"),
      ]);
      const snap = await getDoc(doc(db, "config", "dispatch_branches"));
      if (snap.exists()) {
        const list = snap.data()?.branches;
        if (Array.isArray(list)) {
          for (const b of list) {
            const id = String(b?.id || "").toLowerCase().trim();
            const label = String(b?.label || "").trim();
            if (!id || !label) continue;
            byId.set(id, {
              id,
              label,
              region: (b.region || "South East") as NigeriaRegion,
              address: b.address || "",
              phone: b.phone || "",
              leadCoordinator: b.leadCoordinator || "",
              isCustom: true,
            });
          }
        }
      }
    } catch {
      // non-blocking
    }

    const merged = Array.from(byId.values());
    lastBranchSyncAt = Date.now();
    try {
      const prevRaw = localStorage.getItem("vacs_custom_branches");
      const nextRaw = JSON.stringify(merged);
      if (prevRaw !== nextRaw) {
        saveStoredCustomBranches(merged);
      }
    } catch {
      // ignore
    }
    branchSyncPromise = null;
    return merged;
  })();

  return branchSyncPromise;
}

export function useDispatchHubs(): VacsDispatchHub[] {
  const [hubs, setHubs] = useState<VacsDispatchHub[]>(() => getAllDispatchHubs());

  useEffect(() => {
    const refresh = () => setHubs(getAllDispatchHubs());
    window.addEventListener("vacs-branches-updated", refresh);
    syncDispatchHubsFromServer(false).then(refresh).catch(() => {});
    return () => {
      window.removeEventListener("vacs-branches-updated", refresh);
    };
  }, []);

  return hubs;
}

export const NIGERIA_STATES_DATA: NigeriaStateEntry[] = [
  // SOUTH EAST
  {
    state: "Imo State",
    region: "South East",
    defaultHubId: "owerri",
    lgas: [
      "Owerri Municipal",
      "Owerri North",
      "Owerri West",
      "Aboh Mbaise",
      "Ahiazu Mbaise",
      "Ehime Mbano",
      "Ezinihitte Mbaise",
      "Ideato North",
      "Ideato South",
      "Ihitte/Uboma",
      "Ikeduru",
      "Isiala Mbano",
      "Isu",
      "Mbaitoli",
      "Ngor Okpala",
      "Njaba",
      "Nkwerre",
      "Nwangele",
      "Obowo",
      "Oguta",
      "Ohaji/Egbema",
      "Okigwe",
      "Onuimo",
      "Orlu",
      "Orsu",
      "Oru East",
      "Oru West",
    ],
  },
  {
    state: "Abia State",
    region: "South East",
    defaultHubId: "enugu",
    lgas: [
      "Aba North",
      "Aba South",
      "Arochukwu",
      "Bende",
      "Ikwuano",
      "Isiala Ngwa North",
      "Isiala Ngwa South",
      "Isuikwuato",
      "Obi Ngwa",
      "Ohafia",
      "Osisioma Ngwa",
      "Ugwunagbo",
      "Ukwa East",
      "Ukwa West",
      "Umuahia North",
      "Umuahia South",
      "Umu Nneochi",
    ],
  },
  {
    state: "Anambra State",
    region: "South East",
    defaultHubId: "enugu",
    lgas: [
      "Aguata",
      "Anambra East",
      "Anambra West",
      "Anaocha",
      "Awka North",
      "Awka South",
      "Ayamelum",
      "Dunukofia",
      "Ekwusigo",
      "Idemili North",
      "Idemili South",
      "Ihiala",
      "Njikoka",
      "Nnewi North",
      "Nnewi South",
      "Ogbaru",
      "Onitsha North",
      "Onitsha South",
      "Orumba North",
      "Orumba South",
      "Oyi",
    ],
  },
  {
    state: "Ebonyi State",
    region: "South East",
    defaultHubId: "enugu",
    lgas: [
      "Abakaliki",
      "Afikpo North",
      "Afikpo South",
      "Ebonyi",
      "Ezza North",
      "Ezza South",
      "Ikwo",
      "Ishielu",
      "Ivo",
      "Izzi",
      "Ohaozara",
      "Ohaukwu",
      "Onicha",
    ],
  },
  {
    state: "Enugu State",
    region: "South East",
    defaultHubId: "enugu",
    lgas: [
      "Aninri",
      "Awgu",
      "Enugu East",
      "Enugu North",
      "Enugu South",
      "Ezeagu",
      "Igbo Etiti",
      "Igbo Eze North",
      "Igbo Eze South",
      "Isi Uzo",
      "Nkanu East",
      "Nkanu West",
      "Nsukka",
      "Oji River",
      "Udenu",
      "Udi",
      "Uzo-Uwani",
    ],
  },

  // SOUTH WEST
  {
    state: "Lagos State",
    region: "South West",
    defaultHubId: "lagos",
    lgas: [
      "Ikeja",
      "Eti-Osa / Victoria Island / Lekki",
      "Lagos Island / Ikoyi",
      "Surulere",
      "Lagos Mainland / Yaba",
      "Agege",
      "Ajeromi-Ifelodun",
      "Alimosho",
      "Amuwo-Odofin / Festac",
      "Apapa",
      "Badagry",
      "Epe",
      "Ibeju-Lekki / Ajah",
      "Ifako-Ijaiye",
      "Ikorodu",
      "Kosofe",
      "Mushin",
      "Ojo",
      "Oshodi-Isolo",
      "Shomolu",
    ],
  },
  {
    state: "Ekiti State",
    region: "South West",
    defaultHubId: "ibadan",
    lgas: [
      "Ado-Ekiti",
      "Efon",
      "Ekiti East",
      "Ekiti South-West",
      "Ekiti West",
      "Emure",
      "Gbonyin",
      "Ido-Osi",
      "Ijero",
      "Ikere",
      "Ikole",
      "Ilejemeje",
      "Irepodun/Ifelodun",
      "Ise/Orun",
      "Moba",
      "Oye",
    ],
  },
  {
    state: "Ogun State",
    region: "South West",
    defaultHubId: "ibadan",
    lgas: [
      "Abeokuta North",
      "Abeokuta South",
      "Ado-Odo/Ota",
      "Ewekoro",
      "Ifo",
      "Ijebu East",
      "Ijebu North",
      "Ijebu North East",
      "Ijebu Ode",
      "Ikenne",
      "Imeko Afon",
      "Ipokia",
      "Obafemi Owode",
      "Odeda",
      "Odogbolu",
      "Ogun Waterside",
      "Remo North",
      "Sagamu",
      "Yewa North",
      "Yewa South",
    ],
  },
  {
    state: "Ondo State",
    region: "South West",
    defaultHubId: "ibadan",
    lgas: [
      "Akoko North-East",
      "Akoko North-West",
      "Akoko South-East",
      "Akoko South-West",
      "Akure North",
      "Akure South",
      "Ese Odo",
      "Idanre",
      "Ifedore",
      "Ilaje",
      "Ile Oluji/Okeigbo",
      "Irele",
      "Odigbo",
      "Okitipupa",
      "Ondo East",
      "Ondo West",
      "Ose",
      "Owo",
    ],
  },
  {
    state: "Osun State",
    region: "South West",
    defaultHubId: "ibadan",
    lgas: [
      "Atakunmosa East",
      "Atakunmosa West",
      "Aiyedaade",
      "Aiyedire",
      "Boluwaduro",
      "Boripe",
      "Ede North",
      "Ede South",
      "Egbedore",
      "Ejigbo",
      "Ife Central",
      "Ife East",
      "Ife North",
      "Ife South",
      "Ifedayo",
      "Ifelodun",
      "Ila",
      "Ilesa East",
      "Ilesa West",
      "Irepodun",
      "Irewole",
      "Isokan",
      "Iwo",
      "Obokun",
      "Odo Otin",
      "Ola Oluwa",
      "Olorunda",
      "Oriade",
      "Orolu",
      "Osogbo",
    ],
  },
  {
    state: "Oyo State",
    region: "South West",
    defaultHubId: "ibadan",
    lgas: [
      "Afijio",
      "Akinyele",
      "Atiba",
      "Atisbo",
      "Egbeda",
      "Ibadan North",
      "Ibadan North-East",
      "Ibadan North-West",
      "Ibadan South-East",
      "Ibadan South-West",
      "Ibarapa Central",
      "Ibarapa East",
      "Ibarapa North",
      "Ido",
      "Irepo",
      "Iseyin",
      "Itesiwaju",
      "Iwajowa",
      "Kajola",
      "Lagelu",
      "Ogbomosho North",
      "Ogbomosho South",
      "Ogo Oluwa",
      "Olorunsogo",
      "Oluyole",
      "Ona Ara",
      "Orelope",
      "Ori Ire",
      "Oyo East",
      "Oyo West",
      "Saki East",
      "Saki West",
      "Surulere",
    ],
  },

  // NORTH CENTRAL
  {
    state: "FCT Abuja",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Municipal (AMAC / Wuse / Maitama / Garki)",
      "Bwari / Kubwa / Dutse",
      "Gwagwalada",
      "Kuje",
      "Kwali",
      "Abaji",
      "Lugbe / Airport Road",
      "Gwarinpa / Life Camp",
      "Nyanya / Karu",
    ],
  },
  {
    state: "Benue State",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Ado",
      "Agatu",
      "Apa",
      "Buruku",
      "Gboko",
      "Guma",
      "Gwer East",
      "Gwer West",
      "Katsina-Ala",
      "Konshisha",
      "Kwande",
      "Logo",
      "Makurdi",
      "Obi",
      "Ogbadibo",
      "Ohimini",
      "Oju",
      "Okpokwu",
      "Otukpo",
      "Tarka",
      "Ukum",
      "Ushongo",
      "Vandeikya",
    ],
  },
  {
    state: "Kogi State",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Adavi",
      "Ajaokuta",
      "Ankpa",
      "Bassa",
      "Dekina",
      "Ibaji",
      "Idah",
      "Igalamela-Odolu",
      "Ijumu",
      "Kabba/Bunu",
      "Kogi",
      "Lokoja",
      "Mopa-Muro",
      "Ofu",
      "Ogori/Magongo",
      "Okehi",
      "Okene",
      "Olamaboro",
      "Omala",
      "Yagba East",
      "Yagba West",
    ],
  },
  {
    state: "Kwara State",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Asa",
      "Baruten",
      "Edu",
      "Ekiti",
      "Ifelodun",
      "Ilorin East",
      "Ilorin South",
      "Ilorin West",
      "Irepodun",
      "Isin",
      "Kaiama",
      "Moro",
      "Offa",
      "Oke Ero",
      "Oyun",
      "Pategi",
    ],
  },
  {
    state: "Nasarawa State",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Akwanga",
      "Awe",
      "Doma",
      "Karu",
      "Keana",
      "Keffi",
      "Kokona",
      "Lafia",
      "Nasarawa",
      "Nasarawa Egon",
      "Obi",
      "Toto",
      "Wamba",
    ],
  },
  {
    state: "Niger State",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Agaie",
      "Agwara",
      "Bida",
      "Borgu",
      "Bosso",
      "Chanchaga / Minna",
      "Edati",
      "Gbako",
      "Gurara",
      "Katcha",
      "Kontagora",
      "Lapai",
      "Lavun",
      "Magama",
      "Mariga",
      "Mashegu",
      "Mokwa",
      "Muya",
      "Paikoro",
      "Rafi",
      "Rijau",
      "Shiroro",
      "Suleja",
      "Tafa",
      "Wushishi",
    ],
  },
  {
    state: "Plateau State",
    region: "North Central",
    defaultHubId: "abuja",
    lgas: [
      "Barkin Ladi",
      "Bassa",
      "Bokkos",
      "Jos East",
      "Jos North",
      "Jos South",
      "Kanam",
      "Kanke",
      "Langtang North",
      "Langtang South",
      "Mangu",
      "Mikang",
      "Pankshin",
      "Qua'an Pan",
      "Riyom",
      "Shendam",
      "Wase",
    ],
  },

  // SOUTH SOUTH
  {
    state: "Rivers State",
    region: "South South",
    defaultHubId: "portharcourt",
    lgas: [
      "Port Harcourt",
      "Obio/Akpor",
      "Abua/Odual",
      "Ahoada East",
      "Ahoada West",
      "Akuku-Toru",
      "Andoni",
      "Asari-Toru",
      "Bonny",
      "Degema",
      "Eleme",
      "Emohua",
      "Etche",
      "Gokana",
      "Ikwerre",
      "Khana",
      "Ogba/Egbema/Ndoni",
      "Ogu/Bolo",
      "Okrika",
      "Omuma",
      "Opobo/Nkoro",
      "Oyigbo",
      "Tai",
    ],
  },
  {
    state: "Akwa Ibom State",
    region: "South South",
    defaultHubId: "portharcourt",
    lgas: [
      "Abak",
      "Eastern Obolo",
      "Eket",
      "Esit Eket",
      "Essien Udim",
      "Etim Ekpo",
      "Etinan",
      "Ibeno",
      "Ibesikpo Asutan",
      "Ibiono-Ibom",
      "Ika",
      "Ikono",
      "Ikot Abasi",
      "Ikot Ekpene",
      "Ini",
      "Itu",
      "Mbo",
      "Mkpat-Enin",
      "Nsit-Atai",
      "Nsit-Ibom",
      "Nsit-Ubium",
      "Obot Akara",
      "Okobo",
      "Onna",
      "Oron",
      "Oruk Anam",
      "Udung-Uko",
      "Ukanafun",
      "Uruan",
      "Urue-Offong/Oruko",
      "Uyo",
    ],
  },
  {
    state: "Bayelsa State",
    region: "South South",
    defaultHubId: "portharcourt",
    lgas: [
      "Brass",
      "Ekeremor",
      "Kolokuma/Opokuma",
      "Nembe",
      "Ogbia",
      "Sagbama",
      "Southern Ijaw",
      "Yenagoa",
    ],
  },
  {
    state: "Cross River State",
    region: "South South",
    defaultHubId: "portharcourt",
    lgas: [
      "Abi",
      "Akamkpa",
      "Akpabuyo",
      "Bakassi",
      "Bekwarra",
      "Biase",
      "Boki",
      "Calabar Municipal",
      "Calabar South",
      "Etung",
      "Ikom",
      "Obanliku",
      "Obubra",
      "Obudu",
      "Odukpani",
      "Ogoja",
      "Yakurr",
      "Yala",
    ],
  },
  {
    state: "Delta State",
    region: "South South",
    defaultHubId: "portharcourt",
    lgas: [
      "Aniocha North",
      "Aniocha South",
      "Bomadi",
      "Burutu",
      "Ethiope East",
      "Ethiope West",
      "Ika North East",
      "Ika South",
      "Isoko North",
      "Isoko South",
      "Ndokwa East",
      "Ndokwa West",
      "Okpe",
      "Oshimili North",
      "Oshimili South / Asaba",
      "Patani",
      "Sapele",
      "Udu",
      "Ughelli North",
      "Ughelli South",
      "Ukwuani",
      "Uvwie / Effurun",
      "Warri North",
      "Warri South",
      "Warri South West",
    ],
  },
  {
    state: "Edo State",
    region: "South South",
    defaultHubId: "portharcourt",
    lgas: [
      "Akoko-Edo",
      "Egor",
      "Esan Central",
      "Esan North-East",
      "Esan South-East",
      "Esan West",
      "Etsako Central",
      "Etsako East",
      "Etsako West",
      "Igueben",
      "Ikpoba-Okha",
      "Oredo / Benin City",
      "Orhionmwon",
      "Ovia North-East",
      "Ovia South-West",
      "Owan East",
      "Owan West",
      "Uhunmwonde",
    ],
  },

  // NORTH WEST
  {
    state: "Jigawa State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Auyo",
      "Babura",
      "Biriniwa",
      "Birnin Kudu",
      "Buji",
      "Dutse",
      "Gagarawa",
      "Garki",
      "Gumel",
      "Guri",
      "Gwaram",
      "Gwiwa",
      "Hadejia",
      "Jahun",
      "Kafin Hausa",
      "Kaugama",
      "Kazaure",
      "Kiri Kasama",
      "Kiyawa",
      "Maigatari",
      "Malam Madori",
      "Miga",
      "Ringim",
      "Roni",
      "Sule Tankarkar",
      "Taura",
      "Yankwashi",
    ],
  },
  {
    state: "Kaduna State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Birnin Gwari",
      "Chikun",
      "Giwa",
      "Igabi",
      "Ikara",
      "Jaba",
      "Jema'a",
      "Kachia",
      "Kaduna North",
      "Kaduna South",
      "Kagarko",
      "Kajuru",
      "Kaura",
      "Kauru",
      "Kubau",
      "Kudan",
      "Lere",
      "Makarfi",
      "Sabon Gari",
      "Sanga",
      "Soba",
      "Zangon Kataf",
      "Zaria",
    ],
  },
  {
    state: "Kano State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Ajingi",
      "Albasu",
      "Bagwai",
      "Bebeji",
      "Bichi",
      "Bunkure",
      "Dala",
      "Dambatta",
      "Dawakin Kudu",
      "Dawakin Tofa",
      "Doguwa",
      "Fagge",
      "Gabasawa",
      "Garko",
      "Garun Mallam",
      "Gaya",
      "Gezawa",
      "Gwale",
      "Gwarzo",
      "Kabo",
      "Kano Municipal",
      "Karaye",
      "Kibiya",
      "Kiru",
      "Kumbotso",
      "Kunchi",
      "Kura",
      "Madobi",
      "Makoda",
      "Minjibir",
      "Nassarawa",
      "Rano",
      "Rimin Gado",
      "Rogo",
      "Shanono",
      "Sumaila",
      "Takai",
      "Tarauni",
      "Tofa",
      "Tsanyawa",
      "Tudun Wada",
      "Ungogo",
      "Warawa",
      "Wudil",
    ],
  },
  {
    state: "Katsina State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Bakori",
      "Batagarawa",
      "Batsari",
      "Baure",
      "Bindawa",
      "Charanchi",
      "Dandume",
      "Danja",
      "Dan Musa",
      "Daura",
      "Dutsi",
      "Dutsin Ma",
      "Faskari",
      "Funtua",
      "Ingawa",
      "Jibia",
      "Kafur",
      "Kaita",
      "Kankara",
      "Kankia",
      "Katsina",
      "Kurfi",
      "Kusada",
      "Mai'Adua",
      "Malumfashi",
      "Mani",
      "Mashi",
      "Matazu",
      "Musawa",
      "Rimi",
      "Sabuwa",
      "Safana",
      "Sandamu",
      "Zango",
    ],
  },
  {
    state: "Kebbi State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Aleiro",
      "Arewa Dandi",
      "Argungu",
      "Augie",
      "Bagudo",
      "Birnin Kebbi",
      "Bunza",
      "Dandi",
      "Fakai",
      "Gwandu",
      "Jega",
      "Kalgo",
      "Koko/Besse",
      "Maiyama",
      "Ngaski",
      "Sakaba",
      "Shanga",
      "Suru",
      "Wasagu/Danko",
      "Yauri",
      "Zuru",
    ],
  },
  {
    state: "Sokoto State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Binji",
      "Bodinga",
      "Dange Shuni",
      "Gada",
      "Goronyo",
      "Gudu",
      "Gwadabawa",
      "Illela",
      "Isa",
      "Kebbe",
      "Kware",
      "Rabah",
      "Sabon Birni",
      "Shagari",
      "Silame",
      "Sokoto North",
      "Sokoto South",
      "Tambuwal",
      "Tangaza",
      "Tureta",
      "Wamako",
      "Wurno",
      "Yabo",
    ],
  },
  {
    state: "Zamfara State",
    region: "North West",
    defaultHubId: "kano",
    lgas: [
      "Anka",
      "Bakura",
      "Birnin Magaji/Kiyaw",
      "Bukkuyum",
      "Bungudu",
      "Gummi",
      "Gusau",
      "Kaura Namoda",
      "Maradun",
      "Maru",
      "Shinkafi",
      "Talata Mafara",
      "Chafe (Tsafe)",
      "Zurmi",
    ],
  },

  // NORTH EAST
  {
    state: "Adamawa State",
    region: "North East",
    defaultHubId: "bauchi",
    lgas: [
      "Demsa",
      "Fufure",
      "Ganye",
      "Gayuk",
      "Gombi",
      "Grie",
      "Hong",
      "Jada",
      "Lamurde",
      "Madagali",
      "Maiha",
      "Mayo Belwa",
      "Michika",
      "Mubi North",
      "Mubi South",
      "Numan",
      "Shelleng",
      "Song",
      "Toungo",
      "Yola North",
      "Yola South",
    ],
  },
  {
    state: "Bauchi State",
    region: "North East",
    defaultHubId: "bauchi",
    lgas: [
      "Alkaleri",
      "Bauchi",
      "Bogoro",
      "Damban",
      "Darazo",
      "Dass",
      "Gamawa",
      "Ganjuwa",
      "Giade",
      "Itas/Gadau",
      "Jama'are",
      "Katagum",
      "Kirfi",
      "Misau",
      "Ningi",
      "Shira",
      "Tafawa Balewa",
      "Toro",
      "Warji",
      "Zaki",
    ],
  },
  {
    state: "Borno State",
    region: "North East",
    defaultHubId: "bauchi",
    lgas: [
      "Abadam",
      "Askira/Uba",
      "Bama",
      "Bayo",
      "Biu",
      "Chibok",
      "Damboa",
      "Dikwa",
      "Gubio",
      "Guzamala",
      "Gwoza",
      "Hawul",
      "Jere",
      "Kaga",
      "Kala/Balge",
      "Konduga",
      "Kukawa",
      "Kwaya Kusar",
      "Mafa",
      "Magumeri",
      "Maiduguri",
      "Marte",
      "Mobbar",
      "Monguno",
      "Ngala",
      "Nganzai",
      "Shani",
    ],
  },
  {
    state: "Gombe State",
    region: "North East",
    defaultHubId: "bauchi",
    lgas: [
      "Akko",
      "Balanga",
      "Billiri",
      "Dukku",
      "Funakaye",
      "Gombe",
      "Kaltungo",
      "Kwami",
      "Nafada",
      "Shongom",
      "Yamaltu/Deba",
    ],
  },
  {
    state: "Taraba State",
    region: "North East",
    defaultHubId: "bauchi",
    lgas: [
      "Ardo Kola",
      "Bali",
      "Donga",
      "Gashaka",
      "Gassol",
      "Ibi",
      "Jalingo",
      "Karim Lamido",
      "Kumi",
      "Lau",
      "Sardauna",
      "Takum",
      "Ussa",
      "Wukari",
      "Yorro",
      "Zing",
    ],
  },
  {
    state: "Yobe State",
    region: "North East",
    defaultHubId: "bauchi",
    lgas: [
      "Bade",
      "Bursari",
      "Damaturu",
      "Fika",
      "Fune",
      "Geidam",
      "Gujba",
      "Gulani",
      "Jakusko",
      "Karasuwa",
      "Machina",
      "Nangere",
      "Nguru",
      "Potiskum",
      "Tarmuwa",
      "Yunusari",
      "Yusufari",
    ],
  },
];

export const ALL_NIGERIAN_STATES_LGA: string[] = NIGERIA_STATES_DATA.flatMap((entry) =>
  entry.lgas.map((lga) => `${entry.state}: ${lga}`.slice(0, 120))
);

export function formatNigeriaStateLga(state: string, lga: string): string {
  return `${state.trim()}: ${lga.trim()}`.slice(0, 120);
}

export function parseNigeriaStateLga(raw?: string): {
  region: NigeriaRegion | "ALL";
  state: string;
  lga: string;
} {
  const clean = String(raw || "").replace(/[—–]/g, ":").trim();
  const colonIdx = clean.indexOf(":");
  if (colonIdx > 0) {
    const rawState = clean.slice(0, colonIdx).trim();
    const rawLga = clean.slice(colonIdx + 1).trim();
    const matched = NIGERIA_STATES_DATA.find(
      (s) => s.state.toLowerCase() === rawState.toLowerCase()
    );
    if (matched) {
      const matchedLga =
        matched.lgas.find((l) => l.toLowerCase() === rawLga.toLowerCase()) ||
        rawLga ||
        matched.lgas[0];
      return { region: matched.region, state: matched.state, lga: matchedLga };
    }
  }
  return {
    region: "South East",
    state: NIGERIA_STATES_DATA[0].state,
    lga: NIGERIA_STATES_DATA[0].lgas[0],
  };
}

export function getRecommendedHubForState(stateName: string): string {
  const matched = NIGERIA_STATES_DATA.find(
    (s) => s.state.toLowerCase() === String(stateName || "").toLowerCase()
  );
  return matched?.defaultHubId || "owerri";
}
