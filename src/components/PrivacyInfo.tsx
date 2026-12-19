import { t } from '../i18n';
// Ærlig beskrivelse af, hvad appen gemmer, og hvem den taler med.
// Holdes i én komponent, så den samme tekst vises på profilen og på /privatliv.

export default function PrivacyInfo() {
  return (
    <div className="privacy">
      <section>
        <h3>{t("🎯 Formålet")}</h3>
        <p>
          {t("Rejselogbog er et sted at opbevare")} <em>{t("dine")}</em> {t("minder. Appen indsamler ikke data om dig, viser ingen reklamer og bruger ikke dine oplysninger til andet end at vise dem til dig.")}
        </p>
      </section>

      <section>
        <h3>{t("💾 Hvad bliver gemt")}</h3>
        <ul>
          <li>{t("Din e-mail og adgangskode (adgangskoden gemmes kun som et krypteret \"hash\" – ingen kan læse den).")}</li>
          <li>{t("Det, du selv skriver: profil, steder, noter, dagbog, rejser, stjerner og mærker.")}</li>
          <li>
            {t("Dine billeder – formindsket og")} <strong>{t("uden metadata")}</strong>{t(". GPS-position, kameramodel osv. fjernes, før billedet forlader din enhed. Hvornår billedet er taget, gemmes kun, hvis du har slået det til.")}
          </li>
          <li>{t("Dine indstillinger på denne side.")}</li>
        </ul>
      </section>

      <section>
        <h3>{t("🔒 Hvem kan se det")}</h3>
        <ul>
          <li>
            {t("Kun dig. Databasen afviser alle forespørgsler på andres data, og billederne ligger privat – de vises via links, der udløber efter få timer.")}
          </li>
          <li>
            {t("Den, der driver appen, har som administrator teknisk adgang til databasen og billedlageret, men bruger dem ikke til noget.")}
          </li>
        </ul>
      </section>

      <section>
        <h3>{t("🚫 Ingen sporing")}</h3>
        <p>
          {t("Ingen statistik-værktøjer, ingen reklame- eller tredjeparts-cookies. Browseren husker kun din login-session og dine valg af tema og korttype på denne enhed.")}
        </p>
      </section>

      <section>
        <h3>{t("🌐 Tjenester, appen bruger")}</h3>
        <ul>
          <li>
            <strong>{t("Supabase")}</strong> {t("– database, login og billedlager.")}
          </li>
          <li>
            <strong>{t("Vercel")}</strong> {t("– leverer selve hjemmesiden. Som alle webservere fører de almindelige tekniske logs (fx IP-adresse).")}
          </li>
          <li>
            <strong>{t("OpenStreetMap")}</strong> {t("– kortbilleder, stedsøgning og stednavne. Når du søger, sendes søgeteksten; når et stednavn slås op automatisk, sendes punktets koordinater. Automatiske opslag kan slås fra herunder.")}
          </li>
          <li>
            <strong>{t("CARTO")}</strong> {t("– kortbilleder til det mørke kort, kun i mørk tilstand.")}
          </li>
          <li>
            <strong>{t("Esri")}</strong> {t("– kun hvis du vælger satellitkort.")}
          </li>
        </ul>
      </section>

      <section>
        <h3>{t("✋ Dine data er dine")}</h3>
        <ul>
          <li>{t("Du kan når som helst downloade alt – også alle billeder – i åbne formater (Profil → Dine data).")}</li>
          <li>
            {t("Sletter du din konto, slettes alt med det samme: profil, steder, rejser, noter, dagbog og billeder. Det kan ikke fortrydes.")}
          </li>
        </ul>
      </section>
    </div>
  );
}
