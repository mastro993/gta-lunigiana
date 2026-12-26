import { fixed } from "./lines.ts"
import type { Tune } from "./types.ts"

const line = (text: string, ipa: string, tune: Tune = "exclaim") => fixed({ text, ipa, tune })

/** Italian dialogue variants for each combat cue. */
export const COMBAT_LINES = {
  attack: [
    line("Prendi questo!", "prˈɛndi kwˈesto"),
    line("Beccati questo!", "bˈɛkːati kwˈesto"),
    line("E questo allora?", "e kwˈesto alːˈora", "ask"),
    line("Ti sistemo io!", "ti sistˈɛmo ˈio"),
    line("Te le do di santa ragione!", "te le dˈɔ di sˈanta radʒˈone"),
    line("Adesso basta!", "adˈɛsːo bˈasta"),
    line("Non hai scampo!", "non ˈai skˈampo"),
    line("Prova a fermarmi!", "prˈɔva a fermˈarmi"),
    line("Ti faccio vedere io!", "ti fˈatʃːo vedˈere ˈio"),
    line("Questo è per te!", "kwˈesto ˈɛ per tˈe"),
  ],
  threat: [
    line("Ora ti faccio fuori!", "ˈora ti fˈatʃːo fwˈɔri"),
    line("Vieni qua!", "vjˈɛni kwˈa", "call"),
    line("Fatti sotto!", "fˈatːi sˈotːo"),
    line("Non sai con chi hai a che fare!", "non sˈai kon ki ˈai a ke fˈare"),
    line("Ti spacco la faccia!", "ti spˈakːo la fˈatʃːa"),
    line("Sei finito!", "sˈɛi finˈito"),
    line("Non scappare!", "non skapːˈare", "call"),
    line("Ti insegno io a rispettarmi!", "ti insˈeɲo ˈio a rispetːˈarmi"),
    line("Vuoi proprio prenderle?", "vwˈɔi prˈɔprjo prˈɛnderle", "ask"),
    line("Avanti, fatti sotto!", "avˈanti | fˈatːi sˈotːo"),
    line("Ti pentirai di avermi provocato!", "ti pentirˈai di avˈermi provokˈato"),
    line("Non dovevi metterti contro di me!", "non dovˈevi mˈetːerti kˈontro di mˈe", "say"),
  ],
  hit: [
    line("Ah! Maledizione!", "ˈa | maleditsjˈone"),
    line("Ahi! Mi hai fatto male!", "ˈai | mi ˈai fˈatːo mˈale"),
    line("Questo me lo paghi!", "kwˈesto me lo pˈagi"),
    line("Bastardo!", "bastˈardo"),
    line("Lasciami stare!", "lˈaʃami stˈare"),
    line("Non finisce qui!", "non finˈiʃe kwˈi"),
    line("Accidenti!", "atʃːidˈɛnti"),
    line("Mi hai stancato!", "mi ˈai stankˈato"),
    line("Adesso mi arrabbio!", "adˈɛsːo mi arːˈabːjo"),
    line("Me la pagherai!", "me la pagerˈai"),
  ],
  flee: [
    line("Aiuto! È matto!", "ajˈuto | ˈɛ mˈatːo", "call"),
    line("Lasciami in pace!", "lˈaʃami in pˈatʃe"),
    line("Basta! Ho capito!", "bˈasta | ˈɔ kapˈito"),
    line("Non voglio problemi!", "non vˈɔʎo problˈɛmi"),
    line("Qualcuno mi aiuti!", "kwalkˈuno mi ajˈuti", "call"),
    line("Stai lontano da me!", "stˈai lontˈano da mˈe"),
    line("Chiamate la polizia!", "kjamˈate la politsˈia", "call"),
    line("Non ne vale la pena!", "non ne vˈale la pˈena", "say"),
    line("Torno quando sei da solo!", "tˈorno kwˈando sˈɛi da sˈolo"),
    line("Aiuto! Qualcuno lo fermi!", "ajˈuto | kwalkˈuno lo fˈermi", "call"),
  ],
  win: [
    line("Chi è il prossimo?", "ki ˈɛ il prˈɔsːimo", "ask"),
    line("Te l'avevo detto!", "te lavˈevo dˈetːo", "say"),
    line("Non dovevi provocarmi!", "non dovˈevi provokˈarmi", "say"),
    line("Resta a terra!", "rˈɛsta a tˈɛrːa"),
    line("Non sei stato un problema!", "non sˈɛi stˈato un problˈɛma", "say"),
    line("La prossima volta pensaci!", "la prˈɔsːima vˈɔlta pˈɛnsatʃi", "say"),
    line("Ti è bastata questa lezione?", "ti ˈɛ bastˈata kwˈesta letsjˈone", "ask"),
    line("Non vali nemmeno un pugno!", "non vˈali nemːˈeno un pˈuɲo", "say"),
  ],
  start: [
    line("Che cosa guardi?", "ke kˈɔza gwˈardi", "ask"),
    line("Hai qualche problema?", "ˈai kwˈalke problˈɛma", "ask"),
    line("Che vuoi da me?", "ke vwˈɔi da mˈe", "ask"),
    line("Ripetilo se hai coraggio!", "ripˈetilo se ˈai korˈadʒːo"),
    line("Hai voglia di litigare?", "ˈai vˈɔʎa di litigˈare", "ask"),
    line("Non mi fare perdere la pazienza!", "non mi fˈare pˈɛrdere la patsjˈɛntsa"),
  ],
  challenge: [line("Scendi e affrontami!", "ʃˈendi e afrːˈontami")],
} as const

/** A combat event that can prompt an Italian line. */
export type CombatCue = keyof typeof COMBAT_LINES
