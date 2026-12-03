# Projectinfo — Power BI custom visual (Acobase)

Power BI custom visual voor het tonen van projectinformatie (project, projectnummer, adviseur, datum metingen, meetnorm).

De linker kolom bevat bovenaan een titelrij over de volledige breedte, gevolgd door Project en Projectnummer. De rechter kolom bevat Adviseur, Datum metingen en Meetnorm. Stel de titeltekst en de tekstopmaak in via **Opmaak > Titelrij**. De titelrij blijft leeg als geen titeltekst is ingevuld; gegevensrijen worden alleen getoond als het bijbehorende veld is toegevoegd.

Doel: dit project certificeren via Microsoft AppSource, zodat de visual via "Get more visuals" / SourceApp beschikbaar wordt zonder tenant-restricties.

## Ontwikkelen

```powershell
npm install
npm start          # start de visual in ontwikkelmode (localhost)
npm run package    # bouwt de .pbiviz (verhoogt automatisch de build-versie)
```

### Release-validatie

Voer voor een AppSource-release de controles in deze volgorde uit:

1. `npm ci` — installeer exact de versies uit `package-lock.json`.
2. `npm run certify` — controleer lint, TypeScript, dependency-audit, de Power BI-certificeringsaudit, bronpatronen, metadata, privileges en verplichte repositorybestanden.
3. `npm run package` — bouw de `.pbiviz`; dit verhoogt automatisch de build-versie.
4. Importeer de gebouwde `.pbiviz` in Power BI Desktop en controleer de visual handmatig volgens de checklist hieronder.

De AppSource-inzending is pas klaar als de geautomatiseerde stappen slagen en de handmatige Desktop-/Service-tests en listingmaterialen zijn gecontroleerd. `npm run certify` rapporteert alle fouten, maar kan door auditproblemen eindigen met een foutcode; los die eerst op voordat je de release vrijgeeft.

## Pre-certificatie controle (Fase A)

Voer na elke wijziging aan de visual de geautomatiseerde controle uit. Dit script bundelt lint, type-check, `npm audit`, een scan op verboden/onveilige patronen en een check op verplichte metadata/bestanden volgens de [Microsoft AppSource-richtlijnen](https://learn.microsoft.com/power-bi/developer/visuals/guidelines-powerbi-visuals).

```powershell
npm run certify
```

Los losse checks:

```powershell
npm test            # contextmenu-tests
npm run lint        # ESLint
npm run typecheck   # controleert eigen code; slaat dependency-declaraties over
npm audit           # kwetsbaarheden in dependencies
```

`npm run certify` faalt (exit code ≠ 0) zolang er nog fouten zijn. Waarschuwingen blokkeren niet, maar moeten voor certificering wel beoordeeld worden (bijv. gebruikte privileges). De Power BI-certificeringsaudit bouwt ook een testpakket met de huidige versie; alleen `npm run package` verhoogt de versie.

### Wat de check (nog) niet automatisch afvangt — handmatig nalopen

Nu al te testen, ook zonder certificering:
- Werkt de visual correct in Power BI Desktop (incl. `File → Export → PDF` vanuit Desktop zelf)?
- Werkt de visual in Power BI Service (normaal weergeven/interacteren) en in de mobiele app?
- Verschijnen tooltips bij hover en toetsenbordfocus, filtert een klik andere visuals, en opent rechtsklik het basiscontextmenu op lege ruimte en het gegevenscontextmenu op een waarde? Test op een waarde ook ContextMenu/Shift+F10.
- Toetsenbordnavigatie en screenreader-ondersteuning (focus states, ARIA waar relevant).
- Gedrag bij tekst, `null`/lege waarden, negatieve waarden, minstens 20.000 rijen en getallen van 16 cijfers.
- Gedrag met Row-Level Security (RLS) ingeschakeld.
- High-contrast / donker thema van Power BI.
- Kloppen de screenshots/omschrijving die je in Partner Center gebruikt nog met de huidige visual?

Pas na certificering zinvol te testen (Microsoft blokkeert dit bewust voor niet-gecertificeerde visuals):
- Export naar PDF/PowerPoint **vanuit de Power BI Service** (niet Desktop) — de visual wordt hierbij leeg/geblokkeerd weergegeven zolang hij niet gecertificeerd is.
- E-mailabonnementen (subscriptions) met schermafbeelding van het rapport.
- Gebruik in via "Publish to web" gedeelde rapporten of ingesloten in SharePoint Online/Teams.
- Werking bij een tenant-instelling die alleen gecertificeerde visuals toestaat.

De visual vraagt momenteel **geen** privileges aan in [`capabilities.json`](capabilities.json) (`privileges: []`) en de certificeringsaudit vindt geen externe verzoeken. AppSource vereist desondanks een privacybeleid-URL in de aanbieding. Voeg je later functionaliteit toe die wél een privilege vereist (bijv. `ExportContent` bij export-knoppen), licht dat dan toe in het privacybeleid en certificeringsformulier.

`npm run package` (pbiviz/webpack) toont welke door Microsoft **aanbevolen** features ontbreken. De actieve visual in `src/visual.ts` meldt het begin, het einde en eventuele fouten van elke rendering via de Rendering Events API. Beoordeel de overige aanbevolen features op basis van de meest recente builduitvoer.

## Stappenplan certificering

### Fase A — Code & repository gereedmaken
1. Zorg dat het Power BI-reviewteam toegang heeft tot de repository en dat de `certification`-branch exact overeenkomt met de ingediende broncode; een openbare repository is niet verplicht.
2. `npm run certify` schoon laten draaien (0 fouten); waarschuwingen beoordelen en oplossen.
3. Echte waarden invullen in [`pbiviz.json`](pbiviz.json): `visual.supportUrl` (zie [`SUPPORT.md`](SUPPORT.md)), `author.email`, `visual.gitHubUrl` (geen `example.com`-placeholders meer).
4. Handmatige checklist hierboven doorlopen.
5. `npm run package` — resulterende `.pbiviz` testen door hem in Power BI Desktop te importeren.

### Fase B — Publiceren op AppSource
6. Account aanmaken in [Microsoft Partner Center](https://partner.microsoft.com/).
7. Nieuw "Power BI visual"-aanbod aanmaken: `.pbiviz` uploaden, store-listing invullen (beschrijving, screenshots, privacyverklaring-URL, support-URL, terms of use).

### Fase C — Certificering
8. [Certificeringsformulier](https://learn.microsoft.com/power-bi/developer/visuals/power-bi-custom-visuals-certified) indienen, met link naar deze (publiek toegankelijke) GitHub-repository.
9. Reageren op eventuele opmerkingen uit de Microsoft-review. Vermeld bij het indienen hoe het pakket uit de bron is gebouwd: `npm run package` verhoogt de versie automatisch, dus een herbouw van dezelfde versie vereist de onderliggende `pbiviz package`-opdracht zonder versie-bump.
10. Na goedkeuring: visual krijgt de "Certified"-badge en is bruikbaar in Power BI Service/embed/export, ook voor tenants die alleen gecertificeerde visuals toestaan.

## GitHub-repository opzetten

Deze visual heeft een eigen, dedicated repository (los van andere Acobase-repo's). Lokale repo is al geïnitialiseerd. Om te verbinden met GitHub:

```powershell
git remote add origin https://github.com/sierdtilma/Acobase-ProjectInfo.git
git branch -M main
git push -u origin main
```

(Repository `Acobase-ProjectInfo` is openbaar; dit is niet verplicht voor certificering, maar de support-URL moet wel toegankelijk zijn.)

## Support-pagina

`visual.supportUrl` in [`pbiviz.json`](pbiviz.json) verwijst naar [`SUPPORT.md`](SUPPORT.md) in deze (publieke) repository. Dit bestand beschrijft hoe gebruikers een issue melden of contact opnemen. Werk [`SUPPORT.md`](SUPPORT.md) bij als de repo-naam/eigenaar wijzigt, zodat de link geldig blijft.

## AppSource-publicatiemateriaal

- Voorbeeldrapport: [`PBI example/example project info.pbix`](PBI%20example/example%20project%20info.pbix). Het voorbeeld bevat Projectinfo 1.0.0.29 en heeft een tekstvak met gebruikstips. Controleer bij elke release dat de visual overeenkomt met de pakketversie en dat het rapport offline werkt.
- Screenshot: [`screenshots/projectinfo-appsource-1.0.0.29.png`](screenshots/projectinfo-appsource-1.0.0.29.png) is een scherpe opname van de bijgewerkte visual op een canvas van 1366 x 768 pixels. Vervang screenshot 2 in Partner Center en gebruik geen vertrouwelijke gegevens.
- Privacyverklaring: [`PRIVACY.md`](PRIVACY.md). Gebruik als Partner Center-privacy-URL: `https://github.com/sierdtilma/Acobase-ProjectInfo/blob/main/PRIVACY.md`.
- Voorwaarden: gebruik de Microsoft Standard Contract voor de Marketplace-aanbieding. De MIT-licentie in deze repository betreft de broncode.
