# Wspólne logowanie Google dla Adamczyk.TOP

Punktem logowania jest `https://vault.adamczyk.top/auth/login`. Po włączeniu SSO każdy panel sprawdza własne uprawnienia. Samo posiadanie konta Google nie daje dostępu. Zwykłe uruchomienie lokalne i publiczne portale działają niezależnie.

| Panel | Kto uzyska dostęp |
| --- | --- |
| Nexus | Wyłącznie właściciel przez Google w Vault |
| Forge | Właściciel, pracownicy z przypisanym Gmailem, klienci po aktywacji zaproszenia i istniejące konta z listy Forge. Obowiązują role, przypisania i zapisany identyfikator Google. |
| Atlas | Właściciel oraz adresy z listy Atlas. Każdy z nich ma pełny dostęp redakcyjny. |
| Vault | Ścieżki `/auth/*` obsługują logowanie i ustawienia konta. Główny adres na VPS prowadzi do sejfu z oddzielnym hasłem i 2FA. |

## Logowanie hasłem i kodem

Do Forge i profilu konta można wejść także loginem lub e-mailem, hasłem i kodem z authenticatora (TOTP). Formularz pokazuje się pod przyciskiem Google. Nexus, Atlas i strona główna Vault nadal wymagają Google, również od właściciela. Sejf ma osobne hasło.

1. Własne hasło ustawisz w **Forge → Ustawienia → Logowanie hasłem i kodem**. Przycisk otwiera `https://vault.adamczyk.top/auth/password` z jednorazowym kodem ważnym godzinę.
2. Dla innej osoby superadmin tworzy link w **Dostępach** ikoną klucza. Link jest ważny 48 godzin i służy też do odzyskania dostępu. Kto go otworzy, przejmie konto, więc przekaż go tylko właścicielowi konta.
3. Osiem kodów zapasowych zastępuje authenticator, każdy raz. Po 5 błędach logowanie hasłem na dane konto blokuje się na 15 minut. Usługa logowania odrzuca też adres IP po 20 błędach w 15 minut. Logowanie Google działa wtedy nadal.
4. Zmiana lub wyłączenie hasła kończy sesje otwarte hasłem przy kolejnym żądaniu.

Hasła (scrypt), zaszyfrowane sekrety TOTP i skróty kodów zapasowych są w tabeli `password_logins` w bazie Forge, a niewykorzystane linki w `password_setups`. Sekrety TOTP szyfruje klucz wyprowadzony z `FORGE_SSO_KEY`. **Po zmianie `FORGE_SSO_KEY` każdy musi ustawić hasło i authenticator od nowa.** Właściciel bez telefonu i kodów zapasowych wchodzi przez Google, a stare hasło usuwa się na serwerze poleceniem SQL `DELETE FROM password_logins WHERE email = '…'`.

Najpierw wdróż Forge, potem `server/sso.mjs`, `server/login.html` i `server/password.html` usługi `login`. Jej restart wylogowuje wszystkich.

## Profil i wiele kont Google

1. Zaloguj się swoim kontem głównym i otwórz [Moje konto](https://vault.adamczyk.top/auth/account). Zapisz zdjęcie, imię i nazwisko, dane kontaktowe, bio lub linki HTTPS. Zmiany dotyczą profilu w panelach. Nie zmieniają publicznej wizytówki na stronie, listy dostępu ani numeru do weryfikacji sejfu.
2. W zakładce [Konta Google](https://vault.adamczyk.top/auth/account#google) zaznacz Search Console, Google Analytics 4 lub obie opcje. Kliknij **Dodaj konto Google**, wybierz adres w oknie Google i zatwierdź zgodę. Powtórz dla pozostałych adresów. Konto dodatkowe jest źródłem danych. Nie musi znajdować się na liście użytkowników CRM.
3. Przy każdym połączeniu możesz wyświetlić witryny GSC i usługi GA4. Jeśli Google nie wydało tokenu odświeżania, panel oznaczy dostęp jako tymczasowy. Przycisk **Odnów** ponawia autoryzację. **Odłącz** usuwa połączenie z aplikacji. Uprawnienia po stronie Google możesz wycofać w [ustawieniach połączeń Google](https://myaccount.google.com/connections).
4. W Forge jako administrator edytuj klienta i rozwiń **Google Search Console · GA4**. Wybierz konto i witrynę GSC oraz niezależnie konto i identyfikator usługi GA4. Po zapisie wybierz **Synchronizuj** na karcie klienta. Zmiana samego konta przy takich samych identyfikatorach zachowuje historię. Zmiana lub wyczyszczenie identyfikatora źródła usuwa poprzednie statystyki projektu. Przed zmianą wykonaj kopię.
5. W Atlasie otwórz **Wyniki SEO** portalu, wybierz podłączone konto Google i właściwość domenową lub adres HTTPS. Kliknij **Pobierz ostatnie 12 miesięcy**. Importowane statystyki stają się częścią raportu portalu.

## Profil zbiorczy i zespół

Superadmin może powiązać istniejące konto pracownika przez jednorazowe zaproszenie w **Forge → Pracownicy** lub **Dostępy**. Wybiera ikonę linku, podaje Gmail albo adres Google Workspace i przekazuje wygenerowany link współpracownikowi. Zaproszenie wygasa po 48 godzinach. Weryfikacja adresu i tożsamości Google odbywa się w Vault. Dopiero wtedy usługa logowania przekazuje kod do prywatnego punktu `/api/staff-activate` w Forge. Pracownik zachowuje dotychczasowe uprawnienia.

1. W Chrome otwórz skrót **Firma - Chrome**. Zaloguj się do Google swoim głównym kontem. W menu zdjęcia na stronie Google wybieraj **Dodaj konto** dla kolejnych adresów. Skrót korzysta z osobnego katalogu profilu `AdamczykTOP-Firma`.
2. W [profilu zbiorczym](https://vault.adamczyk.top/auth/account#firma) superadmin może wybrać **Połącz** przy adresie firmy i potwierdzić dostęp do GSC i GA4. **Pobierz listę** łączy dostępne witryny i usługi ze źródeł zalogowanej osoby. Przy każdej pozycji widać konta źródłowe.
3. W [Dostępach Forge](https://forge.adamczyk.top/#access) superadmin wpisuje osobisty **Gmail do logowania** w edycji pracownika. Adres służbowy pozostaje identyfikatorem pracownika w CRM. Zmiana lub usunięcie powiązania odbiera starej sesji dostęp przy kolejnym żądaniu. Pracowników logujących się w ten sposób nie dopisuj do statycznej listy.
4. Pracownik przypisany do 3mindset lub Baltic Digital widzi adresy obu zespołów. Firmowe adresy nie udostępniają sesji Google, poczty ani osobistych źródeł innych użytkowników. Raporty Forge nadal zależą od przypisania do firmy.

W pliku `/opt/adamczyk-forge/forge.env` listy `TEAM_3MINDSET` i `TEAM_BALTIC` zawierają adresy oddzielone przecinkami. Usługa `login` sprawdza przypisanie przez prywatne gniazdo `/run/forge/api.sock` i korzysta z klucza bramy z `/opt/adamczyk-forge/gateway.env`. Powiązania pracowników zapisuje tabela `staff_logins` w bazie Forge.

## Odmowa 403 przy łączeniu GSC i GA4

Jeśli Google informuje o ograniczeniu do testerów, otwórz [Odbiorcy projektu adamczyktop](https://console.cloud.google.com/auth/audience?project=adamczyktop). Dodaj do użytkowników testowych każdy adres, który ma autoryzować odczyt raportów. Wróć do zakładki **Konta Google** i ponów autoryzację właściwym adresem. W trybie testowym [zgoda na te zakresy wygasa po 7 dniach](https://support.google.com/cloud/answer/15549945?hl=pl). Zwykłe logowanie do paneli żąda tylko potwierdzenia tożsamości.

## Konfiguracja integracji

Projekt OAuth obsługujący panel wymaga aktywnych interfejsów [Search Console API](https://developers.google.com/webmaster-tools/v1/sites/list), [Analytics Admin API](https://developers.google.com/analytics/devguides/config/admin/v1/rest/v1beta/accountSummaries/list) i [Analytics Data API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) dla odpowiednich usług. Połączenia żądają odczytu przez zakresy `webmasters.readonly` i `analytics.readonly`. Każde konto musi mieć dostęp do właściwych zasobów. Przy testowej konfiguracji Google Cloud dodaj używane konta do listy użytkowników testowych. Do połączeń używany jest [kod autoryzacyjny Google w oknie podręcznym](https://developers.google.com/identity/oauth2/web/guides/use-code-model) ze źródła `https://vault.adamczyk.top`.

Na VPS `/opt/adamczyk-cms/accounts.env` zawiera `ACCOUNTS_GOOGLE_SECRET` oraz `ACCOUNTS_KEY` (32 losowe bajty zapisane szesnastkowo). Dostęp ma tylko usługa logowania i administrator serwera. Nigdy nie umieszczaj tych wartości w repozytorium lub frontendzie. Zaszyfrowane profile i połączenia są w `/opt/adamczyk-cms/data/accounts/account.sqlite`. Zachowaj osobną bezpieczną kopię klucza. Utrata klucza oznacza utratę dostępu do tej bazy. Do kopii aktywnej bazy używaj mechanizmu SQLite Backup.

Forge i Atlas otrzymują wyniki raportów przez prywatne gniazdo `/run/analytics/report.sock`. Przy aktualizacji zachowaj montowania z plików Compose, szczególnie katalog `/opt/adamczyk-cms/data/analytics` i istniejącą konfigurację bramy na VPS. Usługi nie udostępniają przeglądarce tokenów dostępu Google.

## Konfiguracja właściciela

W [Google Auth Platform](https://console.cloud.google.com/auth/clients) utwórz klienta typu „Aplikacja internetowa”. Dodaj autoryzowane źródło JavaScript `https://vault.adamczyk.top`. Logowanie używa przycisku Google w oknie podręcznym, bez adresu przekierowania i bez sekretu klienta. Na etapie testów dodaj właściciela w sekcji odbiorców. Rekordy A dla `nexus` i `vault` muszą wskazywać na VPS.

W pliku `/opt/adamczyk-cms/sso.env` poza repozytorium i obrazem Dockera ustaw cztery zmienne. Użyj prawdziwych wartości w pierwszych dwóch wierszach. Dwie ostatnie listy są niezależne od powiązań Gmaila w Forge.

```dotenv
GOOGLE_CLIENT_ID=
SSO_OWNER_EMAIL=
SSO_FORGE_EMAILS=
SSO_ATLAS_EMAILS=
```

Listy statyczne wymagają potwierdzonych adresów Gmail. Klient zaproszony w Forge może również potwierdzić konto Google Workspace, jeżeli Google zwróci zgodną domenę organizacji. Dodatkowe adresy rozdziel przecinkami. Nie zmieniaj właściciela, aby zaprosić pracownika. Po zmianie list odtwórz usługę `login` poleceniem `docker compose up -d --force-recreate login`. Wygasi to bieżące sesje.

## Wdrożenie i weryfikacja

1. Zachowaj poprzedni katalog aplikacji, konfigurację Caddy i obraz edytora. Nie nadpisuj katalogu danych. Przygotuj osobny katalog `data/login` z właścicielem UID 1000 i trybem 0700. Plik `sso.env` powinien mieć tryb 0600.
2. Przed przełączeniem zweryfikuj klienta Google w konsoli. Uruchom `docker compose config -q` i zbuduj obrazy w katalogu aplikacji. Użyj `docker compose up -d --build --wait`, a po zmianie montowanego pliku Caddy odtwórz usługę `gateway`. Caddy musi mieć dostęp do gniazda logowania. Błąd usługi ma blokować dostęp.
3. W prywatnym oknie sprawdź przekierowanie z panelu do logowania. Bez sesji `/api/state` ma zwracać 401. Po wejściu kontem właściciela sprawdź pulpit, media i wylogowanie. W razie problemu przywróć poprzednią konfigurację wraz z ochroną hasłem. Nigdy nie wystawiaj portu edytora bezpośrednio.
4. Sesja działa do 12 godzin. Każdy host używa oddzielnego ciasteczka. Wylogowanie unieważnia powiązane sesje wszystkich paneli w tej przeglądarce. Restart usługi logowania wylogowuje wszystkie urządzenia.

## Kolejne aplikacje

W podstawowej konfiguracji Caddy działają Nexus i logowanie Vault. Poniższe wpisy są wzorem dla odrębnych wdrożeń. Dodaj je dopiero po przygotowaniu DNS, prywatnych połączeń z usługami i baz. Nie wystawiaj portów aplikacji do internetu.

```caddy
atlas.adamczyk.top {
    import sso unix//run/atlas/editor.sock
}

forge.adamczyk.top {
    request_header X-Forge-Gateway {env.FORGE_SSO_KEY}
    import sso forge:8000
}
```

- **Atlas** wymaga ustawienia `ATLAS_SSO_SOCKET=/run/atlas/editor.sock` i udostępnienia tego katalogu wyłącznie kontenerom Atlas i Caddy z odpowiednimi prawami. Publiczny serwer portali pozostaje oddzielny.
- **Forge** wymaga własnego, losowego `FORGE_SSO_KEY` o długości co najmniej 32 znaków w kontenerach Forge i Caddy. Ustaw `CRM_DEMO=0`, produkcyjną bazę oraz `ADMIN_EMAIL` zgodny z właścicielem. Rolę i przypisania przyznawaj w CRM. Do Forge przekazuj tożsamość wyłącznie z zaufanej bramy. Nie publikuj trybu demonstracyjnego.
- **Domena główna** i inne subdomeny nie otrzymują ciasteczka sesji. W obsłudze żądań logowania nie zapisuj kodów, ciasteczek ani tokenów w logach.
