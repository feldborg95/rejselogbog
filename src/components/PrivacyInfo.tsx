// Ærlig beskrivelse af, hvad appen gemmer, og hvem den taler med.
// Holdes i én komponent, så den samme tekst vises på profilen og på /privatliv.

export default function PrivacyInfo() {
  return (
    <div className="privacy">
      <section>
        <h3>🎯 Formålet</h3>
        <p>
          Rejselogbog er et sted at opbevare <em>dine</em> minder. Appen indsamler ikke data om dig, viser ingen reklamer
          og bruger ikke dine oplysninger til andet end at vise dem til dig.
        </p>
      </section>

      <section>
        <h3>💾 Hvad bliver gemt</h3>
        <ul>
          <li>Din e-mail og adgangskode (adgangskoden gemmes kun som et krypteret "hash" – ingen kan læse den).</li>
          <li>Det, du selv skriver: profil, steder, noter, rejser, stjerner og mærker.</li>
          <li>
            Dine billeder – formindsket og <strong>uden metadata</strong>. GPS-position, kameramodel osv. fjernes, før
            billedet forlader din enhed. Hvornår billedet er taget, gemmes kun, hvis du har slået det til.
          </li>
          <li>Dine indstillinger på denne side.</li>
        </ul>
      </section>

      <section>
        <h3>🔒 Hvem kan se det</h3>
        <ul>
          <li>
            Kun dig. Databasen afviser alle forespørgsler på andres data, og billederne ligger privat – de vises via links,
            der udløber efter få timer.
          </li>
          <li>
            Den, der driver appen, har som administrator teknisk adgang til databasen og billedlageret, men bruger dem ikke
            til noget.
          </li>
        </ul>
      </section>

      <section>
        <h3>🚫 Ingen sporing</h3>
        <p>
          Ingen statistik-værktøjer, ingen reklame- eller tredjeparts-cookies. Browseren husker kun din login-session og
          dine valg af tema og korttype på denne enhed.
        </p>
      </section>

      <section>
        <h3>🌐 Tjenester, appen bruger</h3>
        <ul>
          <li>
            <strong>Supabase</strong> – database, login og billedlager.
          </li>
          <li>
            <strong>Vercel</strong> – leverer selve hjemmesiden. Som alle webservere fører de almindelige tekniske logs (fx
            IP-adresse).
          </li>
          <li>
            <strong>OpenStreetMap</strong> – kortbilleder, stedsøgning og stednavne. Når du søger, sendes søgeteksten; når
            et stednavn slås op automatisk, sendes punktets koordinater. Automatiske opslag kan slås fra herunder.
          </li>
          <li>
            <strong>Esri</strong> – kun hvis du vælger satellitkort.
          </li>
        </ul>
      </section>

      <section>
        <h3>✋ Dine data er dine</h3>
        <ul>
          <li>Du kan når som helst downloade alt – også alle billeder – i åbne formater (Profil → Dine data).</li>
          <li>
            Sletter du din konto, slettes alt med det samme: profil, steder, rejser, noter og billeder. Det kan ikke
            fortrydes.
          </li>
        </ul>
      </section>
    </div>
  );
}
