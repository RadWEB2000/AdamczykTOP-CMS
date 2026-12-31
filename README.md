# Nexus — Adamczyk.TOP

Panel redakcyjny do witryny Astro. Wersja lokalna edytuje pliki w sąsiednim katalogu `../website`, a wersja na VPS działa na osobnej kopii. Panel nie wykonuje git push ani publikacji witryny.

## Panel na VPS

Adres panelu to [nexus.adamczyk.top](https://nexus.adamczyk.top). Rekord A subdomeny `nexus` musi wskazywać na VPS. Caddy obsługuje HTTPS oraz dostęp do panelu i API. Na VPS działa [logowanie Google przez Vault](SSO.md). Nexus akceptuje tylko konto właściciela.

W katalogu `/opt/adamczyk-cms` na VPS znajdują się:

- `app/` z kodem, plikiem Compose i konfiguracją Caddy. Edytor uruchamia `server/vps.mjs`, który nasłuchuje na gnieździe Unix. Kontener edytora nie wystawia portów.
- `data/src/` z kopią `website/src`. Tu trafiają zmiany i media. Zapis w panelu nie zmienia automatycznie strony publicznej ani plików na komputerze. Przed publikacją pobierz zmiany do osobnego katalogu, porównaj je z repozytorium i sprawdź kompilację Astro.
- `data/history/` z historią, zadaniami i raportami. Wykonuj kopie tego katalogu i `data/src/` poza VPS. Historia edytora nie jest pełną kopią zapasową.
- `data/tls/` i `data/config/` z danymi Caddy, `data/run/` z gniazdem edytora. Katalogi robocze należą do UID 1000.
- `auth.caddy` z nazwą użytkownika i skrótem bcrypt dla poprzedniej wersji. Wersja Google używa osobnego pliku `sso.env` oraz gniazda w katalogu `data/login/`.

Przy aktualizacji prześlij tylko kod panelu do `app/`. Pomiń pliki lokalne, w tym `.cms/`, `.env`, `.git/`, `node_modules/` i `dist/`. Zachowaj katalog `data/` na serwerze. W `app/` uruchom `docker compose up -d --build --wait`, a następnie `docker compose ps`. Sprawdź, czy bez zalogowania `https://nexus.adamczyk.top/api/state` odpowiada kodem 401.

## Uruchamianie

Na Windows uruchom `start.cmd` i wejdź na [http://127.0.0.1:4310](http://127.0.0.1:4310). Jeśli panel już działa, wystarczy otworzyć adres. Na nowym stanowisku z Node.js 24 możesz też uruchomić poniższe polecenia w katalogu `cms`.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Serwer nasłuchuje na 127.0.0.1. Uruchomioną w terminalu sesję zatrzymasz przez Ctrl+C. Zmienne środowiskowe `CMS_SOURCE` i `CMS_PORT` pozwalają wskazać inny katalog **src** witryny lub port. Po zmianie kodu panelu ponownie zbuduj aplikację i uruchom serwer.

Wersja lokalna służy jednemu zaufanemu redaktorowi na tym komputerze. Nie ma logowania. Nie udostępniaj portu w sieci ani przez tunel. Treść Markdown może zawierać HTML obsługiwany przez stronę, dlatego przed wdrożeniem sprawdzaj źródło wklejanych fragmentów.

## Praca redakcyjna

- **Pulpit** grupuje najnowsze wpisy według klucza tłumaczenia. Statystyki na pulpicie obejmują wszystkie wersje językowe, w tym szkice wpisów i strony bez własnego opisu.
- **Menu boczne** pokazuje Pulpit i Zadania oraz cztery niezależnie rozwijane sekcje. W **Treściach** są podstrony, wpisy, case studies, strony taksonomii, media i teksty strony. W **Ofercie** znajdziesz usługi, specjalizacje i lokalizacje. Pozostałe sekcje to **Marketing** i **System**. Przejście do widoku rozwija jego sekcję. W trybie samych ikon widać wszystkie skróty.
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
- **Użytkownicy** w sekcji System to profile autorów wpisów: imię, zdjęcie, linki oraz funkcja i bio w trzech językach. Globalne bio pojawia się przy wszystkich wpisach autora. We wpisie autora wybierasz z listy, a w zakładce **Wpis → Bio autora** możesz ustawić inne bio tylko dla tego wpisu. Dane są w `website/src/data/authors.json`. Profil nie daje dostępu do logowania. Właściciela strony nie można usunąć, a innego autora dopiero po zmianie autora w jego wpisach. Zdjęcie na stronie „O mnie” jest osobne.
- **Teksty strony** obejmują edytowalne pola tekstowe strony głównej, usług, kontaktu, menu i innych sekcji. Parser TypeScript wskazuje zakresy poszczególnych napisów. Panel zmienia tylko wybrane pola i chroni znaczniki szablonów. Układ i funkcje strony pozostają w kodzie. Telefon, adres, godziny i e-mail znajdziesz w **Ustawieniach**.
- **Opinie** w sekcji Treści to wspólna lista w `website/src/data/testimonials.json`: autor, zdjęcie, pełna treść i krótki fragment na karty, osobno dla każdego języka. Opinie dla strony głównej, „O mnie” i stron usług wybierasz w edycji danej strony (**Opinie na stronie**), razem z kolejnością. Strona bez wyboru pokazuje wszystkie, a pusty wybór ukrywa sekcję.
- **Pytania FAQ** w sekcji Treści to wspólna baza w `website/src/data/faq.json`. We wpisie i na podstronie dodasz pytanie z bazy (**Wybierz z bazy**), nowe pytanie tylko dla tej treści (**Dodaj FAQ**) albo jedną z podpowiedzi dobranych do tytułu, nagłówków i tekstu. Wyszukiwarka uwzględnia odmianę słów i drobne literówki. Znajduje też pytania wpisane dotąd w pojedynczych treściach. Po wybraniu takie pytanie trafia do bazy, a identyczne kopie zamieniają się w odwołania. Poprawka w bazie zmienia wszystkie treści z tym pytaniem. Pytanie bez wersji w języku strony się nie wyświetla. Pytania danego wpisu lub strony są w panelu ustawień, w zakładce **Wpis** lub **Strona**.
- **Wersje językowe** są zebrane w jednym wierszu na liście treści. Przyciski PL, ES i EN otwierają odpowiednie wersje. Plus przy wpisie blogowym tworzy szkic z kopią treści i wspólnym kluczem tłumaczenia. Przetłumacz również FAQ, sprawdź adres i linki wewnętrzne. Tekst nie jest tłumaczony automatycznie. Kreska oznacza, że witryna nie ma takiej podstrony w danym języku. Te same wersje są w zakładkach PL / EN / ES nad edytorem wpisu, strony i tekstów strony. Pomarańczowa kropka oznacza brak wersji: we wpisie kliknięcie zakładki zaczyna szkic tłumaczenia, a przy stronie zakładka jest nieaktywna. Każdą wersję zapisujesz osobno, a przy zmianie języka Nexus pyta o niezapisane zmiany.
- **Media** odczytują `src/assets/images`. Przesłanie obrazu od razu tworzy plik WebP w `src/assets/images/cms` niezależnie od późniejszego zapisu wpisu. Limit wynosi 12 MB i 30 Mpx. Biblioteka umożliwia użycie zdjęcia w artykule lub jako okładki.
- **Operacje masowe** działają na wpisach, podstronach, stronach taksonomii, ofercie, lokalizacjach, pytaniach FAQ i mediach. Zaznacz pozycje i wybierz **Archiwizuj** albo **Usuń**.
  - Strony: zaznaczysz tylko te z oznaczeniem „Własna treść”. Po archiwizacji lub usunięciu wracają do tekstu z szablonu, a dodane dzielnice znikają. Zarchiwizowaną treść przywrócisz w **Historii zmian**.
  - Pytania FAQ: zarchiwizowane pytanie znika ze stron i podpowiedzi. Przywrócisz je z filtra **Archiwum**. Usunięcie zdejmuje pytanie także ze wszystkich treści. W formularzu pojedynczego pytania nie usuniesz pytania, które jest w użyciu.
  - Media: obrazów używanych na stronie nie można zarchiwizować ani usunąć. Filtr **Nieużywane** pokazuje pozostałe. Archiwum obrazów leży w katalogu historii poza plikami witryny.
- **Status SEO** przy każdej wersji językowej pokazuje wynik kontroli redakcyjnej. Czerwona kropka oznacza braki, żółta sugestie, zielona brak uwag, a czarna brak danych do oceny. Edytor aktualizuje wynik podczas pisania. Sprawdza tytuł (do 65 znaków, we wpisach wraz z nazwą witryny), opis (do 160 znaków) i nagłówki H2 w treści Markdown. Są to wskazówki redakcyjne. Wyniki wyszukiwania znajdziesz w Analityce.
- **Zakładka SEO** w edytorze wpisu lub artykułu strony otwiera się także po kliknięciu wyniku na górnym pasku. Wynik to procent spełnionych wskazówek Nexusa. Kropka obok podglądu odpowiada podstawowej kontroli z listy stron. Podgląd pokazuje przewidywany wygląd wyniku wyszukiwania. Przycisk **Edytuj fragment** zmienia opis oraz w przypadku bloga tytuł wpisu. Tytuły stron pochodzą z szablonów, a adres wpisu możesz ustawić przed pierwszym zapisem.
- Wpisz frazę i zatwierdź Enterem. Kliknięcie gwiazdki wybiera główną frazę do analizy. Nexus zapisuje do pięciu fraz (`seoKeywords`) oraz oznaczenie kluczowej treści (`pillarContent`) w nagłówku dokumentu. Są to pola redakcyjne odrębne dla każdej wersji językowej. Zakładki z ikonami pokazują także linki, opisy obrazów i podgląd Open Graph.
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

### Google Search Console w Nexus

W [Analityce](https://nexus.adamczyk.top/#reports) klikaj kafelki, aby wybrać serie na wykresie. CTR i średnia pozycja pochodzą z podsumowania Google dla wybranego okresu. Google może pominąć część zapytań i oznaczyć najnowsze dni jako wstępne. W tabeli kliknij frazę, stronę, kraj, urządzenie lub wygląd wyniku, by zawęzić raport. Pole wyszukiwania nad tabelą filtruje tylko wiersze i eksport CSV. Dla zakresu do 7 dni dostępny jest widok godzinowy.

Co 6 godzin Nexus odświeża domyślny raport z ostatnich 28 dni i mapy witryny. Zmiana okresu, filtry, porównanie i inne typy wyszukiwania pobierają dane na żądanie. **Archiwum dzienne** zawiera kliknięcia i wyświetlenia z dotychczasowych pobrań i importów CSV. **Inspekcja URL** pobiera informacje z indeksu Google dla pojedynczej strony. Nie wysyła żądania indeksowania. W zakładce **Mapy witryny** można sprawdzić zgłoszenia i błędy odczytu bez modyfikowania map.

W [Analityce](http://127.0.0.1:4310/#reports) wybierz źródło, pobierz szablon CSV i uzupełnij plik w UTF-8. Obowiązuje jedna data na wiersz, dla Planera jedna para miesiąc i fraza. Akceptowane są separatory przecinek, średnik i tabulator. Rozpoznawane daty to RRRR-MM-DD, DD.MM.RRRR, RRRRMMDD i RRRR-MM. Planer zapisuje pierwszy dzień miesiąca. Kwoty i liczby zapisuj bez separatorów tysięcy. Limit pliku wynosi 1,5 MB. Przed importem dostosuj nagłówki i kolumny do szablonu, zwłaszcza gdy pobrany raport grupuje dane po adresach, a nie datach.

Import i pobieranie z API uzupełniają ten sam zbiór w `.cms/<identyfikator projektu>/reports`. Odpowiadające sobie wartości są nadpisywane. Pominięte kolumny i inne daty zostają zachowane. Przed zmianą konta w danym źródle odłóż kopię raportu poza katalog reports. Podsumowania sumują dzienne wartości, z wyjątkiem średniego dziennego zasięgu Instagrama i ostatniego stanu konta TikTok. Wykres przedstawia dostępne daty. Kliknięcie karty zmienia metrykę na wykresie.

### Pobieranie przez API

Na VPS Nexus pobiera wyniki dla adamczyk.top z kont połączonych w [Moim koncie](https://vault.adamczyk.top/auth/account#google). Startuje razem z edytorem i co 6 godzin aktualizuje ostatnie 28 dni. Po błędzie ponawia próbę po 15 minutach. Możesz też wybrać okres i użyć przycisku **Pobierz z API**. Dane w `data/history/reports` pozostają na serwerze po zamknięciu przeglądarki. Pozostałe źródła wymagają własnej konfiguracji w środowisku edytora. Automatyczny import Planera wymaga dodatkowo `ADS_KEYWORDS` z frazami oddzielonymi przecinkami.

Usługa `nexus-google` czyta połączenia z bazy kont w trybie tylko do odczytu. Plik `../nexus-google.env` zawiera `GOOGLE_CLIENT_ID` zgodne z logowaniem oraz `NEXUS_GOOGLE_SUBJECT` z powiązanego konta właściciela. W przypadku kilku usług GA4 dla tej samej domeny ustaw w tym pliku `GA4_PROPERTY`. Prywatne gniazdo w `../data/nexus-google` udostępnia edytorowi tylko wyniki dzienne. Katalog gniazda powinien należeć do UID 1000 i mieć tryb 0700. Wymagane usługi Google to Search Console API, Google Analytics Admin API i Google Analytics Data API.

### Lokalne tokeny i pozostałe źródła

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

## Edytor i generator grafik

Podczas edycji artykułu po lewej pozostaje zwijane menu Nexusa. Na telefonie otworzysz je przyciskiem menu. Pasek nad tekstem służy do dodawania bloków, cofania zmian i formatowania. Na górze znajdziesz podgląd, status SEO, przełącznik panelu i zapis. Zakładki **Wpis** lub **Strona** po prawej zawierają ustawienia dokumentu. Na telefonie otwórz je ikoną panelu obok zapisu. Zmiana widoku przy niezapisanej treści wymaga potwierdzenia.

**Wizualny** to domyślny tryb edycji artykułów. Kliknij akapit lub zaznacz tekst i wybierz styl na pasku nad tekstem. W zakładce **Blok** możesz przenieść lub powielić cały blok. Dolny pasek pozwala otworzyć zakładkę zaznaczonego bloku i zmienić tryb edycji. Skróty Ctrl+B i Ctrl+I zmieniają wyróżnienie, Ctrl+K otwiera okno linku, a Ctrl+Z cofa zmianę. W menu **Dodaj blok** znajdziesz ramkę z linkiem, komentarz eksperta, wezwanie do działania, tabelę i źródła. Kliknij zdjęcie, żeby zmienić jego opis.

W tym samym menu są też:

- **Galeria**: kliknij zdjęcia w bibliotece, ustaw kolejność, opisy i liczbę kolumn (2–4). Miniatury na stronie są kadrowane do proporcji 4:3.
- **Film / iframe**: wklej adres filmu YouTube lub Vimeo, inny adres `https://` albo cały kod iframe i podaj tytuł. Na stronie widać kartę, a zewnętrzna treść wczytuje się dopiero po kliknięciu.
- **Kod**: język wybierzesz na pasku, gdy kursor jest w bloku. Edytor koloruje składnię na bieżąco, a na stronie robi to Astro.

Galerię i film zmienisz po kliknięciu bloku, w zakładce **Blok**.

Przełącznik **Markdown** otwiera kod źródłowy. Panel nadal zapisuje pliki Markdown. Po zmianie wizualnej może ujednolicić zapis odstępów i formatowania. Przy nierozpoznanym HTML panel pozostaje w trybie źródłowym.

**Marketing → Generator grafik** tworzy w przeglądarce okładki 1600 × 900, ilustracje 1200 × 800 i Open Graph 1200 × 630. Szablony wykorzystują zdjęcia z biblioteki lub rysowane tło. Można pobrać gotowy plik WebP lub zapisać go w mediach. W edytorze wpisu opcja **Ustaw okładkę i Open Graph** tworzy dwa kadry. Przypisanie zapisuje się razem z wpisem w polach `cover` i `ogImage`. Ikona różdżki na pasku edytora wstawia ilustrację do tekstu.

Na podstronach z własnym adresem grafika Open Graph jest zapisywana osobno, w `src/data/social-images.json`. Przy synchronizacji treści uwzględnij ten plik, grafiki z `src/assets/images/cms` i zmiany w Markdown. Astro przy kompilacji tworzy JPEG do udostępniania. Wpis bez osobnej grafiki Open Graph używa okładki. Publikacja strony wymaga osobnego wdrożenia.
