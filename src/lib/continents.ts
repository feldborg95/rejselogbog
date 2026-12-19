// Landekode → verdensdel. Mellemamerika og Caribien regnes med til Nordamerika.
const BY_CONTINENT: Record<string, string> = {
  Europa:
    'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  Asien:
    'AE AF AM AZ BD BH BN BT CC CN CX GE HK ID IL IN IO IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  Afrika:
    'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  Nordamerika:
    'AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT UM US VC VG VI',
  Sydamerika: 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  Oceanien: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV VU WF WS',
  Antarktis: 'AQ BV GS HM TF',
};

export const CONTINENTS = Object.keys(BY_CONTINENT);

const LOOKUP = new Map<string, string>();
for (const [continent, codes] of Object.entries(BY_CONTINENT)) {
  for (const code of codes.split(' ')) LOOKUP.set(code, continent);
}

export function continentOf(code: string | null | undefined): string | null {
  return code ? (LOOKUP.get(code.toUpperCase()) ?? null) : null;
}

export const CONTINENT_EMOJI: Record<string, string> = {
  Europa: '🏰',
  Asien: '🏯',
  Afrika: '🦁',
  Nordamerika: '🗽',
  Sydamerika: '🦜',
  Oceanien: '🦘',
  Antarktis: '🐧',
};

/** Antal selvstændige lande i verden (FN's 193 medlemmer + Vatikanstaten og Palæstina) */
export const WORLD_COUNTRIES = 195;

/** De 195 selvstændige lande (FN's medlemmer + Vatikanstaten og Palæstina) */
const SOVEREIGN = new Set(
  (
    'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD ' +
    'CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ ' +
    'IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM ' +
    'NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ' +
    'ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW VA PS'
  ).split(' '),
);

export interface ContinentProgress {
  continent: string;
  /** Selvstændige lande, du har besøgt i verdensdelen */
  visited: number;
  /** Selvstændige lande i verdensdelen i alt */
  total: number;
}

/** Hvor mange af hver verdensdels lande, du har set (Antarktis har ingen lande og er udeladt) */
export function continentProgress(codes: Iterable<string>): ContinentProgress[] {
  const visited = new Set([...codes].map((c) => c.toUpperCase()).filter((c) => SOVEREIGN.has(c)));
  return Object.entries(BY_CONTINENT)
    .map(([continent, list]) => {
      const sovereign = list.split(' ').filter((c) => SOVEREIGN.has(c));
      return { continent, visited: sovereign.filter((c) => visited.has(c)).length, total: sovereign.length };
    })
    .filter((p) => p.total > 0);
}
