# Adamczyk.TOP CMS

Lokalny panel redakcyjny do witryny Astro w sąsiednim katalogu `../website`. Jedynym źródłem treści pozostają pliki tej witryny. Panel nie wykonuje git push ani wdrożenia do internetu.

## Uruchamianie

Na Windows uruchom `start.cmd` i wejdź na [http://127.0.0.1:4310](http://127.0.0.1:4310). Jeśli panel już działa, wystarczy otworzyć adres. Na nowym stanowisku z Node.js 24 możesz też uruchomić poniższe polecenia w katalogu `cms`.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Serwer nasłuchuje na 127.0.0.1. Uruchomioną w terminalu sesję zatrzymasz przez Ctrl+C. Zmienne środowiskowe `CMS_SOURCE` i `CMS_PORT` pozwalają wskazać inny katalog **src** witryny lub port. Po zmianie kodu panelu ponownie zbuduj aplikację i uruchom serwer.

Panel służy jednemu zaufanemu redaktorowi na tym komputerze. Nie ma logowania. Nie udostępniaj portu w sieci ani przez tunel. Treść Markdown może zawierać HTML obsługiwany przez stronę, dlatego przed wdrożeniem sprawdzaj źródło wklejanych fragmentów.

## Praca redakcyjna

- **Pulpit** grupuje najnowsze wpisy według klucza tłumaczenia. Liczniki w menu obejmują wszystkie wersje językowe: wpisy liczone są razem ze szkicami, a pozostałe typy treści jako strony istniejące w Astro, także te bez własnego opisu.
- **Typy treści** w menu odpowiadają stronom witryny:
  - **Usługi**: strony poszczególnych usług.
  - **Specjalizacje**: wspólna lista z podziałem na **Branże** (branże i typy biznesu) oraz **Technologie** (platformy i technologie).
  - **Lokalizacje**: drzewo kraj → region → miasto → dzielnica, osobne dla każdego języka. Region ma własną stronę pod adresem kraju, obok miast. Nazwy regionów w trzech językach są w `website/src/data/static/locations/regions.ts`, a ich zmiana zmienia adres. Dzielnicę dodajesz przyciskiem przy mieście: zapis tworzy nową stronę pod adresem miasta, dlatego wymaga nazwy i treści.
  - **Podstrony**: strona główna, O mnie, Case studies, Kalkulator i Kontakt. Otwierają edytor tekstów strony.
  - **Wpisy blogowe**: artykuły.
  - **Strony taksonomii**: strony zbiorcze, czyli lista i kategorie usług, listy specjalizacji i lokalizacji oraz blog z kategoriami.
  - **Case studies**: opisy projektów z samodzielną stroną.
- **Wpisy blogowe** obsługują daty, kategorie, tagi, autora, okładkę, opisy SEO, FAQ i powiązania. Wpisz tytuł, opis i tekst. Nowy wpis jest domyślnie szkicem. Status „Widoczny po wdrożeniu” włącza go do następnej kompilacji witryny. Data jest metadanym wpisu i nie planuje automatycznej publikacji. Filtr „Materiały przykładowe” wykrywa komentarz DUMMY. Usunięcie go wymaga zaznaczenia pola w edytorze i zapisania dokumentu.
- **Strony z szablonu** (usługi, specjalizacje, lokalizacje, taksonomie, case studies) są na liście od razu, bo adresy pochodzą z menu, listy platform i danych miast. „Szablon” oznacza brak własnego pliku, „Własna treść” zapisany opis Markdown. Poza wpisami i dzielnicami CMS nie dodaje nowych adresów. Własna treść miasta zastępuje cały artykuł z szablonu, dlatego nie można jej zapisać bez tekstu. Archiwizacja usuwa opis z katalogu treści, przywraca szablon i odkłada poprzednią wersję w historii CMS.
- **Teksty strony** obejmują edytowalne pola tekstowe strony głównej, usług, kontaktu, menu i innych sekcji. Parser TypeScript wskazuje zakresy poszczególnych napisów. Panel zmienia tylko wybrane pola i chroni znaczniki szablonów. Układ i funkcje strony pozostają w kodzie. Profil, telefon, adres, godziny i e-mail znajdziesz w **Ustawieniach**.
- **Tłumaczenia** pokazują wersje PL, EN i ES. Plus tworzy szkic z kopią treści, tym samym translationKey i możliwością ustawienia adresu w języku docelowym. Przetłumacz także FAQ i zweryfikuj linki wewnętrzne. Tekst nie jest tłumaczony automatycznie.
- **Media** odczytują `src/assets/images`. Przesłanie obrazu od razu tworzy plik WebP w `src/assets/images/cms` niezależnie od późniejszego zapisu wpisu. Limit wynosi 12 MB i 30 Mpx. Biblioteka umożliwia użycie zdjęcia w artykule lub jako okładki.
- **Przegląd SEO** sprawdza długość tytułu i opisu oraz obecność H2 w Markdownie. Podgląd w edytorze przedstawia tekst, a pełny wygląd strony można sprawdzić w lokalnym Astro.
- **Historia zmian** przechowuje poprzednią treść plików w `.cms` poza repozytorium witryny. Panel pokazuje ostatnie 120 operacji. Cofnięcie jest możliwe tylko wtedy, gdy bieżąca wersja odpowiada zapisanej zmianie. Operacja cofnięcia również tworzy wpis historii. Historia nie obejmuje plików graficznych ani zmian wykonanych ręcznie poza panelem.

Ctrl+K otwiera wyszukiwarkę. Po zewnętrznej edycji plików odśwież panel. Przy konflikcie zapisu zabezpiecz swój tekst przed odświeżeniem.

## Zadania

[Tablica Kanban](http://127.0.0.1:4310/#tasks) ma kolumny **Do zrobienia**, **W toku** i **Gotowe**. Kliknij **Nowe zadanie** albo dodaj kartę w wybranej kolumnie. Wymagany jest tylko tytuł. Kliknięcie tytułu otwiera edycję i pozwala usunąć kartę. Kolejność zmienisz przez przeciąganie. Na telefonie możesz użyć przycisków na karcie lub wybrać status w formularzu.

Wyszukiwarka obejmuje tytuł i opis. Filtr **Po terminie** pomija gotowe zadania. Pasek postępu uwzględnia całą tablicę. CMS zapisuje karty w `.cms/<identyfikator projektu>/tasks.json`. Tablica jest niezależna od CRM i publikacji witryny. Po zmianie w innej karcie przeglądarki użyj przycisku **Odśwież tablicę**.

## Pola stron

Panel pobiera szablony z `website/src/data/static`. W edytorze usługi zobaczysz wstęp podusługi i akapity kategorii. Dla branży dostępne są nazwa w nawigacji, szablon i FAQ. Technologie mają własny opis i listę zagadnień SEO. Przy lokalizacjach sprawdź wygenerowany nagłówek i artykuł. Miasto i region pozwalają skopiować gotowy artykuł do Markdown. Na blogu wybierasz powiązania po nazwie. CMS zapisuje klucze używane w Astro.

Pola z szarą podpowiedzią pokazują domyślną treść. Pusty wpis korzysta z szablonu. Własne FAQ zastępuje całą listę domyślną na stronie. Przycisk kopiowania pozwala zacząć od bieżącego zestawu. Każda pozycja w **Tekstach szablonu** otwiera osobny formularz. Zapis takiego formularza może zmienić wiele stron, w tym menu, nagłówki albo inne wersje językowe. Po zapisie wracasz do rozpoczętej edycji dokumentu, który wymaga osobnego zapisania.

W górnym pasku znajdują się linki do [strony](https://adamczyk.top) i [lokalnego CRM](http://127.0.0.1:8000). CRM uruchamia się osobno.

## Analityka

W [Analityce](http://127.0.0.1:4310/#reports) wybierz źródło, pobierz szablon CSV i uzupełnij plik w UTF-8. Obowiązuje jedna data na wiersz, dla Planera jedna para miesiąc i fraza. Akceptowane są separatory przecinek, średnik i tabulator. Rozpoznawane daty to RRRR-MM-DD, DD.MM.RRRR, RRRRMMDD i RRRR-MM. Planer zapisuje pierwszy dzień miesiąca. Kwoty i liczby zapisuj bez separatorów tysięcy. Limit pliku wynosi 1,5 MB. Przed importem dostosuj nagłówki i kolumny do szablonu, zwłaszcza gdy pobrany raport grupuje dane po adresach, a nie datach.

Import i pobieranie z API uzupełniają ten sam zbiór w `.cms/<identyfikator projektu>/reports`. Odpowiadające sobie wartości są nadpisywane. Pominięte kolumny i inne daty zostają zachowane. Przed zmianą konta w danym źródle odłóż kopię raportu poza katalog reports. Podsumowania sumują dzienne wartości, z wyjątkiem średniego dziennego zasięgu Instagrama i ostatniego stanu konta TikTok. Wykres przedstawia dostępne daty. Kliknięcie karty zmienia metrykę na wykresie.

### Pobieranie przez API

Skopiuj `.env.example` do `.env` w katalogu CMS, wprowadź dane tylko dla używanych źródeł i uruchom serwer ponownie. Nie umieszczaj tokenów w katalogu witryny. Przycisk **Pobierz z API** pobiera raport na żądanie. Zielony znacznik oznacza obecność ustawień. Poprawność tokenu i uprawnień jest weryfikowana dopiero podczas pobierania. Panel nie prowadzi procesu logowania i nie odnawia tokenów. Po wygaśnięciu tokenu wpisz nowy i zrestartuj serwer.

- [Search Console](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) używa adresu usługi lub identyfikatora domenowego. [GA4](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) wymaga numeru usługi. [Profil Firmy](https://developers.google.com/my-business/reference/performance/rest/v1/locations/fetchMultiDailyMetricsTimeSeries) wymaga numeru lokalizacji. [YouTube](https://developers.google.com/youtube/analytics/reference/reports/query) korzysta z kanału właściciela tokenu.
- [Google Ads](https://developers.google.com/google-ads/api/docs/keyword-planning/generate-historical-metrics) pobiera historyczne wolumeny wyszukiwania dla podanych fraz. Wybierz wersję API obsługiwaną przez swoje konto. Bez parametru ADS_GEO zapytanie nie wskazuje regionu.
- [Bing Webmaster Tools](https://learn.microsoft.com/en-us/dotnet/api/microsoft.bing.webmaster.api.interfaces.iwebmasterapi.getrankandtrafficstats?view=bing-webmaster-dotnet) potrzebuje klucza API i adresu zweryfikowanej witryny.
- [Meta](https://developers.facebook.com/docs/insights/overview/) wymaga dostępu do statystyk strony lub konta profesjonalnego. Wybierz okres do 30 dni. [LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/organizations/share-statistics) pobiera dane publikacji organizacji. [TikTok](https://developers.tiktok.com/docs/en/tiktok-api-v2-get-user-info/) zapisuje bieżące liczniki z dzisiejszą datą przy każdym pobraniu.

## Karuzele

W [Generatorze karuzel](http://127.0.0.1:4310/#carousel) wybierz materiał i kliknij **Generuj z treści** albo wpisz tekst ręcznie. Generator skraca opis, rozdziela materiał według nagłówków i dodaje slajd z adresem. Sprawdź skróty przed eksportem. Dostępne są trzy motywy, trzy proporcje obrazu i zdjęcia z biblioteki CMS. Zmiany zapisują się w pamięci lokalnej danej przeglądarki pod bieżącym adresem panelu. Wyczyszczenie danych witryny usuwa projekty. Eksport pojedynczego PNG lub archiwum ZIP nie publikuje karuzeli w serwisach społecznościowych.

## Kontrola zmian

Sprawdź różnice w repozytorium strony poleceniem `git -C ../website diff` oraz nowe pliki przez `git -C ../website status --short`. Przed wdrożeniem zweryfikuj wynik kompilacji Astro w projekcie strony. CMS nie modyfikuje automatycznie historii Git.

W katalogu panelu `npm.cmd test` sprawdza warstwę plików i API, a `npm.cmd run e2e` testuje zbudowaną aplikację w Chrome. Testy są dopasowane do obecnej struktury Adamczyk.TOP i pracują na oddzielnych kopiach w `.cms/tests`. Te kopie można po teście usunąć bez utraty historii redakcji.
