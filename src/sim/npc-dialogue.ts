/** A personality that decides how an NPC takes an insult or a grab. */
export const PERSONALITIES = ["calm", "annoyed", "aggressive", "scared"] as const
/** An NPC interaction personality. */
export type Personality = (typeof PERSONALITIES)[number]
/** A level of hostility in a line of dialogue. */
type Hostility = "mild" | "medium" | "hard"
/** A spoken line whose IPA can be rendered by the existing speech synthesizer. */
export interface DialogueLine {
  readonly text: string
  readonly ipa: string
  readonly tune: "say" | "ask" | "exclaim" | "call"
  readonly hostility: Hostility
  readonly target?: ReadonlyArray<"kid" | "adultMan" | "adultWoman" | "elder">
}

interface DialoguePerson {
  readonly age: "kid" | "adult" | "elder"
  readonly female: boolean
}

interface DialogueRandom {
  readonly next: () => number
}

const line = (
  text: string,
  ipa: string,
  hostility: Hostility,
  tune: DialogueLine["tune"] = "exclaim",
  target?: DialogueLine["target"],
): DialogueLine => ({ text, ipa, hostility, tune, ...(target === undefined ? {} : { target }) })

/** Italian insults spoken by the player, from irritation to openly hostile. */
export const INSULTS: ReadonlyArray<DialogueLine> = [
  line("Ma fatti i cazzi tuoi!", "ma fˈatːi i kˈatːsi twˈɔi", "medium"),
  line("Levati dai piedi!", "lˈevati dai pjˈɛdi", "mild"),
  line("Ma chi ti conosce?", "ma kˈi ti konˈoʃːe", "medium", "ask"),
  line("Che vuoi guardare?", "ke vwˈɔi gwˈardare", "medium", "ask"),
  line("Non rompere le scatole!", "non rˈɔmpere le skˈatole", "mild"),
  line("Ma che problemi hai?", "ma ke problˈɛmi ˈai", "medium", "ask"),
  line("Fatti gli affari tuoi!", "fˈatːi ʎi afːˈari twˈɔi", "mild"),
  line("Non ti ci mettere anche tu!", "non ti tʃi mˈetːere ˈanke tˈu", "medium"),
  line("Lasciami in pace!", "lˈaʃːami in pˈatʃe", "mild"),
  line("Sei proprio fastidioso!", "sˈɛi prˈoprio fastidjˈozo", "medium"),
  line("Sei proprio un idiota!", "sˈɛi prˈoprio un idjˈɔta", "hard"),
  line("Ma vai a quel paese!", "ma vˈai a kwel paˈeze", "medium"),
  line("Che faccia tosta che hai!", "ke fˈatːʃa tˈɔsta ke ˈai", "medium"),
  line("Togliti di torno!", "tˈɔʎiti di tˈorno", "medium"),
  line("Ma quanto sei pesante?", "ma kwˈanto sˈɛi pezˈante", "medium", "ask"),
  line("Non sai stare al mondo!", "non sˈai stˈare al mˈondo", "hard"),
  line("Coglione!", "koʎˈone", "hard"),
  line("Ma sei scemo o cosa?", "ma sˈɛi ʃˈɛmo o kˈɔza", "hard", "ask"),
  line("Fannullone!", "fanulːˈone", "hard"),
  line("Bello, ma ti credi furbo?", "bˈɛlːo ma ti krˈɛdi fˈurbo", "hard", "ask"),
  line("Stattene zitto!", "stˈatːene dzˈitːo", "medium"),
  line("Non mi fare perdere tempo!", "non mi fˈare pˈɛrdere tˈɛmpo", "mild"),
  line("Ma che stai combinando?", "ma ke stˈai kombinˈando", "mild", "ask", ["kid"]),
  line("Torna dai tuoi!", "tˈorna dai twˈɔi", "mild", "exclaim", ["kid"]),
  line("Non fare il monello!", "non fˈare il monˈɛlːo", "medium", "exclaim", ["kid"]),
  line("Vai a casa, su!", "vˈai a kˈaza sˈu", "mild", "exclaim", ["kid"]),
  line(
    "Ma sei proprio un signorino saputello!",
    "ma sˈɛi prˈoprio un siɲorˈino saputˈɛlːo",
    "medium",
    "exclaim",
    ["kid"],
  ),
  line("Basta fare lo spaccone!", "bˈasta fˈare lo spakːˈone", "medium", "exclaim", ["adultMan"]),
  line("Ma chi ti credi di essere, bello?", "ma kˈi ti krˈedi di ˈɛsːere bˈɛlːo", "hard", "ask", [
    "adultMan",
  ]),
  line("Tieni giù la cresta!", "tjˈɛni dʒˈu la krˈɛsta", "medium", "exclaim", ["adultMan"]),
  line("Non fare il gradasso!", "non fˈare il gradˈasːo", "medium", "exclaim", ["adultMan"]),
  line(
    "Bella, ma ti vuoi dare una calmata?",
    "bˈɛlːa ma ti vwˈɔi dˈare ˈuna kalmˈata",
    "medium",
    "ask",
    ["adultWoman"],
  ),
  line("Non fare la saputella!", "non fˈare la saputˈɛlːa", "medium", "exclaim", ["adultWoman"]),
  line("Che faccia da furbetta!", "ke fˈatːʃa da furbˈetːa", "medium", "exclaim", ["adultWoman"]),
  line("Senti un po', signorina!", "sˈɛnti un pˈɔ siɲorˈina", "medium", "exclaim", ["adultWoman"]),
  line("Non ti scaldare tanto!", "non ti skaldˈare tˈanto", "mild", "exclaim", ["adultWoman"]),
  line(
    "Senta, si faccia gli affari suoi!",
    "sˈɛnta si fˈatːʃa ʎi afːˈari swˈɔi",
    "medium",
    "exclaim",
    ["elder"],
  ),
  line("Non metta il becco!", "non mˈetːa il bˈɛkːo", "medium", "exclaim", ["elder"]),
  line("Ma che vuole adesso?", "ma ke vwˈɔle adˈɛsːo", "medium", "ask", ["elder"]),
  line("Vada per la sua strada!", "vˈada per la sˈua strˈada", "mild", "exclaim", ["elder"]),
  line("Si levasse dai piedi!", "si levˈasːe dai pjˈɛdi", "medium", "exclaim", ["elder"]),
  line("Basta piantare grane!", "bˈasta pjantˈare grˈane", "medium"),
  line("Hai rotto abbastanza!", "ˈai rˈotːo abastˈantsa", "medium"),
  line("Non fare il furbo con me!", "non fˈare il fˈurbo kon mˈe", "hard"),
  line("Parli proprio a vanvera!", "pˈarli prˈɔprio a vˈanvera", "hard"),
]

/** Italian replies, grouped by the recipient's reaction. */
export const REPLIES: Readonly<Record<Personality, ReadonlyArray<DialogueLine>>> = {
  calm: [
    line("Che c'è? Non ho capito.", "ke tʃˈɛ non ˈɔ kapˈito", "mild", "ask"),
    line("Fatti una passeggiata, va'.", "fˈatːi ˈuna pasːedʒˈata vˈa", "mild", "say"),
    line("Ho di meglio da fare.", "ˈɔ di mˈɛʎːo da fˈare", "mild", "say"),
  ],
  annoyed: [
    line("Guarda che mi stai rompendo!", "gwˈarda ke mi stˈai rompˈendo", "medium"),
    line("Levati tu dai piedi!", "lˈevati tˈu dai pjˈɛdi", "medium"),
    line("Vattene e lasciami stare!", "vˈatːene e lˈaʃːami stˈare", "medium"),
    line("Chi credi di essere?", "kˈi krˈedi di ˈɛsːere", "medium", "ask"),
  ],
  aggressive: [
    line("Ripetilo se hai coraggio!", "ripˈetilo se ˈai korˈadʒːo", "hard"),
    line("Adesso ti faccio passare la voglia!", "adˈɛsːo ti fˈatːʃo pasːˈare la vˈɔʎːa", "hard"),
    line("Fatti sotto, forza!", "fˈatːi sˈotːo fˈɔrtsa", "hard", "call"),
    line("Ancora una parola e finisce male!", "anˈkora ˈuna parˈɔla e finˈiʃe mˈale", "hard"),
  ],
  scared: [
    line("Aiuto, lasciatemi in pace!", "ajˈuto laʃːˈatemi in pˈatʃe", "mild", "call"),
    line("Non avvicinarti!", "non avːitʃinˈarti", "medium"),
    line("State indietro, per favore!", "stˈate indjˈɛtro per favˈore", "mild", "call"),
    line("Qualcuno chiami aiuto!", "kwalkˈuno kjˈami ajˈuto", "mild", "call"),
  ],
}

/** A stable personality from an NPC's entity id and look; no gameplay random stream is consumed. */
export const personalityOf = (id: number, person: DialoguePerson): Personality => {
  let n = (id ^ 0x9e3779b9) >>> 0
  n = Math.imul(n ^ (n >>> 15), 1 | n)
  const draw = ((n ^ (n >>> 7)) >>> 0) / 4294967296
  if (person.age === "kid") return draw < 0.75 ? "scared" : "calm"
  if (person.age === "elder") return draw < 0.25 ? "annoyed" : "calm"
  if (draw < 0.35) return "calm"
  if (draw < 0.62) return "annoyed"
  if (draw < 0.82) return "aggressive"
  return "scared"
}

/** Insults valid for this NPC, preserving the shared lines and adding age/sex-specific wording. */
export const insultsFor = (person: DialoguePerson): ReadonlyArray<DialogueLine> => {
  const target =
    person.age === "kid"
      ? "kid"
      : person.age === "elder"
        ? "elder"
        : person.female
          ? "adultWoman"
          : "adultMan"
  return INSULTS.filter((line) => line.target === undefined || line.target.includes(target))
}

/** Whether a repeated insult may still be the same line, in which case all callers prefer another. */
export const drawDialogue = (
  lines: ReadonlyArray<DialogueLine>,
  random: DialogueRandom,
  previous = -1,
): { readonly index: number; readonly line: DialogueLine } => {
  const options = lines
    .map((line, index) => ({ index, line }))
    .filter(({ index }) => index !== previous)
  const drawn = options[Math.floor(random.next() * options.length)]!
  return drawn
}
