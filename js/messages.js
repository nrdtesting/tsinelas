/* =====================================================================
   LAHAT NG MENSAHE NANDITO.  Ito lang ang file na kailangan mong galawin
   kapag gusto mong palitan ang mga salita.

   Paano mag-edit:
   - Palitan lang ang nasa loob ng "  ".  Huwag burahin ang mga " at kuwit ( , ).
   - Bawat "..." sa loob ng [ ] ay isang linya.
   - Kung may " sa loob ng mensahe mo, gamitin ang ' (isang kudlit lang).
   ===================================================================== */
window.MENSAHE = {
  // The title: browser tab and opening screen
  tab: "TSINELAS",

  // Scene 1: autumn by the lake
  taglagas: {
    // The message box, in the words of the bird
    mensahe: [
      "Ang bilis niya tumakbo.",
      "Isasauli ko lang naman 'yung tsinelas.",
    ],
    isara: "Habulin mo ulit",

    // The message after the 2nd and the 3rd chase (the one above is for the 1st)
    mensahe2: [
      "Miss, gusto ko lang sabihin",
      "na baka nga hindi talaga ako para dito.",
    ],
    mensahe3: [
      "Ako si Pulido, at ito ang aking unang bara:",
      "Tapat ka sa iniidolo, pero 'di sa idolohiya.",
      "Isang daang taong nagtatae, tapos isa lang ang kubeta.",
    ],
    // These two show up when she plays it again (Ulitin)
    mensahe4: [
      "Sinukat niya 'yung tsinelas.",
      "Hindi kasya. Kaya isasauli na lang.",
    ],
    mensahe5: [
      "Hindi pa rin niya naisauli.",
      "Next time daw, ipapa-LBC na lang.",
    ],

    // What it shouts from outside the screen. One for each chase, in order.
    sigaw: ["MISS! 'YUNG TSINELAS MO!", "MISS! NAIWAN MO 'YUNG BAG MO SA BUS!"],

    // The banner it pulls through the air when nobody clicks it. It shows these in order.
    karatula: ["pindutin mo ako", "hello? dito po", "sige, ako na lang"],
  },

  // ---------------------------------------------------------------
  // ANG HULING MENSAHE (sunset). Puwede mo itong palitan kahit kailan.
  // Isulat sa loob ng " ". Puwedeng isa hanggang apat na linya.
  // ---------------------------------------------------------------
  huling_mensahe: [
    "Siguro nga,",
    "ang pagkakatuto sa kung sino ka man",
    "ay dapat gawin nang mag-isa.",
  ],

  // The tricycle getaway
  tricycle: {
    sakay: "Miss, sakay na!",
    layo: "Kuya, sa malayo lang po.",
    pasabay: "Pasabay po!",
    puno: "Puno na po.",
    sabit: "Kahit sabit lang po!",
    talaga: "Puno na po talaga.",
    bayad: "Bayad po. Isa lang, hindi siya kasama.",
  },

  // The UFO that takes the wrong one
  ufo: {
    ha: "Ha?",
    bakit: "Bakit ako?!",
    isa: "May mga bagay na dapat gawin nang mag-isa.",
    teka: "Teka...",
    mali: "Ay. Mali.",
    sorry: "Sorry po, maling kuha. Isasauli na po.",
    bituin: "Paki-rate po, 5 stars.",
    takbo: "...So, takbo na ulit?",
  },

  // The old pixel game. Short words fit best here (capital letters, no emoji).
  pixel: {
    puntos: "PUNTOS", pamagat: "TSINELAS 2", simula: "PINDUTIN PARA TUMALON", nakuha: "TSINELAS X99!", bala: "TSINELAS",
    babala: "BABALA!", boss: "PARATING NA SI BOSS", pangalan: "TITO REX", tira: "TIRA!", aray: "ARAY!",
    panalo: "PANALO!", gantimpala: "PREMYO: PAHINGA (5 SEC)", mataas: "HIGH SCORE:", ikaw: "IKAW. WALA NANG IBANG NAGLARO.",
  },

  // "Naubusan ng budget": the 3D breaks and the world turns into a bad Paint drawing
  budget: {
    bintana: "budget.exe",
    ubos: ["Naubusan ng budget.", "Itutuloy na lang sa Paint."],
    ok: "Ha?",
    tuloy: ["May nahanap na ₱20 sa bulsa.", "Ibalik ang 3D?"],
    sige: "Sige po",
    // little labels in the drawing
    araw: "araw", puno: "puno", puno2: "puno ulit", ulap: "ulap?", tubig: "tubig (naubos na 'yung blue)", rex: "T-REX (mahal)", rex2: "T-REX (sale)", bato: "bato", siya: "siya (nagmamadali)", mali: "ay mali", ibon: "ibon",
  },

  // Revenge: she is fed up and chases all of them
  revenge: {
    teka: "Teka nga.",
    kanina: "Kanina niyo pa ako hinahabol ha.",
    ako: "AKO NAMAN.",
    turo: "Si Rex po nagsimula!",
    sorry: "Aray! Sorry po!",
    isa: "May isa pa ako!",
    hay: "Hay. Nakakapagod din pala.",
  },

  // Sunset: what they say while everybody is resting. sino = who says it: siya (the girl), rex, rhino, ptero, penguin
  sunset: {
    usapan: [
      { sino: "rex", sabi: "Pahinga muna. Maikli lang legs ko." },
      { sino: "rhino", sabi: "Kamay 'yung maikli sa'yo." },
      { sino: "siya", sabi: "Teka, bakit niyo ba ako hinahabol?" },
      { sino: "penguin", sabi: "'Yung tsinelas mo po, ate." },
      { sino: "siya", sabi: "...'Yun lang pala?" },
      { sino: "siya", sabi: "Sige na nga. Masaya rin palang may kasama." },
    ],
    ulit: "Ulitin",
  },

  // Pang-emergency lang: lalabas lang ito kung hindi ma-load ang mga susunod na eksena
  susunod: {
    mensahe: ["Itutuloy...", "Hindi pa tapos ang habulan."],
    ulit: "Ulitin",
  },
};
